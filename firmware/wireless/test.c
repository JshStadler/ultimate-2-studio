// SPDX-License-Identifier: GPL-3.0-or-later
#include <stdio.h>
#undef NDEBUG
#include <assert.h>
#include <string.h>
#define HOST 1
#define MIRROR 1
#define WARN 20
static unsigned PERCENT, PWM, ENABLE, TICK, USB, DOCK, calls;
static unsigned slot_led(void){++calls;return 6;}
static unsigned char pc[1592];
static void read_pc(unsigned char *buf,unsigned n){assert(n==sizeof pc);memcpy(buf,pc,n);}
#define fill memset
#include "wireless.c"
int main(void){
    const unsigned cycle=10000u<<16;
    for(unsigned pct=0;pct<256;pct++)for(unsigned t=0;t<64;t++)for(unsigned mask=0;mask<32;mask++){
        PERCENT=pct; TICK=t<<19; ENABLE=mask&1?32:0; USB=mask&2; DOCK=mask&4;
        PWM=(mask&8?cycle:0)+(mask&16?100:0);
        unsigned before=PWM;
        assert(display()==6);
        if((mask&25)!=25)assert(PWM==before);
        else {
            unsigned pulse=(pct>=1 && pct<=20 && !USB && !DOCK)?10*(t<32?t:63-t):0;
            assert(PWM==cycle+100+pulse);
        }
    }
    PERCENT=20; TICK=31u<<19; ENABLE=32; USB=DOCK=0; PWM=cycle+100;
    display();assert(PWM==cycle+410);PERCENT=21;display();assert(PWM==cycle+100);
    for(unsigned n=0;n<8;n++){
        unsigned char buf[1594];
        memset(buf,0x55,sizeof buf);
        for(unsigned i=0;i<sizeof pc;i++)pc[i]=(i+n*23)&255;
        for(unsigned j=0;j<3;j++){unsigned flag=n&(1<<j)?0x20200911u:0xffffffffu;memcpy(pc+j*4,&flag,4);}
        mirror(buf+1,1592);
        for(unsigned i=0;i<1592;i++){
            unsigned expected=i==18?3:(i==19||(i>=500 && i<1148))?0:pc[i];
            assert(buf[i+1]==expected);
        }
        assert(buf[0]==0x55 && buf[1593]==0x55);
    }
    printf("%u LED frames and eight profile combinations passed\n",calls);
    return 0;
}
