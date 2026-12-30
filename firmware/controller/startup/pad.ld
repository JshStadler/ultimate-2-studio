combo_init = 0xbde0;
rf_init = 0xff94;
scan = 0xa328;
load_cfg = 0xba44;
save_cfg = 0xbc5a;
copy = 0x135f0;
SECTIONS {
  .startup 0xa810 : { *(.text) }
  .tag 0x28800 : { *(.tag) }
  /DISCARD/ : { *(.comment) *(.TC32.attributes) }
}
ASSERT(SIZEOF(.startup)<=116, "startup too large")
ASSERT(SIZEOF(.tag)<=2048, "extension too large")
