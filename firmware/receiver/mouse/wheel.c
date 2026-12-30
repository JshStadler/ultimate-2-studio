// SPDX-License-Identifier: GPL-3.0-only
// U2W 6013 v1.06, XInput's existing keyboard / mouse interface only.
#include "wheel.h"
typedef uint8_t u8;
typedef uint16_t u16;
typedef struct {u16 command,value,index,length;} Setup;
extern void stock_control(unsigned),stock_chunk(void);
#ifdef HOST
static Setup setup;
static unsigned bad,ptr;
static u8 fifo[8];
static u16 remaining;
static const u8 *reply;
#define io fifo[ptr++]
#define carry m.residual
#else
#define setup (*(volatile const Setup *)0x843238)
#define bad (*(volatile uint32_t *)0x843230)
#define ptr (*(volatile u8 *)0x800100)
#define io (*(volatile u8 *)0x800101)
#define remaining (*(volatile u16 *)0x84322e)
#define reply (*(const u8 *volatile *)0x843234)
#define mode (*(volatile u8 *)0x84307c)
#define carry ((volatile int *)0x843c90)
#endif
static __attribute__((section(".extra"),noinline))
void feature(unsigned data,unsigned command){
    ptr=0;
    if(setup.length==2){
        if(command==0x01a1){
            if(!data){io=4;io=resolution;}
            return;
        }
        else{
            if(!data)return;
            unsigned id=io;
            unsigned flags=io;
            if(id==4 && !(flags&~5u)){
                carry[0]=0;carry[1]=0;
                resolution=flags;
                return;
            }
        }
    }
    bad=1;
}
static __attribute__((section(".desc"),noinline))
void descriptor(unsigned data,unsigned value){
    if(!data){
        unsigned size=value==0x2200?REPORT_LENGTH:9;
        reply=(const u8 *)(uintptr_t)(value==0x2200?0xff28:0xdf12);
        unsigned n=setup.length;
        remaining=n<size?n:size;
    }
    stock_chunk();
}
__attribute__((section(".ctrl")))
void wheel_control(unsigned data){
    unsigned cmd=setup.command;
    if(!mode){
        // Enumeration must always start with standard wheel units.
        if(!data && (cmd==0x0900 || (cmd==0x0680 && setup.value==0x0100)))resolution=0;
        if(setup.index==1){
            unsigned value=setup.value;
            if(cmd==0x0681 && (value==0x2200 || value==0x2100)){
                descriptor(data,value);
                return;
            }
            if(value==0x0304 && (cmd==0x01a1 || cmd==0x0921)){
                feature(data,cmd);
                return;
            }
        }
    }
    stock_control(data);
}
