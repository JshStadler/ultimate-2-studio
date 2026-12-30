#define main original_tests
#include "test_sw1_proto.c"
#undef main
static unsigned pct=80,held;
static unsigned scan(const unsigned char *cols,unsigned n,unsigned row){
    assert(row==2 && n==4);
    for(unsigned i=0;i<n;i++)if(cols[i]==held)return i;
    return 255;
}
static unsigned char pc[1592];
static void mirror(unsigned char *r,unsigned n){
    memcpy(r,pc,n); r[16]=1;r[17]=r[19]=0;r[18]=3;
    memset(r+500,0,5);memset(r+508,0,640);
}
#include "bt.c"
int main(void){
    assert(!original_tests());
    const u8 cols[]={2,4,1,3},expected[]={255,2,0,2,1};
    for(held=0;held<5;held++)assert(face_bt(cols,4,2)==expected[held]);
    memset(mock_bond_flash,255,sizeof mock_bond_flash);
    u8 r[1592],before[1592];
    memset(pc,0,sizeof pc);
    for(int i=0;i<3;i++)memcpy(pc+4*i,"\x11\x09\x20\x20",4);
    memset(pc+508,0x55,640);
    memcpy(before,pc,sizeof pc);
    restore_bt(r,sizeof r); assert(r[18]==3);
    for(unsigned p=0;p<4;p++)for(unsigned dir=0;dir<4;dir++)for(unsigned mode=0;mode<3;mode++){
        s2_bt_boot_t b,c;
        s2_cfg_load_bt(&b);
        s2_resolve_bt_boot(&b,dir,mode);
        b.wired=dir%3;
        assert(s2_cfg_save_bt(&b,1));
        r[18]=p;
        remember_bt(r,sizeof r,0);
        s2_cfg_load_bt(&c);
        assert((c.last_mode_slots&63)==(b.last_mode_slots&63));
        c.last_mode_slots=b.last_mode_slots;assert(!memcmp(&b,&c,sizeof b));
        int writes=mock_flash_writes;
        restore_bt(r,sizeof r);assert(r[18]==p && !r[508] && !r[1147]);
        remember_bt(r,sizeof r,0);
        assert(writes==mock_flash_writes);
        if(p<3){pc[4*p]=0;restore_bt(r,sizeof r);assert(r[18]==3);pc[4*p]=17;}
        r[18]=(p+1)%4;pct=5;remember_bt(r,sizeof r,0);pct=80;
        r[16]=3;remember_bt(r,sizeof r,0);r[16]=1;
        assert(writes==mock_flash_writes);
        assert(!memcmp(before,pc,sizeof pc));
    }
    puts("PASS BT selection, pairing data, disabled profiles, no-op, PC and low-battery guards");
}
