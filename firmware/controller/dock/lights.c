// SPDX-License-Identifier: GPL-3.0-or-later
// U2W Wireless, edition 1. All settings are read from the existing PC mirror.
#include <stdint.h>
#ifndef HOST
#define BYTE(a) (*(volatile uint8_t *)(a))
#define HALF(a) (*(volatile uint16_t *)(a))
#define WORD(a) (*(volatile uint32_t *)(a))
#define MARK BYTE(0x846bd5)
#define LEVEL BYTE(0x846bd6)
#define DOCK_PWM WORD(0x8007a4)
#define HOME_PWM WORD(0x8007a8)
#define ENABLED BYTE(0x847e5b)
#define BRIGHT BYTE(0x8468c6)
#define RF_LINK BYTE(0x84615f)
#define MODE BYTE(0x847f4f)
#define EXTERNAL ((BYTE(0x800598)&2) || (BYTE(0x800588)&128) || BYTE(0x846524))
#define BUTTONS WORD(0x846d44)
#define MOTOR HALF(0x84652a)
#define WINDOW BYTE(0x847ffd)
extern void apply_light(void);
#endif
#define PERIOD (10000u<<16)

// The stock routine has already calculated an ascending or descending
// phase in [0,100]. Keep the original period, counters and output mux.
void dock(unsigned ramp){
    unsigned level=LEVEL, cap=100;
    if(MARK==0x52){
        if(level>=128 && level<=228)cap=level-128;
        else if(level==76)cap=0; // legacy RL record on Bluetooth
    }
    DOCK_PWM=PERIOD | (ramp*cap);
}

// Called by display() only when the Home PWM is already enabled.
// Receiver indication uses the ordinary motor path before profile scaling.
// Arm for 20 display ticks (~600 ms) to cover both pulses after release.
void display_feedback(void){
    if(!EXTERNAL && RF_LINK==1 && MODE==0){
        if((BUTTONS&9)==9)WINDOW=20;
        else if(WINDOW)WINDOW--;
        if(WINDOW && MOTOR==0x6145 && ENABLED && BRIGHT && BRIGHT<=100){
            HOME_PWM=PERIOD | (BRIGHT>=20 ? 0u:3000u);
            return;
        }
    }else WINDOW=0;
    apply_light();
}
