// SPDX-License-Identifier: GPL-3.0-or-later
#undef NDEBUG
#include <assert.h>
#include <stdio.h>
#include <string.h>
#define HOST 1
static unsigned PR, PL, L4, R4, LOCKED, ACTIVE=3, PC_MODE=3;
static unsigned replies, passes, writes, report[16];
#define fill memset
static void original(unsigned char *p){(void)p;passes++;}
static void send_reply(void *p,unsigned n,unsigned id){
    assert(n==63 && id==2);
    memcpy(report,p,64);assert(report[0]==0x145537);replies++;
}
static void assign_pc(unsigned platform,unsigned i,unsigned mask){
    unsigned *map[]={&L4,&R4,&PR,&PL};
    assert(!platform && i<4);
    *map[i]=mask;writes++;
}
#include "defaults.c"
int main(void){
    unsigned char p[64]={129,119,55,85,0,1};
    for(unsigned k=0;k<4;k++){p[k]^=1;defaults(p);p[k]^=1;}
    assert(passes==4 && !writes && !replies);
    defaults(p);assert(replies==1 && !writes);
    const unsigned clear[]={0x2000000,0x4000000,0x200000,0x40000000};
    for(unsigned id=1;id<=4;id++){
        p[4]=id; p[6]=0; p[7]=0;
        memset(p+8,0,4);
        LOCKED=1;defaults(p);LOCKED=0;
        ACTIVE=0;defaults(p);ACTIVE=3;
        PC_MODE=1;defaults(p);PC_MODE=3;
        assert(report[id]==0 && writes==2*(id-1));
        defaults(p);assert(report[id]==0 && writes==2*id-1);
        p[7]=32;defaults(p);assert(writes==2*id-1 && report[id]==clear[id-1]);
        memcpy(p+8,&report[id],4);defaults(p);assert(writes==2*id);
        p[4]=0;defaults(p);assert(report[id]==8192);
    }
    for(unsigned id=5;id<256;id++){p[4]=id;defaults(p);}
    assert(writes==8);
    puts("Defaults simulation passed. All four mappings, pass-through, stale writes and mode guards.");
}
