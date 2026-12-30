// SPDX-License-Identifier: GPL-3.0-only
#define HOST
#include "mouse.c"
#undef NDEBUG
#include <assert.h>
#include <stdio.h>
#include <string.h>
#ifdef FEEDBACK
static unsigned rises,stops;
static u32 t0;
void motors(unsigned a,unsigned b){
    motor_tick=now;
    if(a||b){
#ifdef FAST_MOUSE
        assert(a==(m.active?68:69) && b==97);
#else
        assert(a==69 && b==97);
#endif
        rises++;t0=now;}
    else{stops++;}
}
#endif
static unsigned polls,reports;
static u8 packet[8],pad[19]={20,123},last_pad[19];
#ifdef DESKTOP
static u8 logbuf[256][4];
static unsigned logged;
#endif
static void submit(const u8 *p){
#ifdef DESKTOP
    if(p[0]==1 || p[0]==2){
        assert(!busy && !paused && mode==0 && ready==2 && logged<256 && !p[2]);
        if(p[0]==1)for(int i=4;i<9;i++)assert(!p[i]);
        memcpy(logbuf[logged++],p,p[0]==1?4:3);return;
    }
#endif
    assert(!busy && !paused && mode==0 && ready==2 && p[0]==3 && p[1]<32);
    memcpy(packet,p,8);
    reports++;
}
int send4(const u8 *p,unsigned n,unsigned id){
    assert(n==19 && !id);memcpy(last_pad,p,n);return 1;
}
void stock_poll(void){polls++;assert(pad_tx(pad,19,0)==1);}
static void tick(int ms){
    while(ms--){now+=MS(1);mouse_poll();}
}
static void center(void){for(int i=0;i<4;i++)sticks[i]=32767;}
static void toggle(void){
    keys=9; tick(1100); keys=0; tick(10);
}
static int delta(int i){return (int16_t)(packet[i]|packet[i+1]<<8);}
#ifdef SMOOTH
#include "test_wheel.h"
#endif
#ifdef DESKTOP
#include "test_desktop.h"
#endif
int main(void){
#ifdef SMOOTH
    test_wheel();
#endif
    now=0u-MS(600);ready=2;linked=1;center();
    keys=1; tick(5);assert(!memcmp(pad,last_pad,19));
    keys=8; tick(5);assert(!memcmp(pad,last_pad,19));
    keys=9; tick(995);assert(!m.active && !last_pad[1]);
    keys=0; tick(10);assert(!m.active && last_pad[1]==123);
    now=0u-MS(500);
    keys=9; tick(2500);assert(m.active && !reports);
    keys=1; tick(100);assert(m.phase==RELEASE);
    triggers=65535;keys=0;tick(100);assert(!reports);
    triggers=0; tick(100);assert(!reports && m.phase==UP);
    for(int i=0;i<4;i++)sticks[i]+=3000;
    tick(300);assert(!reports);
    center();sticks[2]=0;sticks[3]=65535;tick(80);
#ifdef FAST_MOUSE
    assert(reports==40 && delta(2)>=6 && delta(4)>=6);
#else
    assert(reports==10 && delta(2)>20 && delta(4)>20);
#endif
    sticks[2]=65535;sticks[3]=0;tick(80);
#ifdef FAST_MOUSE
    assert(delta(2)<=-6 && delta(4)<=-6);
#else
    assert(delta(2)<-20 && delta(4)<-20);
#endif
    center();sticks[0]=0;sticks[1]=65535;tick(200);
    assert(packet[6]==255 && packet[7]==1);
    center();sticks[0]=65535;sticks[1]=0;tick(200);
    assert(packet[6]==1 && packet[7]==255);
    center();triggers=0xff00;tick(8);assert(packet[1]==1);
    triggers=255;tick(8);assert(packet[1]==2);
    triggers=0;keys=0xc000;tick(8);assert(packet[1]==3);
    busy=1;keys=9;tick(1100);assert(!m.active && m.sent==3);
    busy=0;tick(10);assert(!packet[1] && !m.sent);
    keys=0;tick(10);assert(!memcmp(last_pad,pad,19));
    for(int i=0;i<4;i++){
        toggle();assert(m.active);
        keys=0x8000;tick(8);assert(m.sent==1);
        if(i==0)linked=0;
        if(i==1)age=121;
        if(i==2)paused=1;
        if(i==3)now+=MS(200);
        keys=0;tick(12);assert(!m.active);
        paused=0;linked=1;age=0;tick(12);assert(!m.sent && !packet[1]);
    }
    unsigned prior=reports;
    for(mode=1;mode<5;mode++){toggle();assert(!m.active);}
    mode=0;ready=0;toggle();assert(!m.active);
    assert(reports==prior);
    ready=2;toggle();assert(m.active);
    for(int i=0;i<65536;i++){
        sticks[2]=i;int dx=step(2);
        assert(dx>=-25 && dx<=25);
        assert((i<32768 && dx>=0)||(i>=32768 && dx<=0));
    }
#ifdef FEEDBACK
    center();tick(500);assert(m.active);
    for(int a=1;a<=28268;a++){
        sticks[2]=a==28268?65535:32767-a-4500;
        m.residual[2]=0;
#ifdef FAST_MOUSE
        int speed=step(2)*32768;
#else
        int speed=step(2)*8192;
#endif
        speed+=m.residual[2];
        if(speed<0)speed=-speed;
        int original=((a*a)>>12)+(a>>2);
        assert(speed<=original);
        if(a<1000)assert(speed<=original*60/100);
        if(a>=28267)assert(speed==original);
    }
    center();
    for(unsigned mask=0;mask<32;mask++){
        keys=((mask&1)<<15)|((mask&2)<<13)|(mask&4)|((mask&24)<<7);
        tick(10);assert(packet[1]==mask);
    }
    keys=0;tick(10);assert(!packet[1]);
    rises=stops=0;
    now=0u-MS(1200);m.seen=now;
    toggle();tick(450);
    assert(!m.active && rises==2 && stops==2 && !m.cue);
    toggle();tick(450);
    assert(m.active && rises==3 && stops==3 && !m.cue);
    keys=9;tick(1005);assert(m.cue==3);
    motor_tick=++now; // game supersedes the pulse
    keys=0;tick(500);assert(!m.cue && rises==4 && stops==3);
    keys=9;tick(1010);linked=0;tick(5);assert(!m.active && !m.cue && stops==4);
    linked=1; keys=0;tick(50);
    keys=9;tick(1150);keys=4;tick(15);assert(m.phase==RELEASE && !packet[1]);
    keys=0;tick(20);assert(m.phase==UP);
    puts("PASS: all 32 button masks, one/two cues, host override, held buttons and disconnect");
#endif
#ifdef DESKTOP
    test_desktop();
#endif
    printf("PASS: %u polls, %u reports, timer wrap, toggles, release, axes, modes, all stick codes\n",polls,reports);
}
