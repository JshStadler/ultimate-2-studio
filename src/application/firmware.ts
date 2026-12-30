// Firmware updates use a dedicated USB session. No arbitrary image input.
import manifest from './firmware.json'
import {crc16, VID,buildRequest,CMD_INFO,parseReply,parseInfo} from '../domain/packet'
export type Target=keyof typeof manifest
export type Version='stock'|'desktop'|'trial'
export type Progress=(stage:string, progress:number)=>void
const base=0x5000, block=4096
const pid={pad:0x6012, receiver:0x6013}
const ensure=(ok:unknown,message:string)=>{if(!ok)throw new Error(message)}
const view=(b:Uint8Array)=>new DataView(b.buffer,b.byteOffset,b.byteLength)
const equal=(a:Uint8Array,b:Uint8Array)=>a.length===b.length && a.every((v,i)=>v===b[i])
export async function digest(bytes:Uint8Array){
  const hash=await crypto.subtle.digest('SHA-256',bytes.slice().buffer)
  return Array.from(new Uint8Array(hash),v=>v.toString(16).padStart(2,'0')).join('')
}
export const firmwarePath=import.meta.env.BASE_URL+'firmware/'
export function pin(kind:Target,v:Version){return v==='stock'?manifest[kind].stock:manifest[kind][v].hash}
export async function versionOf(kind:Target,data:Uint8Array){
  const hash=await digest(data)
  const v=(['stock','desktop','trial'] as const).find(x=>pin(kind,x)===hash)
  if(!v)throw new Error('Unrecognized firmware or occupied extension space. No supported update path.')
  return v
}
async function download(name:string){
  const r=await fetch(firmwarePath+name,{credentials:'omit'})
  if(!r.ok)throw new Error('Patch unavailable. Reload Studio and retry.')
  return new Uint8Array(await r.arrayBuffer())
}
export async function prepare(kind:Target,from:Version,to:Version,current:Uint8Array,get=download){
  ensure(await versionOf(kind,current)===from && from!==to,'Unexpected starting image.')
  const result=current.slice()
  for(const v of [from,to]){
    if(v==='stock')continue
    const entry=manifest[kind][v],patch=await get(entry.file)
    ensure(await digest(patch)===entry.patch && view(patch).getUint32(0)===0x55325031,'Patch verification failed.')
    let end=0
    for(let pos=4;pos<patch.length;){
      const off=view(patch).getUint32(pos,true),n=view(patch).getUint16(pos+4,true)
      pos+=6
      ensure(n && off>=end && off+n<=result.length && pos+n<=patch.length,'Invalid patch bounds.')
      for(let i=0;i<n;i++)result[off+i]=(result[off+i] as number)^(patch[pos+i] as number)
      pos+=n;end=off+n
    }
    ensure(await digest(result)===pin(kind,v===from?'stock':to),'Reconstructed image does not match.')
  }
  return result
}
export function sectors(kind:Target,a:Uint8Array,b:Uint8Array){
  ensure(a.length===manifest[kind].length && b.length===a.length,'Image length mismatch.')
  const plan:number[]=[]
  for(let i=0;i<a.length;i+=block){
    if(!equal(a.subarray(i,i+block),b.subarray(i,i+block)))plan.push(base+i)
  }
  ensure(plan.length,'No changes.')
  if(kind==='receiver'){
    ensure(!plan.includes(base),'Receiver header must be preserved.')
    // Invalidate the checksum sector first, commit it last (also for extension-only changes).
    return [...plan.filter(x=>x!==0xe000).reverse(),0xe000]
  }
  return [...plan.filter(x=>x!==base),...plan.filter(x=>x===base)]
}

