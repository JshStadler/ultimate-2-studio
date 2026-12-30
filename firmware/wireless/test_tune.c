// SPDX-License-Identifier: GPL-3.0-or-later
#include <assert.h>
#include <stdio.h>
#include <string.h>
#define HOST
static unsigned char CFG[1592];
static void read_pc(unsigned char *r,unsigned n){assert(r==CFG && n==sizeof CFG);}
#include "tune.c"
int main(void){
    unsigned st[3]={0},out[22];
    assert(!sticks(st,CFG+1257) && st[1]==0x80008000);
    seed(CFG,sizeof CFG);
    for(unsigned i=0;i<128;i++)for(unsigned j=0;j<128;j++){
        CFG[1258]=i;CFG[1259]=j;
        assert(sticks(st,CFG+1257)==0xd5);
        assert(st[0]==0x20200911 && st[1]==(0x80008000|i|(j<<16)) && !st[2]);
    }
    for(unsigned i=0;i<16;i++)for(unsigned j=0;j<256;j++){
        unsigned pos=546+216*(i/8)+52*((i/2)%4)+(i%2);
        CFG[pos]=j;
        for(unsigned k=0;k<22;k++)out[k]=9000+k;
        keys(out);
        for(unsigned k=0;k<22;k++)
            assert(out[k]==(k==(i>=12?i+2:i) && j>=176 && j<192 ? 1u<<(j-176):9000+k));
        CFG[pos]=0;
    }
    puts("Default ranges, keys, protected buttons and invalid values passed");
}
