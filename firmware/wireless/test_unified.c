// SPDX-License-Identifier: GPL-3.0-or-later
#undef NDEBUG
#include <assert.h>
#include <stdio.h>
#include <string.h>
#define HOST 1
static unsigned PR, PL, L4, R4, LOCKED, ACTIVE=3, PC_MODE=3;
static unsigned replies, passes, writes, report[16];
#define copy memcpy
static void original(unsigned short *h,unsigned char *p,unsigned r){(void)h;(void)p;(void)r;passes++;}
static void reply_header(unsigned short *h,unsigned char *out){memset(out,0,63);assert(*h==2);}
static void send_usb(void *p,unsigned n,unsigned id){
    assert(n==63 && id==2);
    memcpy(report,(char*)p+17,20);assert(report[0]==0x33443255);replies++;
}
static void send_rf(unsigned n,void *p){assert(n==37);send_usb(p,63,2);}
static void assign_pc(unsigned platform,unsigned i,unsigned mask){
    unsigned *map[]={&L4,&R4,&PR,&PL};
    assert(!platform && i<4);
    *map[i]=mask;writes++;
}
#include "unified.c"
static void request(unsigned char *p){
    unsigned short h[8]={2,0x5537,20,0,1592,0,0,0};
    unsigned char f[64]={0};
    memcpy(f+16,p+4,8);
    defaults(h,f,replies&1);
}
int main(void){
    unsigned char p[64]={129,119,55,85,0,1};
    for(unsigned k=0;k<4;k++){unsigned short h[8]={2,0x5537,20,0,1592,0,0,0};h[k==3?6:k]^=1;defaults(h,p,1);}
    assert(passes==4 && !writes && !replies);
    request(p);assert(replies==1 && !writes);
    const unsigned clear[]={0x2000000,0x4000000,0x200000,0x40000000};
    for(unsigned id=1;id<=4;id++){
        p[4]=id; p[6]=0; p[7]=0;
        memset(p+8,0,4);
        LOCKED=1;request(p);LOCKED=0;
#ifdef POWER
        ACTIVE=4;request(p);ACTIVE=id-1;
#else
        ACTIVE=0;request(p);ACTIVE=3;
#endif
        PC_MODE=1;request(p);PC_MODE=3;
        assert(report[id]==0 && writes==2*(id-1));
        request(p);assert(report[id]==0 && writes==2*id-1);
        p[7]=32;request(p);assert(writes==2*id-1 && report[id]==clear[id-1]);
        memcpy(p+8,&report[id],4);request(p);assert(writes==2*id);
        p[4]=0;request(p);assert(report[id]==8192);
    }
    for(unsigned id=5;id<256;id++){p[4]=id;request(p);}
    assert(writes==8);
    puts("Defaults simulation passed. All four mappings, pass-through, stale writes and mode guards.");
}
