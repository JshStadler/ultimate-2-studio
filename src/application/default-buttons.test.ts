import { expect,it } from 'vitest'
import { defaultButtons, assignment, passthrough } from './default-buttons'
import type { ReportChannel } from './ports'

function simulated() {
  const values:number[]=[...passthrough]
  let cb:(r:Uint8Array)=>void=()=>{}
  let writes=0
  const channel:ReportChannel={
    kind:'demo', async open(){}, async close(){},
    onReport(fn){ cb=fn;return ()=>{cb=()=>{}} },
    async send(r){
      expect([...r.slice(0,4)]).toEqual([129,119,55,85])
      expect(r[5]).toBe(1)
      const out=new Uint8Array(64)
      out.set([2,55,85,20,0])
      values.forEach((v,i)=>new DataView(out.buffer).setUint32(5+i*4,v,true))
      if (r[4]){
        const i=r[4]-1
        const v=new DataView(r.buffer)
        expect(v.getUint32(8,true)).toBe(values[i])
        values[i]=v.getUint16(6,true) || (passthrough[i] as number)
        writes++
      }
      cb(new Uint8Array(64))
      cb(out)
    },
  }
  return {channel,values,writes:()=>writes}
}
it('reads, assigns, and clears each Default button with readback',async()=>{
  const {channel,writes}=simulated()
  let before=await defaultButtons(channel)
  expect(before.map(assignment)).toEqual(Array(4).fill('Unassigned'))
  for(let id=0;id<4;id++){
    before=await defaultButtons(channel,{id,mask:8192,before})
    expect(before.map(assignment)[id]).toBe('A')
    before=await defaultButtons(channel,{id,mask:0,before})
  }
  expect(before).toEqual(passthrough)
  expect(writes()).toBe(8)
})
it('rejects stale snapshots, invalid buttons and unsupported targets',async()=>{
  const {channel,writes}=simulated()
  const before=await defaultButtons(channel)
  for (const id of [-1,4,1.5]) await expect(defaultButtons(channel,{id,mask:1,before})).rejects.toThrow()
  for(const mask of [2,4,65536]) await expect(defaultButtons(channel,{id:0,mask,before})).rejects.toThrow()
  before[0]=8
  await expect(defaultButtons(channel,{id:0,mask:1,before})).rejects.toThrow('Default changed')
  expect(writes()).toBe(0)
  expect(assignment(0x3000,1)).toBe('B + A')
})
