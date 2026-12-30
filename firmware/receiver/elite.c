// SPDX-License-Identifier: GPL-3.0-only
// 8BitDo Ultimate 2 Wireless adapter v1.06. GIP behavior based on
// mihailovily/8bitdont csrc/adapter_v2.c (GPLv3). TC32 board glue is U2W-specific.
#include <stdint.h>
#include "metadata.h"
typedef uint8_t u8;
typedef uint16_t u16;
typedef uint32_t u32;
#define MS(x) ((x)*16000u)
#define LIVE 0x454c5401u
enum { OFF, WAITING, ACTIVE, SLEEP };
typedef struct {
    u32 announce, last, rumble_at, duration;
    u8 ack[8][4], head, tail, seq, desc_seq, pos, sending, phase, guide;
    u8 delay, left, right, reported;
    u32 status_at;
} Session;
typedef struct {
    u32 signature;
    volatile u8 enabled;
    Session bus;
} State;
typedef struct { u8 type, request; u16 value, index, length; } Request;
#ifdef HOST
static State ram;
#define S (&ram)
static u32 ticks,buttons,bad;
static u16 sticks[4],triggers,remaining;
static u8 ready,aux,paused,ptr,configured,charge;
static const u8 *reply;
static Request req;
#define Q (&req)
#else
#define R8(addr) (*(volatile u8 *)(addr))
#define R16(addr) (*(volatile u16 *)(addr))
#define R32(addr) (*(volatile u32 *)(addr))
#define ticks R32(0x800740)
#define buttons R32(0x843644)
#define sticks ((volatile u16 *)0x84363c)
#define triggers R16(0x843648)
// Stock RF 0x76/77 byte 15, copied at RAM 0x15f4. DInput byte 14.
#define charge R8(0x84307b)
#define S ((State *)0x843c00)
#define Q ((const volatile Request *)0x843238)
#define remaining R16(0x84322e)
#define reply (*(const u8 *volatile *)0x843234)
#define bad R32(0x843230)
#define ptr R8(0x800100)
#define ready R8(0x8433ed)
#define aux R8(0x8433ee)
#define paused R8(0x84322a)
#define configured R8(0x84322c)
#endif
#define G (S->bus)
extern void stock_poll(void), stock_control(unsigned), stock_chunk(void);
extern void motors(unsigned,unsigned);
extern int send4(const u8 *,unsigned,unsigned);
static void clear(void *dest, unsigned n){
    u8 *p=dest;
    while (n--) *p++=0;
}
static void copy(u8 *p,const u8 *q,unsigned n){while(n--) *p++=*q++;}
static void stop(void){
    G.duration=0;
    motors(0,0);
}
static void start(u32 now) {
    clear(&G,sizeof G);
    ready=2;
    aux=0;
    G.phase=WAITING;
    G.announce=now-MS(470);
}
static u8 next(void) {return G.seq==255 ? 1 : G.seq+1;}
/* Learn the mode during the initial unlinked RF traffic. A normal 0x73
 * stick or 0x77 IMU packet means DInput. The controller marks Elite by
 * clearing bit 5 after building that packet. Restore it before stock
 * dispatch, including for the combined stick+IMU extension. */
#ifdef HOST
static u8 linked, rf_len;
#else
#define linked R8(0x8432b0)
#define rf_len R8(0x8432c9)
#endif
void startup_mode(u8 *dma){
    u8 type=dma[5], len=rf_len;
    if(!(((type|32)==0x73 && (len==19 || len==31)) ||
         ((type|32)==0x77 && len==18)))return;
    dma[5]=type|32;
    if(!linked){
        S->enabled=(type&32)==0;
        S->signature=LIVE;
    }
}
static int selected(void){return S->signature==LIVE && S->enabled==1;}

