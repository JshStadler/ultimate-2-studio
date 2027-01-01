# Ultimate 2 Studio

This repository contains the web editor and the [controller and receiver firmware source](firmware/BUILD.md). The web editor retains its MIT license. The firmware and its components have separate licenses documented in the build instructions.

## Firmware

In desktop Chrome or Edge, open **Firmware** on the [Studio start page](https://jshstadler.github.io/ultimate-2-studio/). **For the first install, start from the exact stock versions below.** If Studio recognizes an existing Desktop or Desktop Plus build, you can switch builds or restore stock directly.

| Update order | Required stock firmware | Connection |
| --- | --- | --- |
| 1. PC receiver (6013) | 1.06 | Turn off the controller. Leave the receiver in the dock connected to the PC by USB, or plug the receiver directly into the PC. |
| 2. Black Ultimate 2 Wireless for PC, edition 1 (6012) | 1.10 | Disconnect the receiver. Hold X while connecting the controller directly by USB. Follow the prompts to enter firmware mode. |

Studio reads the installed firmware from each device over USB. It downloads [binary patches](public/firmware/manifest.json) from this project's GitHub Pages site and applies them locally in the browser. It never downloads firmware from 8BitDo or uploads your backup. When switching builds, Studio reverses the previous patch in memory before applying the new one. Studio checks the bootloader, installed image and reconstructed target before writing. Unknown firmware and partially written images require separate recovery.

**Browser flashing is experimental.** Close other configurators and back up your settings separately. The firmware backup covers the application region only. Never flash a patch file directly. Keep USB connected until verification finishes. An interrupted flash can leave a device unusable.

Choose the same build for both devices.

* **Desktop** includes the tested 125 Hz mouse layout and high-resolution wheel support.
* **Desktop Plus** (previously Trial) adds 500 Hz mouse updates, editable bindings and a separate mouse timeout.

Both Desktop Plus images passed full readback on hardware using the command-line flashers. Continuous mouse movement measured 500 Hz over USB. The controller reported the default 120-minute timeout. The full two-hour wait and browser-based flashing still need hardware testing. The browser install and rollback simulations passed.

Start on 2.4 GHz with **X + Home**. Hold **View (minus) + Menu (plus)** for one second and release to toggle mouse mode. One pulse means mouse and two mean gamepad. Use the right stick to point and the left to scroll. Tap minus or plus separately for previous or next track. With Desktop Plus, open **Tuning > Mouse & keyboard** to map 18 buttons and choose 15 minutes to 4 hours before mouse inactivity powers the controller off. The initial value is 2 hours. Normal gamepad sleep and the idle ring timer remain separate. The receiver signals mode changes through the rumble channel, so a competing rumble command can interrupt the signal.

## Editor

To delete a custom profile, select **Profile 1**, **2** or **3**, open **Profile** and choose **Delete profile**. Confirm the slot. With Auto-apply off, review and save or discard the change. Deleting the active profile selects Default. The slot stays available for **Create from defaults**. Deletion clears the slot flag and name, leaving the other profiles, shared tuning and separate macro storage intact.

[Open the configurator](https://jshstadler.github.io/ultimate-2-studio/) · [Upstream web client](https://github.com/MiguelSanzBr/8bitdo-ultimate2-linux/tree/8d3944e/web)

Unofficial, experimental WebHID editor for the **8BitDo Ultimate 2 Wireless for PC**. The web client is adapted from Miguel Sanz Boragan’s MIT-licensed project. The upstream copyright and licence are in LICENSE. No affiliation with 8BitDo.

## Using the editor

Open the page in desktop Chrome or Edge. Close Ultimate Software and other configurator tabs. With controller firmware 1.10, choose either connection.

* **2.4 GHz** — use the v1.06 receiver and power on with Home + X. The editor queries the paired controller through the receiver.
* **USB** — connect the controller directly in XInput mode.

Both connections use the controller’s status report for battery percentage. Studio refreshes it every 30 seconds while visible and idle, and when the tab becomes visible again. Charging appears only when the controller sets its charging flag. A USB cable alone does not establish charging status.

Select **Connect controller** and choose the 8BitDo device. The live gamepad drawing on the landing page works without permission and does not indicate an open configuration session. Choose Default or Profile 1, 2 or 3 in the header. A green dot marks the active slot. Selecting a tab edits that slot. The physical profile button updates the selected tab within about a second while connected and the page is visible. Open Default → Buttons to edit the four extra buttons directly. Power firmware lets you do this with any profile active. Older firmware requires Default active on the pad. Studio reads PR, PL, L4 and R4 automatically over USB or receiver XInput. Use Refresh shortcuts after changing them on the controller. Their separate storage is excluded from profile backups. Apply one shortcut at a time and power off normally to persist.

The tuning extension adds 16 ordinary button remaps to Default in PC XInput and independent left and right inner deadzones from 0 to 127 with the outer limit fixed at 128. Home and Star stay fixed. The new fields are included in record backups. Other configuration software may reset extension fields. Bluetooth clears the macro region containing the ordinary Default remaps on load. Use a custom profile for shared remaps on Bluetooth. Purple diamonds mark all non-default button assignments, including saved mappings. Hover over a row for its original assignment. Manual mode shows pending changes in the review bar.

Back up the 1,592-byte settings record before editing. This file excludes the firmware and separate macro storage. Restoring a record requires a separate compatible tool. Valid edits auto-apply 400 ms after the last change or slider release. Disable Auto-apply to review and save manually. The editor reads again before writing, checks for unexpected changes, and verifies saved settings by reading them back. Keep power connected and the receiver in range.

Testing includes a read-only local transport connected to a real 1.06 receiver and 1.10 controller. Profile saves were exercised on simulated hardware only.

## Controller lights

With the compatible runtime firmware, connect in XInput mode and open **Tuning → Controller lights**. Set Home brightness (0–100% PWM duty), indicator timeout (1–7 seconds, always on, or off), and battery warning (1–99% or off). At 0% brightness the Home ring stays dark, including the low-battery warning. Reconnect by USB to raise brightness. Previous runtime firmware retains its 1–15% brightness and 0–50% warning limits. All three apply across profiles. These options use bytes 505–507 in the 1,592-byte profile record, only when the extension marker and values are recognized. Earlier builds require a one-time firmware update. Other software may reset these bytes. Bluetooth reads a fresh copy on reconnect.

## Battery saver and sleep

With power firmware, open **Tuning**. The battery warning level also controls the two independent saver switches, even if Home brightness is zero. The controller temporarily mutes rumble and turns off the RGB stick rings on battery at or below the threshold. Saved colors and rumble strengths are preserved. Above the threshold, on USB or on the dock, outputs return to normal. A zero threshold disables saving. The on-screen Home preview also works on USB.

The separate stick activity switch counts steady deflection beyond 12.5% of travel on any axis while connected over Bluetooth or 2.4 GHz. Stock sleep detection still runs. Avoid resting the controller face down with a stick pushed over. All three switches start on, apply across profiles and can be disabled independently. Reconnect Bluetooth after edits.

## Battery preview and stick rings

The diagram and Home brightness sample pulse when the reported battery percentage reaches the warning level, including on USB. The controller pulses on battery power only. Turning brightness or warning down to zero disables the preview. Demo uses 18% for the preview.

Choose Tuning to set the global ring effect. Select a saved profile to tune its Dynamic or Wheel colors, Wheel speed or 24 Custom colors. Activate that profile on the controller to see the result. Default uses the built-in palette. Ring brightness scales the peak RGB channel of the selected profile and effect. 4% gives a peak of 10 on a 0–255 scale. Very low settings can round faint colors to black. Back up first for an exact copy of the original colors. Switch off **Use profile colors** to keep the saved colors and let the controller use its built-in effect instead. For Menu + D-pad adjustments wait for the profile indicator to time out. This fallback needs a physical check on the selected effect.

The paired startup firmware uses Home + X for XInput, Home + B for DInput, Home + Y for Switch Pro and Home + A for Xbox Elite. Home recalls the last 2.4 GHz mode. Older custom receivers use Home + B for Elite and may report a placeholder 10%. The 500 Hz battery build sends four Xbox levels (1–5%, 6–20%, 21–60%, 61–100%). Windows can show the top band as 100%. Use Home + X for the actual 8BitDo percentage.

## Build and test

Use Node 24 and npm. Run `npm ci`, `npm run build`, `npm run lint` and `npm test`. For the browser tests install Chromium with `npx playwright install chromium`, then run `npm run e2e` after the build. Set EDGE_TEST=1 to use installed Edge. The production site is the contents of dist served from docs on main. The Vite base path is /ultimate-2-studio/.


For an Android button test, open the landing page and press any button in a browser with standard Gamepad API mapping. Press the button you assigned and then its paddle. The same last input should be displayed for both. WebHID access is unnecessary for this test.

For battery and settings use XInput over USB or the 2.4 GHz receiver. The button preview remains available independently for standard Bluetooth gamepads.

Run **npm run stage:pages** from a clean Pages tree to build and refresh the tracked site. The script keeps the last distinct JS and CSS bundles for cached HTML. It stops if Vite introduces additional chunks. Review the changes under docs before committing.

## Inactivity and reconnection

Under **Tuning > Sleep**, enable **Sticks keep the controller awake** to count a held stick beyond 12.5% on any axis as activity while connected. This applies across profiles. Leave the sticks centered when setting the controller down so normal auto-off can work. A Bluetooth link timeout resets the inactivity timer independently of this switch.

## Idle rings

On supported firmware, **Tuning → Sleep → Turn off idle rings** applies to all profiles on battery in Bluetooth and 2.4 GHz modes. Choose 15, 30, 60 (default) or 120 seconds. Original behavior disables the extra timeout. Movement or a button restores the previous effect unless low-battery suppression is active. Power off and reconnect Bluetooth after editing.
