/* SPDX-License-Identifier: GPL-3.0-or-later
 * Ultimate 2 Wireless 1.10. Axis pairs have X in the low halfword.
 * All offsets refer to the existing reports. No descriptor changes. */
.section .elite,"ax"
/* Called inside the Elite encoder after its push {r4,lr}. r0 is the
 * word-aligned scratch report on the stack, r1 the native button source.
 * Preserve both and keep Y positive down. */
    tloadr r2,.Lsticks
    tloadr r4,.Lflip_x
    tloadr r3,[r2,#0]
    txor r3,r3,r4
    tstorer r3,[r0,#0]
    tloadr r3,[r2,#4]
    txor r3,r3,r4
    tstorer r3,[r0,#4]
    tjex lr
.align 2
.Lsticks: .word 0x846d48
.Lflip_x: .word 0xffff

.section .full,"ax"
/* Pro full 0x30 and reply 0x21. Invert both axes, pack the upper
 * twelve bits of each as [X7:0, Y3:0 | X11:8, Y11:4]. */
    tmovn r1,r1
    tshftr r2,r1,#4
    tstorerb r2,[r0,#0]
    tshftl r2,r1,#16
    tshftr r2,r2,#28
    tshftr r3,r1,#20
    tshftl r3,r3,#4
    tor r2,r2,r3
    tstorerb r2,[r0,#1]
    tshftr r1,r1,#24
    tstorerb r1,[r0,#2]
    tjex lr

.section .simple,"ax"
/* Pro simple 0x3f. r3 = unaligned byte buffer base, r6/r5 = original
 * samples. Only X is inverted. Existing change detection follows. */
    tmovn r1,r6
    tstorerb r1,[r3,#3]
    tshftr r1,r1,#8
    tstorerb r1,[r3,#4]
    tshftr r6,r6,#16
    tstorerb r6,[r3,#5]
    tshftr r6,r6,#8
    tstorerb r6,[r3,#6]
    tmovn r2,r5
    tstorerb r2,[r3,#7]
    tshftr r2,r2,#8
    tstorerb r2,[r3,#8]
    tshftr r5,r5,#16
    tstorerb r5,[r3,#9]
    tshftr r5,r5,#8
    tstorerb r5,[r3,#10]
    tj .Ldone
    .short 0
.Ldone:
