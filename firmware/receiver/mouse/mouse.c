// SPDX-License-Identifier: GPL-3.0-only
// U2W receiver v1.06. XInput already advertises an 8-byte relative mouse
// on EP2. Keep endpoint 4 running and mask its report while pointing.
#include <stdint.h>
typedef uint8_t u8;
typedef uint16_t u16;
typedef uint32_t u32;
#define MS(x) ((x)*16000u)
#ifdef DESKTOP
#define TAG 0x4d533202u
typedef struct {
    u32 previous;
    u8 single, press, track, media, key, mods, sequence;
} Desktop;
#else
#define TAG 0x4d533201u
#endif
#define CHORD 9u  // Menu and View in the original RF button word
enum { UP, TIMING, RELEASE };
typedef struct {
    u32 tag, started, last, seen;
    int residual[4];
    u8 phase, active, sent, suppress;
#ifdef FEEDBACK
    u32 cue_at, issued;
    u8 cue;
#endif
#ifdef DESKTOP
    Desktop desk;
#endif
} Mouse;
extern void stock_poll(void);
extern int send4(const u8 *,unsigned,unsigned);
#ifdef HOST
static Mouse m;
static u32 now, keys, age;
static u16 sticks[4], triggers;
static u8 mode, linked, ready, paused, busy;
static void submit(const u8 *p);
#else
#define REG8(a) (*(volatile u8 *)(a))
#define REG32(a) (*(volatile u32 *)(a))
// Stock BSS ends at 843bec. The Elite state starts at 843c00.
#define m (*(Mouse *)0x843c80)
#define now REG32(0x800740)
#define keys REG32(0x843644)
#define sticks ((volatile u16 *)0x84363c)
#define triggers (*(volatile u16 *)0x843648)
#define age REG32(0x8432a0)
#define mode REG8(0x84307c)
#define linked REG8(0x8432b0)
#define ready REG8(0x8433ed)
#define paused REG8(0x84322a)
#define busy REG8(0x800122)
static void submit(const u8 *p){
    REG8(0x800112)=0;
#ifdef DESKTOP
    unsigned len=p[0]==1?9:p[0]==2?3:8;
    for(unsigned i=0;i<len;i++) REG8(0x80011a)=p[i];
#else
    for(unsigned i=0;i<8;i++) REG8(0x80011a)=p[i];
#endif
    REG8(0x800122)=1;
}
#endif

#ifdef SMOOTH
#include "wheel.h"
#endif
// Entry at the stock XInput packet send only. The leading report ID
// is inserted by send4. Preserve the 20-byte length and all USB timing.
#ifdef DESKTOP
__attribute__((section(".tx")))
#endif
int pad_tx(const u8 *data,unsigned length,unsigned id){
    static const u8 neutral[19]={20};
    if(m.suppress && m.tag==TAG && length==19 && id==0)data=neutral;
    return send4(data,length,id);
}

