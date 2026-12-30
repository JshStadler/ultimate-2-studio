// SPDX-License-Identifier: GPL-3.0-or-later
// USB-only shortcut for the four Windows Default buttons, not a record write.
// Keep the original dispatch for every other report.
#ifndef HOST
#define V8(a) (*(volatile unsigned char*)(a))
#define V32(a) (*(volatile unsigned*)(a))
#define ACTIVE V8(0x8466de)
#define PC_MODE V8(0x8466dc)
#define LOCKED V8(0x846040)
#define PR V32(0x846018)
#define PL V32(0x84601c)
#define L4 V32(0x846030)
#define R4 V32(0x846024)
extern void original(unsigned char *);
extern void fill(void *,unsigned,unsigned);
extern void send_reply(void *,unsigned,unsigned);
extern void assign_pc(unsigned,unsigned,unsigned);
#endif
void defaults(unsigned char *p) {
    if(p[0]!=129 || p[1]!=119 || p[2]!=55 || p[3]!=85){
        original(p);
        return;
    }
    // Header bytes 4..7 are operation (0=read,1..4=assign), version, mask LE.
    // The native setter expects L4 R4 PR PL. A cleared button passes itself through.
    unsigned out[16], id=p[4], mask=p[6]+256*p[7];
    if(p[5]!=1 || id>4 || PC_MODE!=3)return;
    fill(out,0,64);
    out[0]=0x00145537;
    out[1]=PR; out[2]=PL; out[3]=L4; out[4]=R4;
    if(id && ACTIVE==3 && !LOCKED){
        unsigned i=id-1;
        unsigned expected=p[8]+256*p[9]+65536u*p[10]+16777216u*p[11];
        unsigned before=out[id];
        if(!mask)mask=i<2 ? (0x2000000u<<i) : (i==2?0x200000u:0x40000000u);
        if(expected==before && mask!=before)assign_pc(0,i^2,mask);
    }
    // A write returns the previous state. Always read again to verify.
    send_reply(out,63,2);
}
