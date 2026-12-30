#undef NDEBUG
#include <assert.h>
#include <string.h>
#include <stdio.h>
#define HOST 1
static unsigned PERCENT,PWM,ENABLE=32,TICK,USB,DOCK,s;
static unsigned char PC[1592],R[1592],STATE[4];
#define OPT (R+505)
#define fill memset
static unsigned slot(void){return s;}
static void read_pc(unsigned char *r,unsigned n){memcpy(r,PC,n);}
#include "steady.c"
int main(void){
 load(R,1592);assert(OPT[0]==162 && OPT[1]==1 && OPT[2]==20);
 for(unsigned b=1;b<=15;b++)for(unsigned t=0;t<=8;t++)for(unsigned w=0;w<=50;w++){
   PC[505]=210; PC[506]=t*16+b; PC[507]=w;
   load(R,1592);assert(OPT[0]==160+t && OPT[1]==b && OPT[2]==w);
 }
 for(unsigned b=0;b<=100;b++)for(unsigned t=0;t<=8;t++)for(unsigned w=0;w<=99;w++){
   PC[505]=160+t; PC[506]=b; PC[507]=w;
   memset(PC+508,1,640);mirror(R,1592);
   assert(!memcmp(OPT,PC+505,3)&&R[508]==0&&R[1147]==0&&R[18]==3);
   memset(STATE,0,4);s=2; TICK=31u<<19;PERCENT=100;home(1);
   unsigned frames=0;
   for(unsigned f=0;f<251;f++){
     PERCENT=f%101;
     unsigned duty=b*100;
     if(b && PERCENT && PERCENT<=w) {
#ifdef CONTRAST
       duty=b>=8?duty/32:duty+620;
#else
       duty=b>=50?duty-1860:duty+310;
#endif
     }
     home(1);assert((PWM&65535)==duty && duty<=10000);
     frames+=display()==2;
     assert((PWM&65535)==duty);
   }
   assert(frames==(t==8?0:t==0?251:(t*100+1)/3));
   PERCENT=1;USB=1;home(1);assert((PWM&65535)==b*100);USB=0;
   DOCK=1;display();assert((PWM&65535)==b*100);DOCK=0;
   s=1;assert(display()==(t==8?6:1));
   home(0);display();assert(!(PWM&65535));
   home(1);OPT[1]=0;display();assert(!(PWM&65535));
   OPT[1]=7;PERCENT=100;display();assert((PWM&65535)==700);
 }
#ifdef CONTRAST
 OPT[2]=99;PERCENT=99;
 for(unsigned b=0;b<=100;b++){
   OPT[1]=b;
   for(unsigned step=0;step<64;step++){
     TICK=step<<19;display();
     unsigned phase=step<32?step:63-step;
     unsigned want=b==0?0:b<8?b*100+20*phase:b*100*(32-phase)/32;
     assert((PWM&65535)==want && want<=10000);
   }
 }
 puts("All 6464 brightness/phase combinations verified");
#endif
 puts("90900 settings and 6885 migrations verified");
}
