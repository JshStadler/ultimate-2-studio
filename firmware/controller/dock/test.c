#define HOST
#undef NDEBUG
#include <assert.h>
#include <stdio.h>
unsigned MARK, LEVEL, DOCK_PWM, HOME_PWM, ENABLED, BRIGHT, RF_LINK, MODE, EXTERNAL, BUTTONS, MOTOR, WINDOW;
void apply_light(void){HOME_PWM=123;}
#include "lights.c"
int main(void){
 MARK=0x52;
 for(LEVEL=0;LEVEL<256;LEVEL++)for(unsigned phase=0;phase<=100;phase++){
   dock(phase);
   unsigned cap=LEVEL==76?0:LEVEL>=128 && LEVEL<=228?LEVEL-128:100;
   assert(DOCK_PWM==PERIOD+phase*cap);
 }
 ENABLED=RF_LINK=1; BRIGHT=2;BUTTONS=9;display_feedback();assert(HOME_PWM==123);
 BUTTONS=0;MOTOR=0x6145;display_feedback();assert(HOME_PWM==PERIOD+3000);
 BRIGHT=100;display_feedback();assert(HOME_PWM==PERIOD);
 BRIGHT=0;display_feedback();assert(HOME_PWM==123);
 BRIGHT=2;MODE=1;display_feedback();assert(!WINDOW && HOME_PWM==123);
 MODE=0;display_feedback();assert(HOME_PWM==123);
 puts("PASS dock ramp, Home flash, overrides");
}
