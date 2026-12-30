// SPDX-License-Identifier: GPL-3.0-or-later
// Ultimate 2 Wireless 1.10, Link-Recovery only. No radio loop hooks.
typedef unsigned char u8;
typedef unsigned short u16;
typedef unsigned int u32;
#ifndef HOST_TEST
#define AT(T,a) (*(volatile T *)(a))
extern void original_load(u8*,unsigned),load_mode(void),status_copy(u8*,const u8*,unsigned),activity(void);
#endif
#define B(a) AT(u8,a)
#define H(a) AT(u16,a)
#define W(a) AT(u32,a)
#define CFG (0x8466ccu+1289)
#define KEYS W(0x845fe8)
#define USB ((B(0x800598)&2) || (B(0x800588)&128) || B(0x846524))
#define BT (W(0x84445c)==1 && H(0x8466dc)==1)
#define PAIR (B(0x845fa0) || B(0x84615c))
// Unused bytes above the stack following elite_name_ram[26].
#define QUIET H(0x847ff8)
#define DARK B(0x847ffc)
#define DEFAULT_SEC 60u

// Reuse the retired RT/RI padding. Never save a profile or write user flash here.
void options(u8 *r,unsigned n){
    original_load(r,n);
    if(n!=1592)return;
    u8 *p=r+1289;
    if(!(p[0]|p[1]|p[2]) || (p[0]&p[1]&p[2])==255 ||
       (p[0]==0x52 && ((p[1]==0x49 && (p[2]&240)==0xc0) ||
                        (p[1]==0x54 && (p[2]&254)==0xa0)))){
        p[0]=0x52;p[1]=0x4c;p[2]=DEFAULT_SEC;
    }
}

void init_quiet(void){
    QUIET=0;DARK=0;
    load_mode();
}

static inline unsigned seconds(void){
    unsigned s=B(CFG+2);
    if(B(CFG)==0x52 && B(CFG+1)==0x4c &&
       (!s || s==15 || s==30 || s==60 || s==120))return s;
    return DEFAULT_SEC;
}

// Executed only from the existing 100 ms maintenance path. Count a held
// button or trigger even if the normal auto-off timer ignores steady input.
static inline void lighting(void){
    unsigned s=seconds();
    if(!s || USB || PAIR || B(0x846034)!=1 || (!BT && B(0x84615f)!=1) ||
       KEYS || H(0x846d50) || H(0x845fe4)<=1)goto wake;
    for(unsigned i=0;i<4;i++)
        if((unsigned)H(0x846d48+2*i)-30720u>4096u)goto wake;
    if(QUIET<1200)QUIET++;
    DARK=QUIET>=s*10;
    return;
wake:
    QUIET=0;DARK=0;
}

// Modify only a fresh 9-byte lighting frame. Keep the previous battery saver,
// effect byte, stored colors and the profile indicators intact.
void lights(u8 *out,const u8 *src,unsigned n){
    status_copy(out,src,n);
    if(n!=9 || out[-3]!=4)return;
    if(KEYS || H(0x846d50)){QUIET=0;DARK=0;}
    if(DARK && out[6]==1 && !USB && !PAIR)out[6]=0;
}


// Only the existing 100 ms activity check. Leave the radio switch unmodified.
void maintenance(void){
    activity();
    lighting();
}
