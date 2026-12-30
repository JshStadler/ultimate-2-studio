// SPDX-License-Identifier: GPL-3.0-or-later
// U2W Switch 1 build, v6. Last-used device indices for the three modes
// use bits 0..5 of byte 40. Keep one independent BT mapping in bits 6..7.
typedef unsigned char u8;
#ifndef HOST_TEST
typedef struct {u8 cfg, modes, mask, last_mode_slots, slot, mode, gen, wired;} s2_bt_boot_t;
extern void s2_cfg_load_bt(s2_bt_boot_t *);
extern int s2_cfg_save_bt(s2_bt_boot_t *,u8);
extern unsigned scan(const u8 *,unsigned,unsigned);
extern void mirror(u8 *,unsigned);
#define pct (*(volatile u8 *)0x845f8c)
#endif
unsigned face_bt(const u8 *columns,unsigned count,unsigned row) {
    unsigned key=scan(columns,count,row);
    return key==3 ? 2 : key;
}
static inline int enabled(const u8 *r,unsigned p) {
    return p==3 || (p<3 && r[4*p]==0x11 && r[4*p+1]==9 &&
                        r[4*p+2]==0x20 && r[4*p+3]==0x20);
}
void restore_bt(u8 *r,unsigned n) {
    s2_bt_boot_t b;
    mirror(r,n); // original clears macros, selects Default
    if(n!=1592)return;
    s2_cfg_load_bt(&b);
    unsigned p=((b.last_mode_slots>>6)+3)&3;
    if(enabled(r,p))r[18]=p;
}
// Only entered via the normal delayed-save branches at shutdown / mode switch.
// Never send a RAM mirror to either native profile bank.
void remember_bt(const u8 *r,unsigned n,unsigned unused) {
    (void)unused;
    unsigned level=pct;
    if(n!=1592 || r[16]!=1 || r[17] || r[19] || level<=5 || level>100)return;
    unsigned p=r[18];
    if(!enabled(r,p))return;
    s2_bt_boot_t b;
    s2_cfg_load_bt(&b);
    unsigned encoded=((p+1)&3)<<6;
    if((b.last_mode_slots&192)==encoded)return;
    b.last_mode_slots=(b.last_mode_slots&63)|encoded;
    s2_cfg_save_bt(&b,0);
}