/* Telink EP0 uses 8-byte packets. The stock USB engine owns IN4 and OUT5. */
static const u8 device[]={18,1,0,2,255,0x47,0xd0,8,0x5e,4,0,11,8,4,1,2,3,1};
static const u8 config[]={
    9,2,36,0,1,1,0,0x80,0xfa,
    9,4,0,0,2,0xff,0x47,0xd0,0,
    4,0xff,1,0, /* vendor descriptor keeps the last EP0 packet short */
    7,5,0x84,3,64,0,2, 7,5,5,3,64,0,4
};
static const u8 name[]={22,3,'C',0,'o',0,'n',0,'t',0,'r',0,'o',0,'l',0,'l',0,'e',0,'r',0};
static const u8 os[]={18,3,'M',0,'S',0,'F',0,'T',0,'1',0,'0',0,'0',0,0x90,0};
static const u8 zero[2]={0};
static const u8 one[]={1};

void control(unsigned data){
    if (!selected()){stock_control(data);return;}
    u8 type=Q->type, cmd=Q->request;
    const u8 *p=0;
    unsigned n=0;
    if(type==0 && cmd==5){stock_control(data);return;} /* address handled by stock hardware */
    if(type==0 && cmd==9){
        if(!data) {
            if(Q->value>1){bad=1;return;}
            stop();
            configured=(u8)Q->value;
            if(configured)start(ticks);
            else {ready=0;G.phase=OFF;}
        }
        return;
    }
    if (type==0x80 && cmd==6) {
        switch(Q->value){
        case 0x100: p=device;n=sizeof device;break;
        case 0x200: p=config;n=sizeof config;break;
        case 0x302: p=name;n=sizeof name;break;
        case 0x3ee: p=os;n=sizeof os;break;
        case 0x300: case 0x301: case 0x303: stock_control(data);return;
        default: bad=1;return;
        }
    } else if(type==0xc0 && cmd==0x90 && Q->index==4){
        p=msos_compat_xgip10;n=sizeof msos_compat_xgip10;
    } else if(type==0x80 && cmd==8){
        p=configured?one:zero;n=1;
    } else if(type==0x81 && cmd==10){p=zero;n=1;}
    else if(type>=0x80 && type<=0x82 && cmd==0){p=zero;n=2;}
    else if((type==1 && cmd==11 && Q->value==0) || (type==2 && cmd==1 && !Q->value))return;
    else {bad=1;return;}
    if(!data){
        reply=p;
        remaining=n<Q->length?n:Q->length;
        if(p==config && Q->length>=sizeof config && (ready!=2 || G.phase==OFF))
            start(ticks); /* some USB engines consume SET_CONFIGURATION automatically */
    }
    ptr=0;
    stock_chunk();
}
static u8 scale(unsigned x){return x>=100 ? 255 : ((x*255u+50u)*5243u)>>19;}
static void rumble(u32 now) {
    u32 age=now-G.rumble_at;
    if(!G.duration)return;
    if(age>=G.duration)stop();
    else if(G.delay && age>=MS(10)*G.delay) {
        G.delay=0;
        motors(G.left,G.right);
    }
}
/* Return nonzero to consume the OUT transfer instead of the stock HID parser. */
int output(const u8 *p,unsigned n){
    if(!selected())return 0;
    if(n<4 || n>64 || p[3]>n-4 || G.phase==OFF || ready!=2)return 1;
    unsigned cmd=p[0],len=p[3],flags=p[1];
    if(flags&0xcf)return 1; /* unsupported client or chunked host packet */
    if(flags&16){
        unsigned h=(G.head+1)&7;
        if(h==G.tail)return 1;
        copy(G.ack[G.head],p,4);
        G.head=h;
    }
    if(cmd==4 && !len) {
        G.pos=0; G.sending=1; G.seq=next();G.desc_seq=G.seq;
    }else if(cmd==5 && len){
        if(!p[4]){G.phase=ACTIVE;G.last=ticks-MS(2);G.guide=0;G.reported=0;G.status_at=ticks;}
        else if(p[4]==1 || p[4]==4){G.phase=SLEEP;G.sending=0;stop();}
    }else if(cmd==9 && len>=7 && !p[4] && G.phase==ACTIVE){
        G.left=(p[5]&2)?scale(p[8]):0;
        G.right=(p[5]&1)?scale(p[9]):0;
        G.delay=len>=8?p[11]:0;
        G.rumble_at=ticks;
        G.duration=(p[10]+G.delay)*MS(10);
        if(!p[10] || (!G.left && !G.right))stop();
        else if(G.delay)motors(0,0);
        else motors(G.left,G.right);
    }
    return 1;
}
static int tx(u8 *p,unsigned n){return send4(p+1,n-1,p[0]);}
static void input(u8 *p,u32 b) {
    static const u8 map[18]={0,3,13,12,4,5,9,8,7,6,10,11,1,2,30,25,21,26};
    u32 m=0;
    for(unsigned i=0;i<18;i++)m|=((b>>map[i])&1u)<<(i+2);
    p[0]=32;p[3]=34;p[4]=m;p[5]=m>>8;p[18]=m>>16;
    unsigned tr=triggers;
    for(unsigned i=0;i<2;i++){
        unsigned x=(tr>>(8*i))&255;
        if(!x && ((b>>(14+i))&1u))x=255;
        unsigned y=(x<<2)|(x>>6);
        p[6+i*2]=y;p[7+i*2]=y>>8;
    }
    /* Match this adapter's stock XInput converter at RAM 0x1ae0..0x1b34. */
    for(unsigned i=0;i<4;i++){
        u16 v=32767u-sticks[i];
        p[10+2*i]=v; p[11+2*i]=v>>8;
    }
}
// GIP Status has four levels. Send only known data, after enumeration,
// and retry at the next free endpoint opportunity. Do not change input phase.
static u8 battery_status(void){
    unsigned pct=charge & 127;
    if(!pct || pct>100)return 0;
    return 0x88u | ((pct>5)+(pct>20)+(pct>60));
}
static void service(u32 now,u32 b){
    u8 p[64];
    clear(p,sizeof p);
    p[2]=next();
    if(G.head!=G.tail){
        const u8 *a=G.ack[G.tail];
        p[0]=1;p[1]=32;p[2]=a[2];p[3]=9;p[5]=a[0];p[6]=a[1]&32;p[7]=a[3];
        if(tx(p,13))G.tail=(G.tail+1)&7;
    }else if(G.sending){
        unsigned off=G.pos,left=sizeof(gip_metadata)-off;
        unsigned count=left>58?58:left;
        unsigned x=off?off:sizeof(gip_metadata),h=x>127?6:5;
        p[0]=4;p[1]=!off?0xe0:left?0xa0:0xb0;p[2]=G.desc_seq;p[3]=count;
        p[4]=x>127?128|(x&127):x;p[5]=x>>7;
        copy(p+h,gip_metadata+off,count);
        if(tx(p,count+h)){
            if(!left)G.sending=0;
            G.pos+=count; G.announce=now;
        }
    }else if(G.phase==WAITING && now-G.announce>=MS(500)){
        p[0]=2;p[1]=32;p[3]=28;copy(p+4,gip_announce_payload,28);
        if(tx(p,32)){G.seq=p[2];G.announce=now;}
    }else if(G.phase==ACTIVE){
        unsigned guide=(b>>17)&1;
        u8 status=battery_status();
        if(guide!=G.guide) {
            p[0]=7;p[1]=48;p[3]=2;p[4]=guide;p[5]=91;
            if(tx(p,6)){G.seq=p[2];G.guide=guide;}
        }else if(status && (now-G.status_at >= MS(30000) ||
                 (status!=G.reported && now-G.status_at>=MS(1000)))){
            p[0]=3;p[1]=32;p[3]=4;p[4]=status;
            if(tx(p,8)){G.seq=p[2];G.reported=status;G.status_at=now;}
        }else if(now-G.last>=MS(2)){
            input(p,b);
            if(tx(p,38)){
                G.seq=p[2];
                /* Keep the 2 ms phase despite loop jitter. Skip missed slots
                 * after a stall and never queue a backlog of old inputs. */
                G.last=now-G.last>=MS(4)?now:G.last+MS(2);
            }
        }
    }
}
void poll(void){
    u32 now=ticks,b=buttons;
    if(!selected()){stock_poll();return;}
    if(ready!=2 || paused){
        if(G.duration)stop();
        if(ready!=2)G.phase=OFF;
        return;
    }
    rumble(now);
    if(G.phase!=OFF)service(now,b);
}
