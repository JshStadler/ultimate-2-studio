import { expect, it } from 'vitest'
import { readPadPacket, decodeStatus } from './bluetooth-hid'

it('checks the report, product marker and range before reading the battery', () => {
  const data = new DataView(new ArrayBuffer(40), 3, 33)
  data.setUint8(13, 78)
  expect(readPadPacket(1, data)).toBeUndefined()
  data.setUint16(11, 0x6012, true)
  expect(readPadPacket(1, data)?.battery).toBe(78)
  for (const n of [0, 1, 50, 100]) {
    data.setUint8(13, n | 128)
    expect(readPadPacket(1, data)?.battery).toBe(n)
  }
  expect(readPadPacket(2, data)).toBeUndefined()
  expect(readPadPacket(1, new DataView(data.buffer, 3, 19))).toBeUndefined()
  data.setUint8(13, 101)
  expect(readPadPacket(1, data)).toBeUndefined()
})

it('reads both status transports and rejects incorrect report sizes or identities', () => {
  const bytes = Uint8Array.of(85,50,16,114,2,20,255,77)
  const data = new DataView(new ArrayBuffer(33))
  data.setUint16(11,0x6012,true)
  data.setUint8(13,77)
  new Uint8Array(data.buffer).set(bytes.subarray(0,7),26)
  const fields = readPadPacket(1,data)
  expect(fields).toEqual(decodeStatus(new DataView(bytes.buffer),false))
  expect(fields?.settings).toHaveLength(10)
  expect(Object.fromEntries(fields?.settings ?? [])).toMatchObject({
    'Bluetooth mode':'8BitDo', 'Profile light':'2 s', 'Home brightness':'2%', 'Idle ring timeout':'60 s (default)',
    'Battery warning':'20%', 'Active profile':'Profile 1', 'Stick keep-awake':'On',
  })
  expect(()=>decodeStatus(new DataView(bytes.buffer),true)).toThrow()
  expect(()=>decodeStatus(new DataView(bytes.buffer,0,7),false)).toThrow()
  bytes[0]=0
  expect(()=>decodeStatus(new DataView(bytes.buffer),false)).toThrow()
})
