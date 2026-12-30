#undef NDEBUG
#include <assert.h>
#include <stdio.h>
#define HOST
static unsigned short IDLE;
static unsigned calls;
static unsigned disconnect_hook(void){calls++;return 27;}
#include "recovery.c"
int main(void){
    for(unsigned i=0;i<256;i++){
        unsigned char reason=i;
        IDLE=8998;
        assert(lost(0,&reason)==27 && IDLE==(i==8?0:8998) && calls==i+1);
    }
    IDLE=65535;
    assert(lost(0,NULL)==27 && IDLE==65535 && calls==257);
    puts("PASS: 257 disconnect checks, only reason 8 resets inactivity.");
}
