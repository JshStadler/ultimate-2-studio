// SPDX-License-Identifier: GPL-3.0-or-later
#include <assert.h>
#include <stdio.h>
#include <string.h>
#define HOST
static unsigned char CFG[1592], PERCENT, USB, DOCK;
static unsigned short IDLE, STICK[4];
static unsigned radio,bluetooth,checked,pwm[2];
static void sleep_check(void){checked++;}
static unsigned bt(void){return bluetooth;}
static unsigned rf(void){return radio;}
static void read_pc(unsigned char *r,unsigned n){assert(r==CFG && n==sizeof CFG);}
static void motor(unsigned strength,unsigned side){assert(side<2);pwm[side]=strength;}
static void copy(unsigned char *out,const unsigned char *src,unsigned n){memcpy(out,src,n);}
#include "power.c"
int main(void){
    for(unsigned v=0;v<256;v++){
        CFG[1274]=CFG[1275]=v;
        load_power(CFG,sizeof CFG);
        if(!v||v==255)assert(CFG[1274]==0x73 && CFG[1275]==0xbf);
        else assert(CFG[1274]==v && CFG[1275]==v);
    }
    for(unsigned f=0;f<8;f++){
        CFG[1275]=TAG|f;
        for(unsigned w=0;w<=100;w++)for(unsigned p=0;p<=101;p++)for(unsigned supply=0;supply<4;supply++){
            CFG[507]=w; PERCENT=p; USB=supply&1; DOCK=supply&2;
            unsigned save=(!supply && p && p<=w && w<=99)?f:0;
            drive(41,0);drive(90,1);
            assert(pwm[0]==((save&1)?0:41) && pwm[1]==((save&1)?0:90));
            unsigned char frame[14]={170,4,9,0},original[]={1,2,3,4,5,6,1,2,0};
            packet(frame+4,original,9);
            assert(!memcmp(frame+4,original,6) && frame[12]==0 && frame[13]==0);
            assert(original[6]==1 && frame[10]==((save&2)?0:1) && frame[11]==2);
            frame[1]=16;packet(frame+4,original,9);assert(frame[10]==1 && frame[11]==2);
            frame[1]=4;packet(frame+4,original,8);assert(frame[10]==1 && frame[11]==2);
            assert(CFG[507]==w && CFG[1275]==(TAG|f));
        }
        for(unsigned mode=0;mode<3;mode++)for(unsigned i=0;i<4;i++){
            radio=mode==1;bluetooth=mode==2;
            for(unsigned j=0;j<4;j++)STICK[j]=32768;
            for(unsigned x=0;x<=65535;x++){
                STICK[i]=x;IDLE=8998;checked=0;activity();
                assert(checked==1 && IDLE==((mode && (f&4) && (x<28672||x>36864))?0:8998));
            }
        }
    }
    PERCENT=10;CFG[507]=20;USB=DOCK=0;CFG[1274]=0;assert(!low());
    puts("Power tests passed: motor and RGB flags, restoration, supply, report isolation, held sticks and drift.");
}
