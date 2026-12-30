// SPDX-License-Identifier: GPL-3.0-or-later
// Ultimate 2 Wireless v1.10. These hooks never edit saved motor/RGB fields.
#ifndef HOST
#define V8(a) (*(volatile unsigned char *)(a))
#define CFG ((volatile unsigned char *)0x8466cc)
#define PERCENT V8(0x845f8c)
#define USB (V8(0x800598)&2)
#define DOCK (V8(0x800588)&128)
#define IDLE (*(volatile unsigned short*)0x845fe4)
#define STICK ((volatile unsigned short*)0x846d48)
extern void read_pc(unsigned char*,unsigned);
extern void motor(unsigned,unsigned);
extern void copy(unsigned char*,const unsigned char*,unsigned);
extern unsigned rf(void),bt(void);
extern void sleep_check(void);
#endif
#define NO_MOTORS 1
#define NO_RGB 2
#define KEEP_AWAKE 4
#define TAG 0xb8
// Slot two wheel alignment bytes. Last byte encodes a tag and three options.
void load_power(unsigned char *r,unsigned n){
    read_pc(r,n);
    unsigned char *p=r+1274;
    if(!(p[0]|p[1]) || (p[0]&p[1])==255){p[0]=0x73;p[1]=TAG|7;}
}
__attribute__((noinline)) unsigned low(void){
    unsigned f=CFG[1275],pct=PERCENT,w=CFG[507];
    if(CFG[1274]!=0x73 || (f&248)!=TAG || !pct || pct>w || w>99 || USB || DOCK)return 0;
    return f;
}
void drive(unsigned strength,unsigned side){
    motor((low()&NO_MOTORS)?0:strength,side);
}
// 0x10492 copies into a fresh UART frame, before its native checksum.
// CH32 status byte 6 selects normal lighting (1) or black (0).
// Preserve byte 7: changing it can erase saved colors on the peer.
// Leave profile indicators and the native lock/alert override intact.
void packet(unsigned char *out,const unsigned char *src,unsigned n){
    copy(out,src,n);
    if(n==9 && out[-3]==4 && (low()&NO_RGB))out[6]=0;
}
// The stock idle check compares adjacent samples about 100ms apart.
// Count a held stick too, outside 12.5% of travel on either axis.
void activity(void){
    if(CFG[1274]==0x73 && (CFG[1275]&252)==(TAG|KEEP_AWAKE) && (rf()||bt())){
        for(unsigned i=0;i<4;i++)
            if((unsigned)STICK[i]-28672u>8192u)IDLE=0;
    }
    sleep_check();
}
