/* SPDX-License-Identifier: GPL-3.0-or-later
 * U2W v1.10 startup at a810. Matrix columns X B Y A.
 * Flags bits 2:1 keep 0=XInput, 1=DInput, 2=Switch, 3=Elite. */
.text
.global startup
startup:
    tpush {r4,lr}
    tjl combo_init
    tjl rf_init
    tmovs r4,#255
    tloadr r3,.Lvbus
    tloadrb r3,[r3,#0]
    tshftl r3,r3,#30
    tjmi 1f
    tloadr r0,.Lcols
    tmovs r1,#4
    tmovs r2,#2
    tjl scan
    tadd r4,r0,#0
1:  tjl load_cfg
    tcmp r4,#3
    tjls 2f
    tshftl r4,r0,#29
    tshftr r4,r4,#30
    tj 3f
2:  tmovs r1,#6
    tadd r2,r0,#0
    tbclr r0,r1
    tshftl r1,r4,#1
    tor r0,r1
    tcmp r0,r2
    tjeq 3f
    tjl save_cfg
3:  tloadr r3,.Lflag
    tstorerb r4,[r3,#0]
    tcmp r4,#3
    tjne 4f
    tmovs r4,#1
4:  tloadr r3,.Lmode
    tstorerb r4,[r3,#0]
    tpop {r4,pc}
.align 2
.Lvbus: .word 0x800598
.Lcols: .word .Lmatrix
.Lmode: .word 0x84615d
/* Last padding byte of the 24-byte RF combo state. */
.Lflag: .word 0x847f4f
.Lmatrix: .byte 1,4,2,3

/* RAM dc4: destination r4 = TX payload. Keep original copy, then
 * tag DInput stick and IMU packets only on the Elite link.
 * Receiver restores type before the stock sum and ACK handling. */
.section .tag,"ax"
.global tagged_copy
tagged_copy:
    tpush {lr}
    tjl copy
    tloadr r3,.Ltag
    tloadrb r3,[r3,#0]
    tcmp r3,#3
    tjne 5f
    tloadrb r3,[r4,#0]
    tcmp r3,#0x73
    tjeq 6f
    tcmp r3,#0x77
    tjne 5f
6:  tsub r3,#32
    tstorerb r3,[r4,#0]
5:  tpop {pc}
.align 2
.Ltag: .word 0x847f4f
