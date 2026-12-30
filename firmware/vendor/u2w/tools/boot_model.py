"""Excerpt from test_u2w_dongle_flash.py, c3672c8, MIT."""
import struct
import u2w_dongle_flash as df

def bootloader_accepts(flash: bytes, base: int) -> bool:
    """Dongle bootloader 0x1e4: the flag and length always come from the app header, even for staging."""
    size = struct.unpack_from("<I", flash, df.APP_START + 0x18)[0]
    assert size < 0x10000, "header erased: the bootloader would read flash for hours"
    if not flash[df.APP_START + 0x1E]:
        return True
    return sum(flash[base : base + size - 4]) == struct.unpack_from("<I", flash, base + size)[0]
