// Raiz de composição: liga os adapters de verdade (ou o demo) nos casos de uso.
import { ConfigSession } from '../../application/config-session'
import type { LinkOpts } from '../../application/link'
import { DemoTransport } from '../demo'
import { GamepadDrain } from '../gamepad-drain'
import { WebHidTransport, requestController, webHidSupported } from '../webhid'
import type { InputDrain } from '../../application/ports'

export interface Opened {
  session: ConfigSession
  demo: boolean
}

export interface Wiring {
  supported: boolean
  openDemo(): Opened
  openReal(): Promise<Opened | null>
  // tela inicial, antes de qualquer sessão: só o gamepad q o navegador já enxerga
  onInput: InputDrain['onInput']
}

export function browserWiring(nav: Navigator = navigator, opts: Partial<LinkOpts> = {}): Wiring {
  return {
    supported: webHidSupported(nav),
    openDemo() {
      const t = new DemoTransport()
      t.cfg.set([0xa2,1,20],505)
      t.cfg.set([0xd5,0,0],1257)
      t.cfg.set([0x73,0xbf],1274)
      t.cfg.set([0x52,0x80,60],1289)
      t.cfg.set([77,75,22],721)
      t.cfg.set([0x21,0x43,0x65],937)
      t.cfg.set([0x87,0xa9],978)
      t.cfg.set([0xcb,0xdd],1030)
      t.cfg.set([0xfe,0],1082)
      t.pending.set(t.cfg)
      return { session: new ConfigSession(t, t, opts), demo: true }
    },
    async openReal() {
      const device = await requestController(nav.hid)
      return device && { session: new ConfigSession(new WebHidTransport(device), new GamepadDrain(() => nav.getGamepads()), opts), demo: false }
    },
    onInput(cb) {
      const d = new GamepadDrain(() => nav.getGamepads?.() ?? [])
      const off = d.onInput(cb)
      d.start()
      return () => {
        off()
        d.stop()
      }
    },
  }
}