export function frame(cmd:number,addr=0,n=0,data?:Uint8Array){
  const b=new Uint8Array(64),v=view(b)
  b[0]=5;v.setUint16(1,cmd,true);v.setUint16(5,n,true)
  v.setUint32(9,cmd===4?block:n,true);v.setUint32(13,addr,true)
  if(data){v.setUint16(7,crc16(data),true);b.set(data,17)}
  return b
}
export function parse(b:Uint8Array,cmd:number,addr:number,n:number){
  const v=view(b),size=cmd===8?2:cmd===5?n:0
  ensure(b.length>=18+size && b[0]===0 && b[1]===5 && !v.getUint16(2,true) && v.getUint16(4,true)===cmd,'Unexpected bootloader reply.')
  if(cmd===5)ensure(v.getUint32(14,true)===addr && v.getUint16(6,true)===n,'Unexpected flash read address or length.')
  return b.slice(18,18+size)
}
async function exchange(d:HIDDevice,id:number,bytes:Uint8Array,accept:(b:Uint8Array)=>boolean){
  return new Promise<Uint8Array>((resolve,reject)=>{
    const finish=()=>{clearTimeout(timer);d.removeEventListener('inputreport',receive)}
    function receive(e:HIDInputReportEvent){
      if(e.reportId!==(id?2:0))return
      const data=new Uint8Array(e.data.buffer,e.data.byteOffset,e.data.byteLength)
      const b=id?Uint8Array.of(e.reportId,...data):data.slice()
      try{if(accept(b)){finish();resolve(b)}}catch(err){finish();reject(err)}
    }
    const timer=setTimeout(()=>{finish();reject(new Error('USB reply timed out.'))},10000)
    d.addEventListener('inputreport',receive)
    d.sendReport(id,bytes.slice()).catch(err=>{finish();reject(err)})
  })
}
export async function select(kind:Target,boot:boolean,hid:HID){
  const productId=boot?0x3208:kind==='receiver'?0x6013:0x310b
  const devices=await hid.requestDevice({filters:[{vendorId:VID,productId}]})
  const d=devices.find(x=>x.vendorId===VID && x.productId===productId && x.collections.some(c=>c.outputReports?.some(r=>r.reportId===(boot?0:129))))
  if(!d || d.opened)throw new Error('Select the matching USB device and close any other configurators.')
  await d.open()
  return d
}
export async function normal(kind:Target,device:HIDDevice){
  try{
    if(kind==='receiver'){
      const b=await exchange(device,129,frame(8).slice(0,63),b=>b[1]===5)
      ensure(view(b).getUint16(18,true)===pid[kind],'Wrong receiver.')
      const jump=new Uint8Array(63);jump.set([5,0,81,0])
      await device.sendReport(129,jump)
    }else{
      const b=await exchange(device,129,buildRequest(CMD_INFO,{withCrc:false}).slice(1),r=>!!parseReply(r,CMD_INFO))
      ensure(parseInfo(b).devicePid===pid.pad,'Unplug the receiver and use a direct cable.')
      const q=new Uint8Array(63);q.set([5,0,33,1])
      const info=await exchange(device,129,q,b=>b[1]===34)
      ensure(view(info).getUint16(2,true)===110 && info[4]===0 && info[6]===1,'Requires a PC controller, edition 1, stable firmware 1.10.')
    }
  }finally{await device.close().catch(()=>{})}
}
export type Command=(cmd:number,addr:number,n:number,data?:Uint8Array)=>Promise<Uint8Array>
export function channel(d:HIDDevice):Command{
  return async(cmd,addr,n,data)=>parse(await exchange(d,0,frame(cmd,addr,n,data),()=>true),cmd,addr,n)
}
async function read(io:Command,start:number,n:number,status:Progress,stage:string){
  const result=new Uint8Array(n)
  for(let i=0;i<n;i+=46){
    const len=Math.min(46,n-i)
    const part=await io(5,start+i,len)
    ensure(part.length===len,'Short read.')
    result.set(part,i)
    if(i%1472===0 || i+len===n)status(stage,(i+len)/n)
  }
  return result
}
export async function inspect(kind:Target,io:Command,status:Progress){
  ensure(view(await io(8,0,4)).getUint16(0,true)===pid[kind],'Wrong device in firmware mode.')
  const meta=kind==='pad'?0x31000:0x12000
  const region=await read(io,0,base,status,'Checking bootloader')
  ensure(await digest(region)===manifest[kind].boot,'Unsupported bootloader.')
  const b=await read(io,meta,52,status,'Checking update state')
  ensure(b.every(x=>x===255) || (view(b).getUint16(48,true)===crc16(b.slice(0,48)) && !view(b).getUint32(24,true)),'Update pending or invalid metadata.')
  if(kind==='receiver'){
    ensure((await read(io,0x11000,4096,status,'Checking boundaries')).every(x=>x===255),'Unexpected neighboring data.')
    ensure(await digest(await read(io,0x13000,0x9e00,status,'Checking factory recovery'))==='e5bc101ea9b9f1c970a7fbffe4a92261400ad49cbdb58d4190d08a6fd404b3fe','Factory recovery mismatch.')
  }
  const bytes=await read(io,base,manifest[kind].length,status,'Reading firmware')
  return {bytes,version:await versionOf(kind,bytes)}
}
export async function program(kind:Target,io:Command,old:Uint8Array,next:Uint8Array,status:Progress,starting:()=>void){
  const plan=sectors(kind,old,next)
  await versionOf(kind,next)
  ensure(equal((await inspect(kind,io,status)).bytes,old),'Device changed since backup.')
  starting()
  const erase=async(addr:number)=>{
    await io(4,addr,0)
    ensure((await read(io,addr,block,status,'Checking erased sector')).every(x=>x===255),'Erase verification failed.')
  }
  if(kind==='receiver')await erase(0xe000)
  for(const [i,addr] of plan.entries()){
    if(kind!=='receiver'||addr!==0xe000)await erase(addr)
    const data=next.slice(addr-base,addr-base+block)
    const offsets=Array.from({length:128},(_,k)=>k*32)
    if(kind==='receiver' && addr===0xe000)offsets.push(...offsets.splice(0xd60/32,1))
    for(const [j,off] of offsets.entries()){
      const part=data.slice(off,off+32)
      if(!part.every(x=>x===255))await io(3,addr+off,32,part)
      status('Writing sector '+(i+1)+' of '+plan.length,(j+1)/offsets.length)
    }
    ensure(equal(await read(io,addr,block,status,'Verifying sector '+(i+1)),data),'Sector verification failed.')
  }
  ensure(equal(await read(io,base,next.length,status,'Verifying complete firmware'),next),'Full readback failed.')
  if(kind==='receiver')ensure((await read(io,0x11000,4096,status,'Verifying boundaries')).every(x=>x===255),'Boundary verification failed.')
}
