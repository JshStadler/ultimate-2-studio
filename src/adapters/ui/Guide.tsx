const topics = [
  ['2.4 GHz receiver', 'Set the rear switch to 2.4G. With the startup update on both devices, power off, hold a face button, then press Home.', [
    ['Home', 'Recall the last 2.4 GHz mode. To switch modes, power off and start again.'],
    ['Home + X', 'XInput at 1,000 Hz for Studio, battery percentage and most PC games.'],
    ['Home + B', 'DInput at 1,000 Hz with gyro, analog triggers and four extra buttons.'],
    ['Home + Y', 'Switch Pro at 125 Hz with digital triggers on the updated receiver.'],
    ['Home + A', 'Xbox Elite at 500 Hz. Clear duplicate mappings and enable Xbox Extended Feature Support in Steam for independent paddles. Windows shows four battery levels. Above 60% can appear as 100%.'],
    ['View (−) + Menu (+)', 'Requires Desktop or Desktop Plus on the receiver. In XInput, hold both for 1 second and release to switch between gamepad and mouse. The right stick moves the pointer and the left stick scrolls. RT is left click and LT is right click. Release both triggers when switching. Gamepad input pauses in mouse mode. With the feedback update, click the right stick for middle click and use LB for Back or RB for Forward. Move the left stick sideways for horizontal scrolling in supported apps. You get one pulse entering and two leaving. The Home light also flashes when enabled on the matching controller firmware.'],
    ['Pair for 3 seconds', 'To re-pair, unplug the receiver, turn on the controller in 2.4G, hold Pair, then plug the receiver back in.'],
  ]],
  ['Mouse and keyboard', 'Use Desktop or Desktop Plus on the 2.4 GHz receiver. Start with X + Home. Hold View (−) and Menu (+) for one second, then release. One pulse means mouse, two mean gamepad. Mouse mode uses physical buttons and preserves your game mappings. With Desktop Plus on both devices, Tuning lets you change 18 bindings and the mouse idle timeout (15 minutes to 4 hours, initially 2 hours). The 500 Hz receiver preserves the scroll speed. The actions below are the defaults.', [
    ['Sticks', 'Move the pointer with the right stick. Scroll vertically or horizontally with the left. Smoothness depends on the app. Click either stick for middle click.'],
    ['RT / LT', 'Left click / right click. Release both before switching modes.'],
    ['LB / RB', 'Back / forward.'],
    ['D-pad', 'Up and down control volume. Left and right send arrow keys. Hold to repeat where supported.'],
    ['A / B', 'Enter / Escape.'],
    ['X / Y', 'Play or pause / F11 for full screen in supported apps.'],
    ['Menu (+) / View (−)', 'Next / previous track on release. Pressing both together cancels track skipping.'],
    ['PL / PR', 'Alt + Shift + Tab / Alt + Tab. Without the matching controller update, leave paddles unassigned in the active profile.'],
  ]],
  ['Wired USB', 'Hold a button while plugging in the cable. X, B and Y save your wired choice separately.', [
    ['No button', 'Recall the last wired mode.'],
    ['X', 'XInput for Windows games and Studio.'],
    ['A', 'Xbox 360 compatibility for this connection only. Available with Desktop or Desktop Plus. Use X to reconnect to Studio.'],
    ['B', 'DInput at 1,000 Hz with gyro and four extra buttons.'],
    ['Y', 'Original Switch Pro mode. This build replaces Switch 2 mode with the original Pro layout.'],
  ]],
  ['Bluetooth devices and modes', 'Set the switch to BT. Each D-pad direction stores a device and its mode. Slot shortcuts only work at power-on.', [
    ['Home', 'Reconnect to the last device slot.'],
    ['Switch devices', 'Hold Home for 3 seconds until the controller turns off. Hold the desired D-pad direction, press Home, then release both once it starts. A saved device reconnects without pairing again.'],
    ['Direction + Home', 'Initially ↑ and ↓ use 8BitDo, ← uses Xbox Elite and → uses Switch Pro. Each slot can be reassigned.'],
    ['Pair for 3 seconds', 'With the desired slot selected, hold Pair, then choose the controller in the new device’s Bluetooth settings. This replaces that slot’s pairing.'],
    ['A, B, X or Y + Home', 'With the Bluetooth recall update, hold A or X for Xbox Elite, B for 8BitDo or Y for Switch Pro, then press Home. Earlier builds use X for Elite. If no slot has that mode, the current slot changes mode and loses its pairing.'],
    ['Remember a mapping', 'Select a profile and turn off normally with Home. With the recall update, all four Bluetooth devices share the last Bluetooth mapping selection. Your PC selection stays separate. At 5% battery or below, profile changes are temporary.'],
    ['Direction + mode + Home', 'Set one slot’s mode. Changing modes clears its pairing. For a second Xbox device, hold ↑ and X, press Home, then pair the new device.'],
    ['Studio', 'The live button test works with standard gamepad layouts. Connect over USB or the receiver in XInput mode to read the battery and edit settings.'],
    ['Switch compatibility', 'Bluetooth Pro mode is for compatible computers. For an original Switch console use the receiver or cable.'],
  ]],
  ['Profiles and extra buttons', 'Device slots select where you connect. Profiles select what buttons do. Studio tabs select what you edit. Auto-apply waits 0.4 seconds after you release a slider.', [
    ['Tap Profile', 'Cycle through enabled profiles and Default. When a profile light times out, its mapping stays active. Default has no profile light.'],
    ['Delete a profile', 'Select Profile 1, 2 or 3, open Profile and choose Delete profile. Confirm the slot. If Auto-apply is off, review and save. Deleting the active profile selects Default. Choose Create from defaults to reuse the empty slot.'],
    ['Default', 'Open Default → Buttons. Edit PR, PL, L4 and R4 directly, even with a custom profile active on power firmware. Older builds require Default active. Refresh after changing them on the pad. Power off normally to save shortcuts.'],
    ['Default tuning', 'With the tuning update, set inner deadzones under Sticks. The 16 regular remaps apply over USB and receiver XInput. For a shared Bluetooth layout, use Profiles 1–3.'],
    ['Stick rings', 'Under Tuning, choose an effect, then select a saved profile for its colors. Wheel also has a speed setting. Custom lets you color all 24 LEDs together or individually.'],
    ['Per profile', 'Mappings, stick deadzones and ranges, trigger ranges, inversion, swaps, rumble and stick lighting colors are stored separately for each custom profile.'],
    ['Battery saver', 'Open Tuning and set Battery warning. Turn rumble and RGB suppression on independently. Zero disables both. USB and dock power restore normal output.'],
    ['Idle rings', 'On supported firmware, choose Tuning → Sleep → Turn off idle rings to stop the stick rings after 15 seconds to 2 minutes. Original behavior leaves idle lighting to the controller. This is independent of automatic power-off.'],
    ['Stick activity', 'Under Tuning, enable Sticks keep the controller awake to count steady deflection as activity. The normal sleep timer still runs at rest.'],
    ['Lost Bluetooth signal', 'After a Bluetooth link timeout the controller resets its inactivity timer to give it time to reconnect. Deliberate disconnects still follow the normal power-off behavior.'],
    ['Shared settings', 'Home brightness, battery warning, profile light timeout and the stick ring effect are shared across profiles.'],
    ['Profiles 1–3', 'Edit over XInput. Changes automatically apply after 0.4 seconds. Bluetooth loads your PC mappings without macros. Reconnect Bluetooth after saving. Earlier builds and disabled profiles start on Default.'],
    ['Extra + action + Square', 'Hold PL, PR, L4 or R4 and the button to copy, then press Square. For example, hold PR and A and press Square.'],
    ['Extra + Square', 'Hold the extra button and tap Square to clear its assignment.'],
  ]],
  ['Lights, battery and sleep', 'Home and profile light settings apply across profiles. Star controls the separate stick rings.', [
    ['Tuning in Studio', 'Set Home brightness, profile light timeout and battery threshold. Zero brightness keeps Home dark. A zero threshold disables the warning and battery saver.'],
    ['Battery warning', 'Home pulses silently at or below the threshold on battery power. USB and dock power suppress the pulse. Check the percentage in Studio over USB or 2.4 GHz XInput.'],
    ['Star', 'Cycle stick lighting effects or turn them off.'],
    ['Menu (+) + ↑ / ↓', 'Use Default for built-in brightness or Fire Ring speed. On Profiles 1–3, use Tuning → Ring brightness or turn off Use profile colors for the selected effect. Wait for the profile light to time out before trying the shortcut.'],
    ['Home for 3 seconds', 'Power off. Hold for 8 seconds to force a restart if the controller stops responding.'],
    ['Sleep and charging', 'The standard timeout is 15 minutes idle or one minute without a connection. A full charge takes about four hours.'],
  ]],
  ['Turbo and auto turbo', 'Turbo clears on disconnect or power off. The D-pad, Home and stick clicks are excluded.', [
    ['Button + Star', 'Hold the target button and tap Star once for repeat while held. Repeat to turn it off.'],
    ['Button + Star twice', 'Hold the target and double-tap Star for automatic repeat. Hold the target and tap Star once to stop.'],
  ]],
] as const

export function Guide() {
  return <details className="shortcuts" id="guide">
    <summary>Quick guide · modes, pairing and controls</summary>
    <p>Ultimate 2 Wireless · custom Elite Bluetooth, Switch Pro and 500 Hz Elite receiver firmware. Use XInput for Studio.</p>
    {topics.map(([title,hint,rows])=>
      <details key={title} className="guide-topic">
        <summary>{title}</summary>
        <p>{hint}</p>
        <dl>{rows.map(([key,detail])=><div key={key}><dt>{key}</dt><dd>{detail}</dd></div>)}</dl>
      </details>
    )}
    <p><a href="https://download.8bitdo.com/Manual/Controller/Ultimate/Ultimate-2-Wireless-Controller.pdf?00=" target="_blank" rel="noreferrer">Official manual and button diagrams ↗</a></p>
  </details>
}
