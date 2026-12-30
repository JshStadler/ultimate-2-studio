stock_poll = 0x1b78;
send4 = 0x18c4;
motors = 0xa724;
stock_control = 0x80d0;
stock_chunk = 0x7e30;
SECTIONS {
 .hook 0xef26 : { *(.hook) }
 .ctrl 0xef60 : { *(.ctrl) }
 .extra 0xfa20 : { *(.extra) }
 .mouse 0xfa98 : { *(.text .text.*) *(.speed) . = ALIGN(4); *(.rodata .rodata.*) }
 .desc 0xfee0 : { *(.desc) }
 /DISCARD/ : { *(.comment) *(.TC32.attributes) }
}
ASSERT(SIZEOF(.ctrl)<=160 && SIZEOF(.extra)<=120 && SIZEOF(.mouse)<=0x448 && SIZEOF(.desc)<=72,"wheel layout overflow")
ASSERT(SIZEOF(.bss)==0 && SIZEOF(.data)==0,"unexpected initialized state")
