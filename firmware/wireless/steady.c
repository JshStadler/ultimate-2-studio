// SPDX-License-Identifier: GPL-3.0-or-later
// Three alignment bytes between the macro count and first descriptor.
// Byte 505 is 0xA0 | timeout, 506 is brightness, 507 is warning %.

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


// Every caller of the original Home helper now reaches this same writer.
// The logical latch is separate from PWM so a saved zero can be raised again.
__attribute__((noinline)) void apply_light(void) {
    unsigned brightness=OPT[1], warn=OPT[2];
    if ((unsigned)(OPT[0]-0xa0)>8 || brightness>100 || warn>99) {
        brightness=1; warn=20;
    }
    unsigned duty=brightness*100, pct=PERCENT;
    if(brightness && pct && pct<=warn && !USB && !DOCK){
        unsigned ph=(TICK>>19)&63;
        if(ph>31)ph=63-ph;
#ifdef CONTRAST
        // Keep low settings dim. At 8% and above dip to 1/32 of the set duty.
        if (brightness<8) duty+=ph*20;
        else duty=(duty*(32-ph))>>5;
#else
        // High brightness pulses downwards so the duty never exceeds 100%.
        if(brightness>=50) duty-=ph*60;
        else duty+=ph*10;
#endif
    }
    unsigned value=(10000u<<16)|(STATE[3]?duty:0);
    if(PWM!=value)PWM=value;
}
void home(unsigned on){
    STATE[3]=on!=0;
    apply_light();
}
#define EXTRA __attribute__((noinline,section(".extra")))
EXTRA unsigned display(void){
    if((ENABLE&32) && (PWM>>16)==10000)apply_light();
    unsigned s=slot(), timeout=OPT[0]-0xa0;
    if(timeout>8)timeout=2;
    if(s!=STATE[0] || timeout!=STATE[2]){
        STATE[0]=s; STATE[2]=timeout;
        STATE[1]=timeout*33+(timeout>=2)+(timeout>=5);
    }
    if(!timeout)return s;
    if(timeout==8 || !STATE[1])return 6;
    STATE[1]--;
    return s;
}

// The RAM copy alone is migrated until the next normal settings save.
EXTRA void load(unsigned char *r,unsigned n) {
    read_pc(r,n);
    unsigned char *p=r+505;
    if(p[0]==0xd2 && p[1]<=0x8f && (p[1]&15) && p[2]<=50) {
        p[0]=0xa0|(p[1]>>4); p[1]&=15;
    } else if((!p[0] && !p[1] && !p[2]) ||
              (p[0]==255 && p[1]==255 && p[2]==255)){
        p[0]=0xa2;p[1]=1;p[2]=20;
    }
}
EXTRA void mirror(unsigned char *r,unsigned n) {
    load(r,n);
    fill(r+500,0,5);
    fill(r+508,0,640);
    r[18]=3;r[19]=0;
}
