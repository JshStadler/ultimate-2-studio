scan = 0xa328;
stock_cfg = 0x10c28;
stock_dev = 0x10cc4;
SECTIONS {
  .select 0xa3de : { *(.select) }
  .hooks wired_pool : { *(.text) }
  /DISCARD/ : { *(.comment) *(.TC32.attributes) }
}
ASSERT(SIZEOF(.select) == 28, "wired selection overlaps recall")
ASSERT(ADDR(.hooks) + SIZEOF(.hooks) <= 0x29000, "tail overflow")
