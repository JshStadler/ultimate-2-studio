// @vitest-environment node
import {readFileSync} from 'node:fs'
import {join} from 'node:path'
import {it,expect,vi} from 'vitest'
import {digest,prepare,program,frame,parse,inspect,versionOf} from './firmware'
import type {Command} from './firmware'
import manifest from './firmware.json'
const inputs=process.env.U2_INPUTS
const get=async(name:string)=>new Uint8Array(readFileSync(join('public/firmware',name)))
const noop=()=>{}
it('checks the wire format and rejects stale reads',()=>{
  expect(frame(4,0x6000).slice(9,17)).toEqual(Uint8Array.of(0,16,0,0,0,96,0,0))
  const b=new Uint8Array(64)
  b.set([0,5,0,0,5,0,46])
  expect(parse(b,5,0,46)).toHaveLength(46)
  expect(()=>parse(b,5,1,46)).toThrow()
  expect(()=>parse(b,4,0,0)).toThrow()
})
for(const kind of ['pad','receiver'] as const){
  const pad=kind==='pad',m=manifest[kind]
  it('pins both published '+kind+' patches and rejects blank flash',async()=>{
    for(const e of [m.desktop,m.trial])expect(await digest(await get(e.file))).toBe(e.patch)
    await expect(versionOf(kind,new Uint8Array(m.length))).rejects.toThrow()
  })
  it.skipIf(!inputs)('simulates '+kind+' upgrades and rollback with local stock input',async()=>{
    const flash=new Uint8Array(0x40000).fill(255)
    const stock=readFileSync(join(inputs as string,pad?'u2w-stock-v1.10.image.bin':'u2w-dongle-v1.06-stock.bin'))
    flash.set(stock,0x5000)
    if(!pad)flash.set(stock,0x13000)
    const original=flash.slice()
    const hash=crypto.subtle.digest.bind(crypto.subtle)
    // No bootloader bytes are included in the sources or needed for this test.
    const spy=vi.spyOn(crypto.subtle,'digest').mockImplementation(async(a,b)=>
      b.byteLength===0x5000?Uint8Array.from(Buffer.from(m.boot,'hex')).buffer:hash(a,b))
    const io:Command=async(cmd,addr,n,data)=>{
      if(cmd===8)return Uint8Array.of(pad?18:19,96)
      if(cmd===5)return flash.slice(addr,addr+n)
      if(addr<0x5000 || addr>=0x5000+m.length)throw Error('bounds')
      if(cmd===4 && !(addr%4096))flash.fill(255,addr,addr+4096)
      else if(cmd===3 && data && n===32 && flash.slice(addr,addr+n).every(b=>b===255))flash.set(data,addr)
      else throw Error('unexpected operation')
      return new Uint8Array()
    }
    try{
      for(const to of ['desktop','trial','desktop','stock','trial','stock'] as const){
        const {version,bytes}=await inspect(kind,io,noop)
        const candidate=await prepare(kind,version,to,bytes,get)
        await program(kind,io,bytes,candidate,noop,noop)
        expect(await versionOf(kind,flash.slice(0x5000,0x5000+m.length))).toBe(to)
      }
      expect(flash.every((b,i)=>b===original[i])).toBe(true)
      const {bytes}=await inspect(kind,io,noop)
      await expect(prepare(kind,'stock','trial',bytes,async()=>new Uint8Array(4))).rejects.toThrow()
      const next=await prepare(kind,'stock','trial',bytes,get),start=vi.fn()
      flash[0x5020]=((flash[0x5020] as number)+1)&255
      await expect(program(kind,io,bytes,next,noop,start)).rejects.toThrow()
      expect(start).not.toHaveBeenCalled()
    }finally{spy.mockRestore()}
  })
}
