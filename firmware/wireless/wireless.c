// SPDX-License-Identifier: GPL-3.0-or-later
// Ultimate 2 Wireless 1.10 edition 1. Separate test builds for LED and BT.
typedef unsigned char u8;
typedef unsigned int u32;
#ifndef HOST
#define REG8(a) (*(volatile u8 *)(a))
#define REG32(a) (*(volatile u32 *)(a))
#define PERCENT REG8(0x845f8c)
#define PWM REG32(0x8007a8)
#define ENABLE REG8(0x800780)
#define TICK REG32(0x800740)
#define USB (REG8(0x800598)&2)
#define DOCK (REG8(0x800588)&128)
extern unsigned slot_led(void);
extern void read_pc(u8 *, unsigned);
extern void fill(u8 *, unsigned, unsigned);
#endif

// Stock task runs at ~30 ms. Never force the Home light on during an off
// phase, interfere with other PWM channels or write while PWM5 is disabled.
unsigned display(void) {
    unsigned pct=PERCENT;
    if ((ENABLE & 32) && (PWM>>16)==10000 && (PWM&65535)) {
        unsigned duty=100;
        if (pct && pct<=WARN && !USB && !DOCK) {
            unsigned phase=(TICK>>19)&63; // 2.097 s at 16 MHz
            if (phase>31) phase=63-phase;
            duty+=phase*10; // 1.0 - 4.1% duty, always visible
        }
        PWM=(10000u<<16)|duty;
    }
    return slot_led();
}

#ifdef MIRROR
// Called at startup in the Android branch only. Read the PC profile bank
// directly into the normal RAM working copy. Mode 1 is set by the caller.
// Clear all macro descriptors before any slot can be selected. No macro
// addresses or contents are read from the Android bank.
void mirror(u8 *rec,unsigned length) {
    read_pc(rec,length);
    fill(rec+500,0,648);
    rec[18]=3; rec[19]=0;  // start unmapped, short press selects first slot
}
#endif
