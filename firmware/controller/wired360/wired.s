/* SPDX-License-Identifier: GPL-3.0-or-later
 * U2W 1.10. VBUS has already checked attach state and r2 is row mask 2.
 * Keep the original priority when several face buttons are held. */
.text
.global scan_four, cfg_hook, dev_hook, cols, device, config
scan_four:
    tpush {r4,lr}
    tloadr r0,.Lcols
    tmovs r1,#4
    tjl scan
    tpop {r4,pc}

/* Old attach states 0..3 are unchanged. State 4 selects the XInput
 * transport without probing, until the original detach handler clears it.
 * For this identity expose only the existing XUSB interface. */
cfg_hook:
    tpush {r4,lr}
    tloadr r3,.Lstate
    tloadrb r3,[r3,#0]
    tcmp r3,#4
    tjne 1f
    tmovs r3,#49
    tstorerh r3,[r0,#0]
    tloadr r0,.Lcfg
    tpop {r4,pc}
1:  tjl stock_cfg
    tpop {r4,pc}
dev_hook:
    tpush {r4,lr}
    tjl stock_dev
    tloadr r3,.Lstate
    tloadrb r3,[r3,#0]
    tcmp r3,#4
    tjne 2f
    tloadr r0,.Ldev
2:  tpop {r4,pc}
.align 2
.Lstate: .word 0x847f58
.Lcols: .word cols
.Lcfg: .word config
.Ldev: .word device
cols: .byte 4,2,1,3
device:
    .incbin "device.bin"
.align 2
config:
    .incbin "config.bin"

/* Replace only the selector between initialization and the existing
 * recall path. r4 = S2_WM, r3 = chosen transport. */
.section .select,"ax"
    tcmp r0,#3
    tjhi .Lrecall
    tjeq .Lone_shot
    tadd r3,r0,#1
    tcmp r3,#3
    tjne .Lsave
    tmovs r3,#0
.Lsave:
    tadd r2,r3,#0
    tadd r2,#128
    tstorerb r2,[r4,#3]
    tj .Lapply
.Lone_shot:
    tmovs r2,#4
    tstorerb r2,[r4,#0]
    tj .Lzero
.Lrecall:
.set .Lzero, .Lrecall+26
.set .Lapply, .Lrecall+28
