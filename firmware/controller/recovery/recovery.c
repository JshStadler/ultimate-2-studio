// SPDX-License-Identifier: GPL-3.0-or-later
// U2W v1.10. At d4ea r1 still points to the disconnect reason.
#ifndef HOST
#define IDLE (*(volatile unsigned short *)0x845fe4)
extern unsigned disconnect_hook(void);
#endif
unsigned lost(unsigned unused, const unsigned char *reason) {
    (void)unused;
    if (reason && *reason == 8) IDLE = 0;
    return disconnect_hook();
}
