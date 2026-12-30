// SPDX-License-Identifier: GPL-3.0-or-later
// PC config. Preserve factory defaults until Studio explicitly assigns a key.
#ifndef HOST
#define CFG ((const unsigned char *)0x8466cc)
extern void read_pc(unsigned char*,unsigned);
#endif

void seed(unsigned char *r,unsigned n){
    read_pc(r,n);
    unsigned char *p=r+1257;
    if(!(p[0]|p[1]|p[2]))p[0]=0xd5;
}

__attribute__((section(".sticks")))
unsigned sticks(unsigned *st, const unsigned char *p){
    st[0]=0x20200911;
    unsigned value=0;
    if(p[0]==0xd5)value=(p[1]|(p[2]<<16))&0x007f007f;
    st[1]=0x80008000|value;
    return p[0];
}

__attribute__((section(".buttons")))
void keys(unsigned *map){
    const unsigned char *p=CFG+546;
    for(unsigned i=0;i<16;i++){
        unsigned v=p[i&1]-0xb0u;
        if(v<16)map[i]=1u<<v;
        if(i&1)p+=52;
        if(i==7)p+=8;
        if(i==11)map+=2;
    }
}
