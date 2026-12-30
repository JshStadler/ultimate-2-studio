// SPDX-License-Identifier: GPL-3.0-only
#include "../../receiver/mouse/physical.h"
typedef unsigned char u8;
#ifndef HOST
#define RAW (*(volatile unsigned*)0x845fe8)
#define ANALOG (*(volatile unsigned short*)0x846d40)
#define RADIO (*(volatile u8*)0x847f4f)
extern void copy(u8 *,const u8 *,unsigned);
#endif
// Called in tagged_copy just before normal RF transmission. The original
// wrapper still handles Elite. B0 is PC XInput. Avoid unaligned word I/O.
void physical(u8 *p,const u8 *src,unsigned n){
    copy(p,src,n);
    if(n!=19 || p[0]!=0xb0 || RADIO!=0)return;
    unsigned game=p[3]|(p[4]<<8)|(p[5]<<16);
    unsigned w=pack_buttons(game,RAW,ANALOG);
    p[4]=w>>8;p[5]=w>>16;p[6]=w>>24;
    unsigned sum=0;
    for(unsigned i=0;i<17;i++)sum+=p[i];
    p[17]=sum;p[18]=sum>>8;
}
