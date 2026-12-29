import { expect, it } from 'vitest'
import { readPadPacket } from './bluetooth-hid'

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
