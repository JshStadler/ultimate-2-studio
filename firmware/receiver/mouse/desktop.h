// SPDX-License-Identifier: GPL-3.0-only
// All three queues share the original 16-byte interrupt endpoint. Submit
// at most one report per slot. Never wait on the host or repeat a toggle.
static inline int desktop_chord(void){
    unsigned v=keys;
    if(v&PHYSICAL)v>>=18;
    return (v&CHORD)==CHORD;
}
#define D m.desk
static inline __attribute__((always_inline)) int desktop_held(void){return D.key || D.mods || D.media;}
static void reset_desktop(void){
    D.previous=0;
    D.single=D.press=D.track=D.media=D.key=D.mods=D.sequence=0;
}
static void sample_desktop(int active){
    if(!active){
        D.press=D.track=D.sequence=0;
        D.single=CHORD; // discard either half of a cancelled toggle
        D.previous=INPUT_KEYS;
        return;
    }
    unsigned b=INPUT_KEYS, chord=b&CHORD, edge=b&~D.previous;
    D.previous=b;
    if(!chord){
        if(D.single==1)D.track=0xb5;
        if(D.single==8)D.track=0xb6;
        D.single=0;
    }else D.single|=chord;
    if(chord)return;
    if(!D.sequence && (edge&(PR_MASK|PL_MASK))){
        if((b&(PR_MASK|PL_MASK))!=(PR_MASK|PL_MASK)){
            D.press=0;
            D.sequence=b&PL_MASK?0x64:0x44;
        }
    }else if(!D.sequence){
        if(edge&0x1000)D.press=0x29;
        else if(edge&0x2000)D.press=0x28;
        else if(edge&0x20)D.press=0x44;
        else if(edge&0x10)D.track=0xcd;
    }
}
static int desktop_send(int active){
    unsigned b=active?D.previous:0;
    unsigned key=0,mods=0,media=0;
    if(!D.sequence){
        // Consumer Control is a 16-bit usage. Volume follows the hold.
        if(!D.media && D.track){media=D.track;D.track=0;}
        else if(!D.track && (b&0x300)==0x200)media=0xe9;
        else if(!D.track && (b&0x300)==0x100)media=0xea;
    }
    if(media!=D.media){
        u8 message[3]={2,media,0};
        submit(message);D.media=media;return 1;
    }
    if(D.sequence){
        // Modifier down, Tab down, Tab up, modifier up. No Alt carryover.
        if(!D.key || D.mods){
            unsigned phase=D.sequence&15;
            if(phase>1)mods=D.sequence>>4;
            if(phase==3)key=0x2b;
            D.sequence=phase==1?0:D.sequence-1;
        }
    }else if(D.press){
        if(!D.key){key=D.press;D.press=0;}
    }else if((b&0xc0)==0x40)key=0x4f;
    else if((b&0xc0)==0x80)key=0x50;
    if(key!=D.key || mods!=D.mods){
        u8 message[9]={1,mods,0,key};
        submit(message);D.key=key;D.mods=mods;return 1;
    }
    return 0;
}
#undef D
