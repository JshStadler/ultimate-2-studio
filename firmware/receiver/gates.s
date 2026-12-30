/* SPDX-License-Identifier: GPL-3.0-only
 * RAM hook at 1cc2, other three calls run at their flash addresses.
 * Only the DInput radio mode may call into the Elite sector. */
.section .poll_call,"ax"
tjl tick_gate
.section .control_call,"ax"
tjl ctrl_gate
.section .data_call,"ax"
tjl ctrl_gate
.section .out_call,"ax"
tjl out_gate
.section .gate,"ax"
.align 2
.macro gate name,custom,original
.global \name
\name:
    tpush {lr}
    tloadr r3,.Lmode
    tloadrb r3,[r3,#0]
    tcmp r3,#1
    tjne 1f
    tjl \custom
    tpop {pc}
1:  tjl \original
    tpop {pc}
.endm
gate tick_gate,poll,stock_poll
gate ctrl_gate,control,stock_control
/* 0xb630 saved r4-r7,lr. r4 and r7 hold buffer and length. */
.global out_gate
out_gate:
    tpush {lr}
    tloadr r3,.Lmode
    tloadrb r3,[r3,#0]
    tcmp r3,#1
    tjne 1f
    tjl output
    tcmp r0,#0
    tjeq 1f
    tpop {r3}
    tpop {r4,r5,r6,r7,pc}
1:  tadd r0,r4,#0
    tadd r1,r7,#0
    tjl stock_output
    tpop {pc}
.align 2
.Lmode: .word 0x84307c
/* Restore the original payload type before the normal radio dispatch.
 * Replay the two replaced loads with their original registers. */
.global mode_gate
mode_gate:
    tpush {lr}
    tloadr r0,[r4,#0]
    tjl startup_mode
    tloadr r3,[r4,#0]
    tadd r1,r3,#5
    tpop {pc}
.section .mode_call,"ax"
tjl mode_gate
