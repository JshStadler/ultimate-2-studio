// SPDX-License-Identifier: GPL-3.0-or-later
#undef NDEBUG
#include <assert.h>
#include <stdio.h>
#include <string.h>
#define HOST_TEST
static unsigned char pc[1592];
static _Alignas(8) unsigned char ram[0x50000];
#define AT(T,a) (*(volatile T *)(ram+((a)-0x800000u)))
static unsigned tries, resets, low_rgb;
static void original_load(unsigned char *r,unsigned n){memcpy(r,pc,n);}
static void load_mode(void){}
static void status_copy(unsigned char *out,const unsigned char *src,unsigned n){
    memcpy(out,src,n);
    if(n==9 && out[-3]==4 && low_rgb)out[6]=0;
}
static void activity(void){++tries;}
#include "lights.c"
#define PCT B(0x845f8c)
static void setup(unsigned rf){
    memset(ram,0,sizeof ram);
    B(0x800588)=rf?8:0;B(0x84615f)=rf;W(0x84445c)=!rf;
    H(0x8466dc)=rf?3:1;B(0x8466de)=3;

    H(0x845fe4)=5999;B(0x846034)=1;PCT=80;
    for(unsigned i=0;i<4;i++)H(0x846d48+2*i)=32768;
    B(CFG)=0x52;B(CFG+1)=0x4c;B(CFG+2)=60;
    resets=tries=0;
    init_quiet();
}
static void ticks(unsigned n){unsigned prior=tries;unsigned m=n;while(n--)maintenance();assert(tries==prior+m);}
static void signal_test(unsigned dark){
    u8 src[9]={0,0,0,0,2,1,1,6,4},f[13]={170,4,9,0},expect[9];
    for(unsigned i=0;i<=9;i++)for(unsigned j=0;j<2;j++){
        memcpy(expect,src,9);
        f[1]=j?4:12;
        if(j && i==9 && dark)expect[6]=0;
        lights(f+4,src,i);
        assert(!memcmp(f+4,expect,i));
    }
}
int main(void){
    u8 r[1592];
    for(unsigned j=0;j<256;j++){
        memset(pc,j,sizeof pc);
        options(r,sizeof pc);
        if(j==0||j==255)assert(!memcmp(r+1289,"\x52\x4c\x3c",3));
        else assert(!memcmp(r,pc,sizeof pc));
        for(unsigned t=0;t<2;t++){
            pc[1289]=0x52;pc[1290]=t?0x54:0x49;pc[1291]=j;
            options(r,1592);
            if(t?(j==160||j==161):(j>=192&&j<=207))assert(!memcmp(r+1289,"\x52\x4c\x3c",3));
            else assert(!memcmp(r,pc,sizeof pc));
            assert(!memcmp(r,pc,1289) && !memcmp(r+1292,pc+1292,300));
        }
    }
    const unsigned delays[]={0,15,30,60,120};
    for(unsigned rf=0;rf<2;rf++)for(unsigned i=0;i<5;i++){
        setup(rf);
        unsigned s=delays[i];B(CFG+2)=s;
        ticks(s?s*10-1:3000);signal_test(0);
        ticks(1);signal_test(s!=0);
        assert(H(0x845fe4)==5999);
        low_rgb=1;signal_test(1);low_rgb=0;
        KEYS=16;signal_test(0);KEYS=0;
        ticks(149);signal_test(0);
        for(unsigned a=0;a<4;a++){
            ticks(1200);signal_test(s!=0);
            H(0x846d48+2*a)=35000;ticks(1);signal_test(0);
            H(0x846d48+2*a)=32768;
        }
        ticks(1200);H(0x846d50)=1;signal_test(0);H(0x846d50)=0;
        ticks(1200);B(0x800598)=2;signal_test(0);ticks(1);assert(!DARK);
        assert(!resets);
    }
    puts("PASS: idle timeouts, lighting restoration, power flags, profile isolation and 100 ms activity checks");
}
