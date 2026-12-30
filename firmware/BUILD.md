# Ultimate 2 Wireless desktop patches

These GPL-3.0 patches include controller modifications under GPL-3.0-or-later, receiver code under GPL-3.0-only, and MIT components. Keep the included licenses and notices. The stock images, bootloaders, settings and SDK are excluded. No affiliation with 8BitDo.

Based on ClosetPie107/8bitdo-ultimate2-custom-firmware c3672c8, guillemdf/8bitdo-ultimate-2-home-led ef94151 and mihailovily/8bitdont 6590422. See vendor/homeled/CREDITS.md and vendor/u2w/LICENSE. Studio desktop changes add physical controls, mouse feedback, negotiated scrolling, the idle timeout, dock brightness, Bluetooth stick precision and the optional layout and 500 Hz trials.

Use the matching PC edition 1 controller 1.10 and 6013 receiver 1.06. Use your own application backups from Studio. For inputs/u2w-stock-v1.10.image.bin take the first 145408 bytes of the unmodified controller backup. For inputs/u2w-dongle-v1.06-stock.bin take the first 40448 bytes of the unmodified receiver backup. Check release.json for SHA-256.

Set TC32_OLD and TC32_NEW to the Telink TC32 compiler bin directories (1.3 and 1.5 respectively). Include runtime DLLs, TC32 1.5 and Zig on PATH. Set CC to zig cc. Run these offline commands with Python 3.14 and assertions enabled from a fresh source directory. The publish script checks the target hashes and exports reversible XOR deltas. The source is provided for building, and the older hardware scripts are for specific historical transitions only. Use Studio for installation.

~~~text
python -B release.py
python -B controller/precision/build.py
python -B controller/dock/build.py
python -B controller/desktop/build.py
python -B controller/desktop/layout_build.py
python -B receiver/mouse/build_mouse.py
python -B receiver/mouse/build_smooth.py
python -B receiver/mouse/build_desktop.py
python -B publish.py export
~~~

## Trial checks

The controller extension fills the remaining 2,048 bytes in the last application sector. The 500 Hz receiver sends a distinct first motor value on entry. A controller in the feedback window recognizes the signal and extends the ordinary 100 ms inactivity counter in five-minute increments. The host test covers activity, exit and link loss. A missing entry signal leaves the normal timeout. Another application can interrupt feedback by taking over rumble. Test timing on hardware before relying on it.

~~~text
zig cc -O2 -Wall -Werror controller/desktop/test_layout.c -o build/layout/test.exe
build/layout/test.exe
zig cc -O2 -Wall -Werror -DFEEDBACK -DSMOOTH -DDESKTOP -DFAST_MOUSE receiver/mouse/test.c -o build/mouse/fast.exe
build/mouse/fast.exe
python -B receiver/receiver.py --fast
python -B controller/desktop/test_install.py --layout
~~~

Set U2_INPUTS to the absolute path of your inputs directory to exercise the updater in Vitest without USB. The simulator uses real images and patches with a simulated bootloader identity. Compare export/manifest.json with public/firmware/manifest.json and src/application/firmware.json in Studio before release.
