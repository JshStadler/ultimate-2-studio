/* U2W receiver 1.06 only */
stock_poll = 0x1b78;
stock_control = 0x80d0;
stock_chunk = 0x7e30;
stock_output = 0xc518;
reconnect = 0xb60c;
motors = 0xa724;
send4 = 0x18c4;
SECTIONS {
  .mode_call 0x1252 : { *(.mode_call) }
  .poll_call 0x1cc2 : { *(.poll_call) }
  .control_call 0x8264 : { *(.control_call) }
  .data_call 0x829e : { *(.data_call) }
  .out_call 0xb636 : { *(.out_call) }
  .gate 0xef00 : { *(.gate) }
  .elite 0xf000 : { *(.text .text.*) . = ALIGN(4); *(.rodata .rodata.*) }
  /DISCARD/ : { *(.comment) *(.TC32.attributes) }
}
ASSERT(SIZEOF(.gate)<=256, "gate overlap")
ASSERT(SIZEOF(.elite)<=4096, "Elite area overrun")
