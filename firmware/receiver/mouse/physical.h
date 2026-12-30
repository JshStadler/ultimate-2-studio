// SPDX-License-Identifier: GPL-3.0-only
#pragma once
// XInput sends bits 0..13 and Guide (17) to Windows. Pack physical
// controls in the remaining bits of B0 only. The two stick clicks share
// one bit. Up to one face shortcut per sample, in Escape-first order.
#define PR_MASK (1u<<25)
#define PL_MASK (1u<<26)
#define GAME_MASK 0x23fffu
#define PHYSICAL 0x80000000u
static inline unsigned pack_buttons(unsigned game,unsigned raw,unsigned analog){
    unsigned face=raw&0x1000?4:raw&0x2000?3:raw&16?2:raw&32?1:0;
    unsigned v=raw&0xfc9; // directions, bumpers, View and Menu
    if(raw&6)v|=2;
    if(raw&PR_MASK)v|=4;
    v|=((face&3)<<4)|((face&4)<<10);
    unsigned aux=raw&PL_MASK?0x10000:0;
    if((raw&(1u<<19)) || (analog&255)>=64)aux|=0x4000;
    if((raw&(1u<<20)) || (analog>>8)>=64)aux|=0x8000;
    return (game&GAME_MASK)|PHYSICAL|(v<<18)|aux;
}
static inline unsigned desktop_buttons(unsigned wire){
    if(!(wire&PHYSICAL))return wire;
    unsigned v=wire>>18;
    unsigned b=(v&0xfcb)|(wire&0xc000);
    if(v&4)b|=PR_MASK;
    if(wire&0x10000)b|=PL_MASK;
    unsigned face=((v>>4)&3)|((v>>10)&4);
    return b|(face==4?0x1000:face==3?0x2000:face==2?16:face==1?32:0);
}
