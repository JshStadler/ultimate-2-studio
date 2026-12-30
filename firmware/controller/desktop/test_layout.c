// SPDX-License-Identifier: GPL-3.0-only
#undef NDEBUG
#include <assert.h>
#include <stdio.h>
#include <string.h>
#define HOST
static unsigned RADIO,ANALOG,RAW;
static unsigned char CFG[1592];
#define copy memcpy
static void load(unsigned char *p,unsigned n){(void)p;(void)n;}
static unsigned BLOCK,IDLE,LINK,WINDOW,BUTTONS,MOTOR,EXTERNAL,ENABLED,BRIGHT,HOME_PWM;
#define RF_LINK LINK
#define MODE RADIO
#define DOCK_PWM dummy
static void apply_light(void){}
static void activity(void){IDLE++;}
#include "layout.c"
static unsigned elapsed(void){
    unsigned ticks=0;
    while(IDLE<9000){mouse_activity();ticks++;assert(ticks<=144000);}
    return ticks;
}
static void timer_test(void){
    LINK=1;
    assert(CFG[723]==22 && elapsed()==9000);
    for(unsigned limit=1;limit<=46;limit++){
        CFG[723]=limit;IDLE=0;BUTTONS=9;MOTOR=0x6144;feedback();
        assert(BLOCK==1);
        BUTTONS=0;MOTOR=0;feedback();
        assert(elapsed()==9000+(limit-1)*3000);
    }
    CFG[723]=22;IDLE=0;
    for(int i=0;i<35000;i++)mouse_activity();
    IDLE=0;assert(elapsed()==72000);
    IDLE=0;BUTTONS=9;MOTOR=0x6145;feedback();assert(!BLOCK && elapsed()==9000);
    IDLE=0;MOTOR=0x6144;feedback();LINK=0;assert(elapsed()==9000 && !BLOCK);
    LINK=1;RADIO=1;feedback();assert(!BLOCK);
    RADIO=0;EXTERNAL=1;feedback();assert(!BLOCK);
    EXTERNAL=0;ENABLED=1;BRIGHT=5;feedback();assert(BLOCK==1 && HOME_PWM==(PERIOD|3000));
    puts("PASS: 15-240 min, activity reset, exit, RF loss, other modes and Home brightness");
}
int main(void){
    CFG[16]=3;
    CFG[978]=7;
    seed_layout(CFG,1592);assert(!CFG[721]);
    CFG[978]=0;
    seed_layout(CFG,1592);assert(CFG[721]=='M');
    timer_test();
    unsigned char msg[19]={0xb0},d[19];
    unsigned wire;
    for(unsigned i=0;i<18;i++){
        RAW=1u<<physical_bit[i];
        physical(d,msg,19);
        memcpy(&wire,d+3,4);
        assert(wire==pack_buttons(0,RAW,0));
    }
    for(unsigned i=0;i<18;i++)for(unsigned a=0;a<16;a++){
        unsigned k=offsets[i/2],shift=4*(i&1);
        CFG[k]=(CFG[k]&~(15<<shift))|(a<<shift);
        RAW=1u<<physical_bit[i];physical(d,msg,19);
        memcpy(&wire,d+3,4);
        assert(wire==pack_buttons(0,1u<<action_bit[a],0));
        unsigned sum=0;
        for(int j=0;j<17;j++)sum+=d[j];
        assert(sum==d[17]+256u*d[18]);
        assert((layout(RAW|9,CFG)&9)==9);
    }
    RADIO=1;physical(d,msg,19);assert(!memcmp(d,msg,19));
    puts("PASS: 18 default buttons, all 288 assignments, independent toggle, RF sum and mode gate");
}
