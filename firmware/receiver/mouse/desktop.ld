memset = 0x951c;
stock_poll = 0x1b78;
send4 = 0x18c4;
motors = 0xa724;
SECTIONS {
 .tx 0xfa98 : { *(.tx) }
 .poll 0xfad0 : { *(.poll) }
 .desktop 0x10000 : { *(.text .text.*) *(.speed) . = ALIGN(4); *(.rodata .rodata.*) }
 /DISCARD/ : { *(.comment) *(.TC32.attributes) }
}
ASSERT(SIZEOF(.tx)<=56 && SIZEOF(.poll)<=1040 && SIZEOF(.desktop)<=4096,"desktop overflow")
ASSERT(SIZEOF(.bss)==0 && SIZEOF(.data)==0,"unexpected initialized state")
