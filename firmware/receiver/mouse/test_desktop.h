// SPDX-License-Identifier: GPL-3.0-only
static unsigned RAW,ANALOG,RADIO;
#define copy memcpy
#include "../../controller/desktop/physical.c"
#undef copy
static void press(unsigned raw,int ms){
    // Deliberately report an unrelated game mapping and both triggers.
    keys=pack_buttons(0x3ffff,raw,0);triggers=0xffff;tick(ms);
}
static void check_rf(void){
    u8 input[31]={0xb0,23,44},out[31];
    RAW=PR_MASK;ANALOG=0;
    for(RADIO=0;RADIO<4;RADIO++){
        for(unsigned type=0;type<256;type++){
            input[0]=type;
            for(unsigned n=19;n<=31;n+=12){
                physical(out,input,n);
                if(type!=0xb0 || n!=19 || RADIO)assert(!memcmp(input,out,n));
                else{
                    unsigned sum=0;
                    for(int i=0;i<17;i++)sum+=out[i];
                    assert(sum==(out[17]+256u*out[18]));
                    assert(!memcmp(input,out,4) && !memcmp(input+7,out+7,10));
                    unsigned w;memcpy(&w,out+3,4);assert(desktop_buttons(w)==PR_MASK);
                }
            }
        }
    }
    for(unsigned i=0;i<65536;i++){
        for(unsigned j=0;j<4;j++){
            unsigned raw=(i&0x3fff)|(j<<25)|((i&0xc000)<<5);
            unsigned game=(i*31337u)^(j<<17);
            unsigned wire=pack_buttons(game,raw,0);
            assert((game&GAME_MASK)==(wire&GAME_MASK));
            unsigned b=desktop_buttons(wire);
            assert((b&0x600cfc9)==((raw&0x6000fc9)|(i&0xc000)));
            assert((b&6)==((raw&6)?2:0));
            assert((b&0x3030)==((i&0x1000)?4096:(i&0x2000)?8192:(i&16)?16:(i&32)?32:0));
            assert(desktop_buttons(pack_buttons(game,0,i))==
                (((i&255)>=64?0x4000:0)|((i>>8)>=64?0x8000:0)));
        }
    }
}
static void test_desktop(void){
    assert(m.active && !logged);
    check_rf();center();press(0,30);
    const unsigned buttons[]={8192,4096,32,128,64,512,256,16,1,8};
    const unsigned code[]={40,41,68,80,79,233,234,205,181,182};
    for(int i=0;i<10;i++){
        logged=0;press(buttons[i],600);
        if(i>=8)assert(!logged);
        if(i>=3 && i<=6)assert(logged==1);
        press(0,50);
        assert(logged==2 && logbuf[0][0]==(i<5?1:2));
        assert(logbuf[0][i<5?3:1]==code[i] && !desktop_held());
        assert(logbuf[1][0]==logbuf[0][0] && !logbuf[1][1] && !logbuf[1][3]);
    }
    for(int i=0;i<2;i++){
        unsigned mod=i?6:4;
        logged=0;press(i?PL_MASK:PR_MASK,800);press(0,100);
        assert(logged==4 && !desktop_held());
        for(int j=0;j<4;j++){
            assert(logbuf[j][0]==1 && logbuf[j][1]==(j<3?mod:0));
            assert(logbuf[j][3]==(j==1?43:0));
        }
    }
    logged=0;
    press(2,20);assert(packet[1]==4);press(4,20);assert(packet[1]==4);
    press(0,20);assert(!packet[1]);
    press(1,80);press(9,200);press(8,80);press(0,60);
    assert(!logged && m.active);
    press(8,40);press(9,1100);press(1,80);press(0,50);
    assert(!logged && !m.active);
    press(8192,80);press(0,80);assert(!logged && !m.active);
    press(9,1100);press(0,60);assert(m.active && !logged);
    for(int t=0;t<10 && !m.desk.mods;t++)press(PR_MASK,1);
    assert(m.desk.mods==4);
    busy=1;linked=0;tick(40);assert(!m.active);
    busy=0;tick(40);assert(!desktop_held() && !logbuf[logged-1][1]);
    linked=1;triggers=0;keys=0;
    puts("PASS: physical RF and mapped controls, media, arrows, both clicks, chords, Alt release on loss");
}
