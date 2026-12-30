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
#include "runtime.c"
int main(void){
 load(R,1592);assert(OPT[0]==210 && OPT[1]==33 && OPT[2]==20);
 for(unsigned b=1;b<=15;b++)for(unsigned t=0;t<=8;t++)for(unsigned w=0;w<=50;w++){
   PC[505]=210; PC[506]=t*16+b; PC[507]=w;
   memset(PC+508,1,640);mirror(R,1592);
   assert(!memcmp(OPT,PC+505,3)&&R[508]==0&&R[1147]==0&&R[18]==3);
   memset(STATE,0,4);s=2; PWM=(10000u<<16)|100; TICK=31u<<19;
   unsigned frames=0;
   for(unsigned f=0;f<251;f++){
     PERCENT=f%101;
     frames+=display()==2;
     assert((PWM&65535)==b*100+((PERCENT && PERCENT<=w)?310:0));
   }
   assert(frames==(t==8?0:t==0?251:(t*100+1)/3));
   s=1;assert(display()==(t==8?6:1));
   PWM=10000u<<16;display();assert(!(PWM&65535));
 }
 puts("6885 settings verified");
}
