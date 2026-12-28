# Ultimate 2 Studio

[Open the configurator](https://jshstadler.github.io/ultimate-2-studio/) · [Upstream web client](https://github.com/MiguelSanzBr/8bitdo-ultimate2-linux/tree/8d3944e/web)

Unofficial, experimental WebHID editor for the **8BitDo Ultimate 2 Wireless for PC**. The web client is adapted from Miguel Sanz Boragan’s MIT-licensed project. The upstream copyright and licence are in LICENSE. No affiliation with 8BitDo.

## Using the editor

Try the demo first. For hardware, close Ultimate Software and connect the controller directly by USB in XInput mode in desktop Chrome or Edge. Use firmware 1.10. The editor checks the reported controller PID and firmware version and rejects receiver sessions. Back up your existing record before editing. The backup is a 1,592-byte configuration record, not a complete device backup. Restoring a record requires a separate compatible tool.

You can edit button assignments, stick and trigger ranges, and ring colours. Review the differences before confirming a hardware write. The app compares the controller with the initial read before applying your plan and checks the result after saving. Interrupting writes can damage settings. Keep power connected. The test suite uses simulated hardware. Live changes through this fork have not been verified on hardware.

## Firmware options

The landing page previews a silent warning at 20% battery and exports a JSON preset for a separate experimental Ultimate 2 Wireless v1.10 edition 1 builder. You can change the threshold or opt into experimental Bluetooth profile mirroring. These settings require a compatible build and a separate firmware installation. There is no firmware flasher or stock firmware here. The site has no backend or analytics. Device data stays in your browser.

## Build and test

Use Node 24 and npm. Run `npm ci`, `npm run build`, `npm run lint` and `npm test`. For the browser tests install Chromium with `npx playwright install chromium`, then run `npm run e2e` after the build. Set EDGE_TEST=1 to use installed Edge. The production site is the contents of dist served from docs on main. The Vite base path is /ultimate-2-studio/.


For an Android button test, open the landing page and press any button in a browser with standard Gamepad API mapping. Press the button you assigned and then its paddle. The same last input should be displayed for both. WebHID access is unnecessary for this test. The [shared-profile preview](https://jshstadler.github.io/ultimate-2-studio/?profiles=shared) preselects Bluetooth mirroring in the exported file.
