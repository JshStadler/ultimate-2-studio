import {it,expect} from 'vitest'
import {decode,encode,desktopDefaults} from './record'
import {blankRecord} from '../test/fixtures'
it('gates mouse edits and round trips all timeout values and button pairs',()=>{
  const b=blankRecord()
  b.set([3,0],16)
  b.set([0xa2,1,20],505)
  b.set([0xd5,0,0],1257)
  b.set([0x73,0xbf],1274)
  expect(decode(b).desktop).toBeUndefined()
  b.set([77,75,22],721)
  const d=decode(b)
  expect(d.desktopTimeout).toBe(120)
  for(let t=15;t<=240;t+=5){
    const desktop=desktopDefaults.map(x=>(x+t)%16)
    const e=encode({...d,desktop,desktopTimeout:t},b)
    expect(e.problems).toEqual([])
    expect(decode(e.record).desktop).toEqual(desktop)
    expect(decode(e.record).desktopTimeout).toBe(t)
  }
  for(const t of [0,16,241,Infinity])expect(encode({...d,desktopTimeout:t},b).problems.length).toBe(1)
})
