// SPDX-License-Identifier: GPL-3.0-or-later
// Three alignment bytes between the macro count and first descriptor.
// Byte 505 is the settings version, 506 is time/brightness, 507 is warning %.

#ifndef HOST
#define REG8(a) (*(volatile unsigned char *)(a))
#define REG32(a) (*(volatile unsigned *)(a))
#define PERCENT REG8(0x845f8c)
#define PWM REG32(0x8007a8)
#define ENABLE REG8(0x800780)
#define TICK REG32(0x800740)
#define USB (REG8(0x800598)&2)
#define DOCK (REG8(0x800588)&128)
#define OPT ((volatile unsigned char *)0x8468c5)
#define STATE ((volatile unsigned char *)0x847e58)
extern unsigned slot(void);
extern void read_pc(unsigned char *, unsigned);
extern void fill(unsigned char *, unsigned, unsigned);
#endif

unsigned display(void) {
    unsigned v=OPT[1], warn=OPT[2];
    if(OPT[0]!=0xd2 || !(v&15) || v>0x8f || warn>50){v=0x21;warn=20;}
    if((ENABLE&32) && (PWM>>16)==10000 && (PWM&65535)){
        unsigned duty=(v&15)*100, pct=PERCENT;
        if(pct && pct<=warn && !USB && !DOCK){
            unsigned ph=(TICK>>19)&63;
            if(ph>31)ph=63-ph;
            duty+=ph*10;
        }
        PWM=(10000u<<16)|duty;
    }
    unsigned s=slot(), timeout=v>>4;
    if(s!=STATE[0] || timeout!=STATE[2]){
        STATE[0]=s; STATE[2]=timeout;
        STATE[1]=timeout*33+(timeout>=2)+(timeout>=5);
    }
    if(!timeout)return s;
    if(timeout==8 || !STATE[1])return 6;
    STATE[1]--;
    return s;
}
// Initialize only erased or empty padding in RAM. No writes to flash at boot.
__attribute__((noinline)) void load(unsigned char *r,unsigned n){
    read_pc(r,n);
    if((r[505]==0 && r[506]==0 && r[507]==0) ||
       (r[505]==255 && r[506]==255 && r[507]==255)){
        r[505]=0xd2;r[506]=0x21;r[507]=20;
    }
}
void mirror(unsigned char *r,unsigned n) {
    load(r,n);
    fill(r+500,0,5);
    fill(r+508,0,640);
    r[18]=3;r[19]=0;
}
