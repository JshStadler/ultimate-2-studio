// SPDX-License-Identifier: GPL-3.0-only
#define HOST
#include "elite.c"
#include <assert.h>
#include <stdio.h>
#include <string.h>
#ifdef NDEBUG
#error "tests require assertions"
#endif
static u8 last[64], response[256];
static unsigned used, size, tx_count, stock, detaches, busy, ml, mr;
void stock_poll(void){stock++;}
void stock_control(unsigned data){stock+=1+data;}
void stock_chunk(void){
    unsigned n=remaining>8?8:remaining;
    assert(used+n<=sizeof response);
    memcpy(response+used,reply,n);
    used+=n;remaining-=n;reply+=n;
}
void reconnect(void){ready=aux=configured=0;detaches++;}
void motors(unsigned a,unsigned b){ml=a;mr=b;}
int send4(const u8 *p,unsigned n,unsigned first){
    assert(n<64);
    if(busy)return 0;
    last[0]=first;memcpy(last+1,p,n);size=n+1;tx_count++;return 1;
}
static void request(u8 type,u8 cmd,u16 v,u16 i,u16 n){
    req=(Request){type,cmd,v,i,n};used=bad=remaining=0;
    control(0);
    while(remaining)control(1);
    assert(used<=n);
}
static void advance(unsigned ms){ticks+=MS(ms);poll();}
static void packet(u8 type,u8 flags,u8 seq,u8 n,u8 val){
    u8 p[64]={type,flags,seq,n,val};
    assert(output(p,n+4));
}
static void enumerate(void){
    for(unsigned i=0;i<256;i++){
        request(128,6,0x100,0,i);
        assert(!bad && used==(i<18?i:18) && !memcmp(response,device,used));
    }
    assert(device[7]==8 && device[8]==0x5e && device[11]==11);
    request(128,6,0x200,0,9);assert(used==9 && response[2]==36);
    request(128,6,0x200,0,255);
    assert(used==36 && response[24]==0x84 && response[31]==5 && response[28]==2);
    request(128,6,0x3ee,0,255);assert(used==18 && response[16]==0x90);
    request(192,144,0,4,64);assert(used==40 && !memcmp(response+18,"XGIP10",6));
    request(192,144,0,5,64);assert(bad && !used);
    request(0,9,1,0,0);assert(!bad && ready==2);
    unsigned sent=tx_count;
    advance(29);assert(sent==tx_count);
    advance(1);assert(tx_count==sent+1 && last[0]==2 && size==32);
    packet(4,48,31,0,0);
    busy=1;advance(2);assert(G.head!=G.tail && !G.pos);
    busy=0;advance(2);assert(last[0]==1 && last[2]==31 && last[5]==4 && size==13);
    u8 seq=G.desc_seq;
    unsigned off=0;
    for(unsigned i=0;i<5;i++){
        busy=1;poll();assert(G.pos==off);
        busy=0;poll();assert(last[0]==4 && last[2]==seq);
        unsigned hdr=last[4]>=128?6:5;
        unsigned val=hdr==6?(last[4]&127)+(last[5]<<7):last[4];
        assert(val==(off?off:198) && size==hdr+last[3]);
        assert(last[1]==(off==0?224:off==198?176:160));
        assert(!memcmp(last+hdr,gip_metadata+off,last[3]));
        off+=last[3];
    }
    assert(off==198 && !G.sending);
    packet(5,32,2,1,0);poll();
    assert(G.phase==ACTIVE && last[0]==32 && size==38);
}
int main(void){
    memset(&ram,255,sizeof ram);ticks=0xff800000u;buttons=0;
    u8 frame[40]={0};
    for(unsigned len=0;len<=32;len++)for(unsigned type=0;type<256;type++){
        linked=0;rf_len=len;frame[5]=type;
        int marked=(type==0x53 && (len==19||len==31)) || (type==0x57 && len==18);
        ram.signature=0;
        startup_mode(frame);
        assert(selected()==marked && frame[5]==(marked?type+32:type));
    }
    rf_len=19;frame[5]=0x73;startup_mode(frame);linked=1;
    assert(!selected());buttons=0xc01;poll();advance(2000);
    assert(stock && !selected() && !detaches);
    stock=0;linked=0;frame[5]=0x53;startup_mode(frame);linked=1;
    enumerate();
    assert(selected() && !detaches && !stock);
    frame[5]=0x73;startup_mode(frame);assert(selected());
    buttons=0xc01;poll();advance(2000);assert(selected() && !detaches);
    buttons=0;poll();
    enumerate();
    unsigned sent=tx_count;
    for(unsigned i=0;i<1000;i++){advance(2);assert(last[2]);}
    assert(tx_count==sent+1000);
    sent=tx_count;
    for(unsigned i=0;i<1000;i++){
        ticks+=MS(2)-1;poll();assert(tx_count==sent+i);
        ticks+=1;poll();assert(tx_count==sent+i+1);
    }
    busy=1;advance(20);assert(tx_count==sent+1000);
    busy=0;poll();poll();assert(tx_count==sent+1001);
    advance(2);assert(tx_count==sent+1002);
    sent=tx_count;
    for(unsigned i=0;i<2000;i++){ticks+=i%2?15300:16700;poll();}
    assert(tx_count==sent+1000);
    static const u32 extras[]={1u<<30,1u<<25,1u<<21,1u<<26};
    for(unsigned i=0;i<16;i++){
        buttons=0;
        for(unsigned k=0;k<4;k++)if(i>>k&1)buttons|=extras[k];
        advance(2);assert(last[18]==i && !last[4] && !last[5]);
    }
    static const u8 src[]={0,3,13,12,4,5,9,8,7,6,10,11,1,2};
    for(unsigned j=0;j<14;j++){
        buttons=1u<<src[j];advance(2);
        assert((last[4]+(last[5]<<8))==(1<<(j+2)));
    }
    buttons=1u<<17;poll();assert(last[0]==7 && last[4]==1);
    buttons=0;poll();assert(last[0]==7 && !last[4]);
    for(unsigned i=0;i<65536;i++){
        for(unsigned k=0;k<4;k++)sticks[k]=i;
        triggers=i;advance(2);
        for(unsigned k=0;k<4;k++)assert(last[10+2*k]+256u*last[11+2*k]==(u16)(32767u-i));
        for(unsigned k=0;k<2;k++){
            unsigned v=(i>>(8*k))&255;
            assert(last[6+2*k]+256u*last[7+2*k]==4*v+v/64);
        }
    }
    for(unsigned i=0;i<=100;i++)assert(scale(i)==(i*255+50)/100);
    u8 rum[]={9,0,1,9,0,15,0,0,100,50,10,2,0};
    output(rum,sizeof rum);advance(19);assert(!ml && !mr);
    advance(1);assert(ml==255 && mr==128);
    advance(100);assert(!ml && !mr);
    rum[11]=0;output(rum,sizeof rum);assert(ml==255);
    packet(5,32,7,1,1);sent=tx_count;advance(500);
    assert(!ml && !mr && G.phase==SLEEP && sent==tx_count);
    packet(5,32,8,1,0);advance(3);assert(tx_count==sent+1);
    for(unsigned n=0;n<13;n++){output(rum,n);assert(!ml && !mr);}
    for(unsigned k=0;k<10;k++)packet(1,48,k,0,0);
    for(unsigned k=0;k<7;k++){poll();assert(last[0]==1 && last[2]==k);}
    ready=0;poll();assert(G.phase==OFF);
    enumerate();
    linked=0;frame[5]=0x73;startup_mode(frame);linked=1;poll();assert(!selected() && !detaches);
    assert(!output(rum,sizeof rum));
    // Simulate a receiver power cycle after leaving it in stock DInput.
    memset(&ram,255,sizeof ram);ready=0;buttons=0;
    linked=0;rf_len=18;frame[5]=0x57;startup_mode(frame);linked=1;poll();assert(selected());enumerate();
    for(unsigned i=0;i<256;i++){
        charge=i;
        unsigned pct=i&127;
        assert(battery_status()==(!pct||pct>100?0:pct<=5?0x88:pct<=20?0x89:pct<=60?0x8a:0x8b));
    }
    charge=86;
    advance(999);assert(last[0]==32);
    busy=1;advance(1);assert(!G.reported);
    busy=0;poll();assert(last[0]==3 && last[1]==32 && last[3]==4 && size==8 && last[4]==0x8b);
    advance(2);assert(last[0]==32);
    advance(29998);assert(last[0]==3 && last[4]==0x8b);
    charge=18;advance(1000);assert(last[0]==3 && last[4]==0x89);
    charge=0;advance(30000);assert(last[0]==32);
    puts("PASS: level thresholds, retry, update cadence, invalid data and periodic battery status");
    puts("PASS: USB, GIP handshake, retries, 500 Hz pacing and power cycles, all controls, rumble, sleep/wake, reset and fallback");
    return 0;
}
