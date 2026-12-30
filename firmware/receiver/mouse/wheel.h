// SPDX-License-Identifier: GPL-3.0-only
#pragma once
#include <stdint.h>
#ifdef HOST
static uint8_t resolution;
#else
#define resolution (*(volatile uint8_t *)0x843cc0)
#endif
