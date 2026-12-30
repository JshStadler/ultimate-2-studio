// SPDX-License-Identifier: GPL-3.0-only
#include "../../receiver/mouse/physical.h"
typedef unsigned char u8;
#ifndef HOST
#define BLOCK (*(volatile u8*)0x847ffa)
#define IDLE (*(volatile unsigned short*)0x845fe4)
#define LINK (*(volatile u8*)0x84615f)
extern void activity(void);
#define RAW (*(volatile unsigned*)0x845fe8)
#define ANALOG (*(volatile unsigned short*)0x846d40)
#define RADIO (*(volatile u8*)0x847f4f)
#define CFG ((const u8*)0x8466cc)
extern void copy(u8*,const u8*,unsigned),load(u8*,unsigned);
#endif
// PC config padding. Three bytes after macro counts and pairs before key_map.
static const unsigned short offsets[]={937,938,939,978,979,1030,1031,1082,1083};
static const u8 physical_bit[]={13,12,4,5,9,8,7,6,20,19,10,11,1,2,26,25,21,30};
static const u8 action_bit[]={31,13,12,4,5,9,8,7,6,20,19,10,11,1,26,25};
static const u8 defaults[]={0x21,0x43,0x65,0x87,0xa9,0xcb,0xdd,0xfe,0};
void seed_layout(u8 *p,unsigned n){
    load(p,n);
    if(n!=1592 || p[16]!=3 || p[17])return;
    for(unsigned i=0;i<12;i++){
        unsigned v=p[i<3?721+i:offsets[i-3]];
        if(v && v!=255)return;
    }
    p[721]='M';p[722]='K';p[723]=22; // 15 min + 21 five-minute extensions
    for(unsigned i=0;i<9;i++)p[offsets[i]]=defaults[i];
}
// Every 100 ms. Preserve the normal 15-minute shutdown and early idle thresholds.
// The original activity check still runs on every tick, including while extended.
void mouse_activity(void){
    unsigned count=BLOCK, idle=IDLE, limit=CFG[723];
    if(count){
        if(idle<=1)count=1;
        if(LINK!=1)count=0;
        else if(idle>=6000 && count<limit && limit<=46){
            IDLE=idle-3000;
            count++;
        }
        BLOCK=count;
    }
    activity();
}
static unsigned layout(unsigned raw,const u8 *p){
    if(p[721]!='M'||p[722]!='K'||(unsigned)p[723]-1>45)return raw;
    unsigned result=raw&9;
    if(!(raw&0x46383ff6u))return result;
    for(unsigned i=0;i<18;i++){
        if(!(raw&(1u<<physical_bit[i])))continue;
        unsigned v=p[offsets[i>>1]];
        result |= 1u<<action_bit[(v>>((i&1)*4))&15];
    }
    return result;
}
void physical(u8 *p,const u8 *src,unsigned n){
    copy(p,src,n);
    if(n!=19 || p[0]!=0xb0 || RADIO!=0)return;
    unsigned game=p[3]|(p[4]<<8)|(p[5]<<16);
    unsigned raw=RAW,analog=ANALOG;
    if((analog&255)>=64)raw|=1u<<19;
    if((analog>>8)>=64)raw|=1u<<20;
    unsigned w=pack_buttons(game,layout(raw,CFG),0);
    p[4]=w>>8;p[5]=w>>16;p[6]=w>>24;
    unsigned sum=0;
    for(unsigned i=0;i<17;i++)sum+=p[i];
    p[17]=sum;p[18]=sum>>8;
}

#include <stdint.h>
#ifndef HOST
#define BYTE(a) (*(volatile uint8_t *)(a))
#define HALF(a) (*(volatile uint16_t *)(a))
#define WORD(a) (*(volatile uint32_t *)(a))
#define MARK BYTE(0x846bd5)
#define LEVEL BYTE(0x846bd6)
#define DOCK_PWM WORD(0x8007a4)
#define HOME_PWM WORD(0x8007a8)
#define ENABLED BYTE(0x847e5b)
#define BRIGHT BYTE(0x8468c6)
#define RF_LINK BYTE(0x84615f)
#define MODE BYTE(0x847f4f)
#define EXTERNAL ((BYTE(0x800598)&2) || (BYTE(0x800588)&128) || BYTE(0x846524))
#define BUTTONS WORD(0x846d44)
#define MOTOR HALF(0x84652a)
#define WINDOW BYTE(0x847ffd)
extern void apply_light(void);
#endif
#define PERIOD (10000u<<16)


// Same entry point and gating as the dock patch. Capture the mode even at 0% brightness.
__attribute__((section(".signal"))) void feedback(void){
    unsigned w=WINDOW;
    if(!EXTERNAL && RF_LINK==1 && MODE==0){
        if((BUTTONS&9)==9)w=20;
        else w-=!!w;
        WINDOW=w;
        unsigned cue=0x6145u-MOTOR;
        if(w && cue<=1){
            BLOCK=cue;
            unsigned b=BRIGHT;
            if(ENABLED && b-1u<100){
                HOME_PWM=PERIOD | (b>=20 ? 0u:3000u);
                return;
            }
        }
    }else WINDOW=0;
    apply_light();
}
