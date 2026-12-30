// SPDX-License-Identifier: GPL-3.0-or-later
// Both transports deliver 16 aligned header bytes plus an unaligned packet.
// Normal reads still use the original firmware handler.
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
extern void original(unsigned short *,unsigned char *,unsigned);
extern void reply_header(unsigned short *,unsigned char *);
extern void copy(void *,const void *,unsigned);
extern void send_usb(void *,unsigned,unsigned);
extern void send_rf(unsigned,void *);
extern void assign_pc(unsigned,unsigned,unsigned);
#endif

__attribute__((section(".reply"),noinline))
void answer(unsigned short *h,unsigned *values,unsigned rf) {
    unsigned char out[64];
    reply_header(h,out);
    copy(out+17,values,20);
    if(rf)send_rf(37,out);
    else send_usb(out,63,2);
}

#ifdef POWER
#define SLOT_OK (ACTIVE<=3)
#else
#define SLOT_OK (ACTIVE==3)
#endif
void defaults(unsigned short *h,unsigned char *frame,unsigned rf) {
    if(h[0]!=2 || h[1]!=0x5537 || h[2]!=20 || h[6] || h[7]){
        original(h,frame,rf);
        return;
    }
    unsigned packed[2];
    copy(packed,frame+16,8);
    unsigned vals[5]={0x33443255, PR,PL,L4,R4};
    unsigned id=packed[0]&255,mask=packed[0]>>16;
    if((packed[0]&0xff00)==256 && id && id<=4 && SLOT_OK && PC_MODE==3 && !LOCKED){
        unsigned i=id-1;
        unsigned expected=packed[1];
        if(!mask)mask=i<2 ? (0x2000000u<<i) : (i==2?0x200000u:0x40000000u);
        if(expected==vals[id] && mask!=expected)assign_pc(0,i^2,mask);
    }
    answer(h,vals,rf);
}