// SPDX-License-Identifier: GPL-3.0-only
#include <stddef.h>
#define REPORT_LENGTH 214
#include "wheel.c"
static unsigned delegated,chunks;
void stock_control(unsigned data){delegated++;}
void stock_chunk(void){chunks++;}
static void test_wheel(void){
    assert(offsetof(Mouse,residual)==16 && sizeof(Mouse)<=64);
    for(int i=0;i<2;i++){
        setup=(Setup){0x0681,i?0x2200:0x2100,1,65535};
        wheel_control(0);
        assert((uintptr_t)reply==(i?0xff28:0xdf12));
        assert(remaining==(i?REPORT_LENGTH:9));
        remaining=3;wheel_control(1);assert(remaining==3);
        setup.length=7;wheel_control(0);assert(remaining==7);
    }
    assert(chunks==6 && !delegated);
    setup=(Setup){0x0921,0x0304,1,2};
    mode=2;wheel_control(0);mode=0;
    setup.index=2;wheel_control(0);setup.index=1;
    setup.value=0x0202;wheel_control(0);setup.value=0x0304;
    assert(delegated==3);
    for(unsigned flags=0;flags<256;flags++){
        u8 prev=resolution;
        bad=0;setup.command=0x0921;
        wheel_control(0);assert(!bad && resolution==prev);
        fifo[0]=4;fifo[1]=flags;wheel_control(1);
        if(flags&~5u){assert(bad && resolution==prev);continue;}
        assert(!bad && resolution==flags);
        setup.command=0x01a1;fifo[0]=0;fifo[1]=255;wheel_control(0);
        assert(ptr==2 && fifo[0]==4 && fifo[1]==flags);
        for(int axis=0;axis<2;axis++){
#ifdef FAST_MOUSE
            const int factor=4;
#else
            const int factor=1;
#endif
            int scale=flags&(axis?1:4)?120:1;
            for(int i=0;i<65536;i++){
                sticks[axis]=i;
                int old=m.residual[axis],s=step(axis);
                int v=32767-i;
                int a=(v<0?-v:v)-9000;
                int expected=a<=0?0:old+(v<0?-scale:scale)*(a>>5);
                assert(s==expected/(8192*factor) && m.residual[axis]==expected%(8192*factor));
                assert(s>=-11 && s<=11);
            }
            sticks[axis]=32767;assert(!step(axis) && !m.residual[axis]);
            sticks[axis]=0;
            int events=0,distance=0;
            for(int i=0;i<125*factor;i++){
                int value=step(axis);
                events+=value!=0;distance+=value;
            }
            assert(events==(scale==120?125*factor:11));
            assert(distance==(scale==120?1358:11));
            sticks[axis]=32767;assert(!step(axis) && !m.residual[axis]);
        }
    }
    bad=0;setup=(Setup){0x0921,0x0304,1,2};fifo[0]=3;fifo[1]=0;wheel_control(1);
    assert(bad && resolution==5);
    bad=0;setup.length=1;wheel_control(0);assert(bad && resolution==5);
    bad=0;setup=(Setup){0x0900,1,0,0};wheel_control(0);
    assert(!resolution && delegated==4);
    puts("PASS: EP0 descriptors, GET/SET, invalid requests, independent wheel and pan, all stick values, release and fallback");
}
