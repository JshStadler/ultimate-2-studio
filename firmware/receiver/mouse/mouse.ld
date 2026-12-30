stock_poll = 0x1b78;
send4 = 0x18c4;
motors = 0xa724;
SECTIONS {
 .xinput 0x1b60 : { *(.xinput) }
 .tick 0xef10 : { *(.tick) }
 .mouse 0xfa20 : { KEEP(*(.entry_pad)) *(.text .text.*) *(.speed) . = ALIGN(4); *(.rodata .rodata.*) }
 /DISCARD/ : { *(.comment) *(.TC32.attributes) }
}
ASSERT(SIZEOF(.mouse)<=0x5e0,"Mouse sector overflow")
ASSERT(SIZEOF(.bss)==0 && SIZEOF(.data)==0,"unexpected initialized state")
