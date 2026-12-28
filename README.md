# Ultimate 2 Studio

[Open the configurator](https://jshstadler.github.io/ultimate-2-studio/) · [Upstream web client](https://github.com/MiguelSanzBr/8bitdo-ultimate2-linux/tree/8d3944e/web)

Unofficial, experimental WebHID editor for the **8BitDo Ultimate 2 Wireless for PC**. The web client is adapted from Miguel Sanz Boragan’s MIT-licensed project. The upstream copyright and licence are in LICENSE. No affiliation with 8BitDo.

## Using the editor

Open the page in desktop Chrome or Edge. Close Ultimate Software and other configurator tabs. With controller firmware 1.10, choose either connection.

* **2.4 GHz** — use the v1.06 receiver and power on with Home + X. The editor queries the paired controller through the receiver.
* **USB** — connect the controller directly in XInput mode.

Both connections use the controller’s status report for battery percentage. Studio refreshes it every 30 seconds while visible and idle, and when the tab becomes visible again. Charging appears only when the controller sets its charging flag. A USB cable alone does not establish charging status.

Select **Connect controller** and choose the 8BitDo device. The live gamepad drawing on the landing page works without permission and does not indicate an open configuration session. Choose Default or Profile 1, 2 or 3 in the header. A green dot marks the active slot. Selecting a tab edits that slot. The physical profile button updates the selected tab within about a second while connected and the page is visible. Default shows a factory reference until you explicitly read its four shortcuts over wired XInput using the Default firmware extension. Edits are separate from custom profiles and their backups. Apply one shortcut at a time and power off normally to persist. Global lighting settings remain editable. Purple diamonds mark all non-default button assignments, including saved mappings. Hover over a row for its original assignment. Pending changes appear separately in the review bar.

Back up the 1,592-byte settings record before editing. This file excludes the firmware and separate macro storage. Restoring a record requires a separate compatible tool. After adjusting a mapping, stick, trigger or ring setting, use **Review changes** and **Save to controller**. The editor reads again before writing, checks for unexpected changes, and verifies saved settings by reading them back. Keep power connected and the receiver in range.

Testing includes a read-only local transport connected to a real 1.06 receiver and 1.10 controller. Profile saves were exercised on simulated hardware only.

## Controller lights

With the compatible runtime firmware, connect in XInput mode and open **LEDs → Controller lights**. Set Home brightness (0–100% PWM duty), indicator timeout (1–7 seconds, always on, or off), and battery warning (1–99% or off). At 0% brightness the Home ring stays dark, including the low-battery warning. Reconnect by USB to raise brightness. Previous runtime firmware retains its 1–15% brightness and 0–50% warning limits. Review and save to apply all three across profiles. These options use bytes 505–507 in the 1,592-byte profile record, only when the extension marker and values are recognized. Earlier builds require a one-time firmware update. Other software may reset these bytes. Bluetooth reads a fresh copy on reconnect.

## Home ring preview

The on-screen simulation is independent of the live battery reading. At or below the selected threshold the ring pulses. When reduced motion is enabled, choose **Play pulse** to opt in. Use **Pause pulse** to stop.

**Firmware builder options** exports a JSON file for the separate experimental edition 1 builder. It has no effect on profile saves. Enabling Bluetooth mirroring still requires a separate firmware build. The site has no firmware flasher, firmware images, backend or analytics.

## Build and test

Use Node 24 and npm. Run `npm ci`, `npm run build`, `npm run lint` and `npm test`. For the browser tests install Chromium with `npx playwright install chromium`, then run `npm run e2e` after the build. Set EDGE_TEST=1 to use installed Edge. The production site is the contents of dist served from docs on main. The Vite base path is /ultimate-2-studio/.


For an Android button test, open the landing page and press any button in a browser with standard Gamepad API mapping. Press the button you assigned and then its paddle. The same last input should be displayed for both. WebHID access is unnecessary for this test. The [shared-profile preview](https://jshstadler.github.io/ultimate-2-studio/?profiles=shared) preselects Bluetooth mirroring in the exported file.