// Subpixel accumulation. Wheel steps need more throw than pointer motion.
// No division helpers or floating point in the target.
#ifdef FEEDBACK
// Keep original call locations for the RAM XInput packet and tick.
// The old step() occupied these 120 bytes at the start of the sector.
#ifndef SMOOTH
__asm__(".section .entry_pad,\"ax\"\n.space 120\n.text");
#endif
__attribute__((noinline,section(".speed")))
#endif
static int step(unsigned axis){
    int v=32767-(int)sticks[axis];
    int a=(v<0?-v:v)-(axis<2?9000:4500);
    int *carry=&m.residual[axis];
    if(a<=0){ *carry=0; return 0; }
    int delta=axis<2 ? (a>>5) : ((a*a)>>12)+(a>>2);
#ifdef FEEDBACK
    // Ease in at 146/256 of the first trial and reach exactly 256/256
    // at maximum throw. Keep wheel rates and fractional motion.
    if(axis>=2)delta=delta*(146+(a>>8))>>8;
#endif
#ifdef SMOOTH
    // Only multiply after the host selects the respective resolution.
    if(axis<2 && (resolution & (axis ? 1 : 4)))delta*=120;
#endif
    if(v<0)delta=-delta;
    int total=delta+*carry;
#ifdef FAST_MOUSE
    int whole=(total<0?-total:total)>>15;
#else
    int whole=(total<0?-total:total)>>13;
#endif
    if(total<0)whole=-whole;
#ifdef FAST_MOUSE
    *carry=total-whole*32768;
#else
    *carry=total-whole*8192;
#endif
    return whole;
}
#ifdef FEEDBACK
// A normal motor command. No new RF fields. The controller observes
// this pair before profile scaling and low-battery motor suppression.
#ifdef HOST
static u32 motor_tick;
extern void motors(unsigned,unsigned);
#else
#define motor_tick REG32(0x843224)
extern void motors(unsigned,unsigned);
#endif
static inline __attribute__((always_inline)) void feedback(u32 t,int valid){
    if(!m.cue)return;
    if(m.issued!=motor_tick){m.cue=0;return;} // host took over
    u32 elapsed=t-m.cue_at;
    if(!valid || elapsed>=MS(390)){
        if(m.cue!=2)motors(0,0);
        m.cue=0;
    }else if(m.cue==2 && elapsed>=MS(260)){
        motors(69,97);
        m.issued=motor_tick;
        m.cue=1;
    }else if((m.cue==3 || (m.cue==1 && m.active)) && elapsed>=MS(130)){
        motors(0,0);
        m.issued=motor_tick;
        m.cue--;
    }
}
#endif
#ifdef DESKTOP
#include "physical.h"
// Keep the raw RF word accessible for the trigger selection below.
static inline u32 physical_keys(void){return desktop_buttons(keys);}
#define INPUT_KEYS physical_keys()
#include "desktop.h"
__attribute__((noinline))
#else
#define INPUT_KEYS keys
#endif
static void update(void){
    u32 t=now;
    if(m.tag!=TAG){
#ifdef DESKTOP
        reset_desktop();
#endif
        m.tag=TAG;
#ifdef FEEDBACK
        m.cue=0;
#endif
        m.sent=0;
        m.active=0;
        m.phase=UP;
        m.suppress=0;
        m.seen=t;
    }
    if(mode!=0 || ready!=2 || paused || !linked || age>120 || t-m.seen>MS(150)){
#ifdef FEEDBACK
        feedback(t,0);
#endif
        m.active=m.suppress=m.phase=0;
        if(mode!=0 || ready!=2){
            m.sent=0;
#ifdef DESKTOP
            reset_desktop();
#endif
        }
    }else{
        u32 b=INPUT_KEYS;
        unsigned chord=b&CHORD;
        if(m.phase==RELEASE){
#ifdef DESKTOP
            if(!chord && !(b&0x0600fff6) &&
               ((keys&PHYSICAL) || !(triggers&0xe0e0)))m.phase=UP;
#elif defined(FEEDBACK)
            if(!chord && !(b&0xcc04) && !(triggers&0xe0e0))m.phase=UP;
#else
            if(!chord && !(b&0xc000) && !(triggers&0xe0e0))m.phase=UP;
#endif
        }else if(chord!=CHORD){
            m.phase=UP;
        }else if(m.phase==UP){
            m.started=t;
            m.phase=TIMING;
        }else if(t-m.started>=MS(1000)){
            m.active^=1;
#ifdef FEEDBACK
#ifdef FAST_MOUSE
            // Distinguish entry from exit in the pad's existing feedback window.
            motors(m.active?68:69,97);
#else
            motors(69,97);
#endif
            m.cue_at=t;
            m.issued=motor_tick;
            m.cue=m.active?1:3;
#endif
            m.phase=RELEASE;
        }
        m.suppress=m.active || m.phase!=UP;
#ifdef FEEDBACK
        feedback(t,1);
#endif
    }
    m.seen=t;
    int pointing=m.active && m.phase==UP;
#ifdef DESKTOP
    sample_desktop(pointing);
#endif
    if(!pointing){
#ifdef DESKTOP
        if(!m.suppress && !m.sent && !desktop_held())return;
#else
        if(!m.suppress && !m.sent)return;
#endif
        for(unsigned i=0;i<4;i++)m.residual[i]=0;
#ifdef DESKTOP
        if(!m.sent && !desktop_held())return;
#else
        if(!m.sent)return;
#endif
    }
#ifdef FAST_MOUSE
    if(paused || busy || t-m.last<MS(2))return;
    m.last=t-m.last>=MS(4)?t:m.last+MS(2);
#else
    if(paused || busy || t-m.last<MS(8))return;
    m.last=t;
#endif
#ifdef DESKTOP
    if(desktop_send(pointing))return;
#endif
    u8 packet[8]={3};
    if(pointing){
#ifdef DESKTOP
        unsigned wire=keys, b=desktop_buttons(wire);
        unsigned tr=(wire&PHYSICAL)?0:triggers;
#else
        unsigned b=keys, tr=triggers;
#endif
        // RT primary, LT secondary. Short-throw switches set digital bits.
        if((tr>>8)>=64 || (b&0x8000))packet[1]|=1;
        if((tr&255)>=64 || (b&0x4000))packet[1]|=2;
#ifdef FEEDBACK
        // RS, LB and RB become HID buttons 3, 4 and 5.
        packet[1]|=(b&4)|((b>>7)&24);
#endif
#ifdef DESKTOP
        if(b&2)packet[1]|=4; // LS as well as RS
#endif
        int x=step(2), y=-step(3);
        packet[2]=x;packet[3]=(u16)x>>8;
        packet[4]=y;packet[5]=(u16)y>>8;
        packet[6]=step(1);packet[7]=step(0);
        if(!x && !y && !packet[6] && !packet[7] && packet[1]==m.sent)return;
    }
    submit(packet);
    m.sent=packet[1];
}
#ifdef DESKTOP
__attribute__((section(".poll")))
#endif
void mouse_poll(void){
    // Idle fast path: no timer reads, stick math or endpoint accesses.
    if(m.suppress || m.sent ||
#ifdef FEEDBACK
       m.cue ||
#ifdef DESKTOP
       desktop_held() ||
#endif
#endif
#ifdef DESKTOP
       desktop_chord())update();
#else
       (keys&CHORD)==CHORD)update();
#endif
    stock_poll();
}
