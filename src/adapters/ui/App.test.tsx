import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { App } from './App'
import type { Wiring } from './wiring'
import { ConfigSession } from '../../application/config-session'
import type { InputDrain } from '../../application/ports'
import { DemoTransport } from '../demo'
import { decode, encode } from '../../domain/record'
import { CMD_GET_THEME, CMD_WRITE } from '../../domain/packet'
import { IDLE } from '../../domain/live-input'
import type { LiveInput } from '../../domain/live-input'

const FAST = { timeoutMs: 15, commitTimeoutMs: 15, settleMs: 0 }

function setup(over: Partial<Wiring> = {}, t = new DemoTransport()) {
  const wiring: Wiring = {
    supported: true,
    openDemo: () => ({ session: new ConfigSession(t, t, FAST), demo: true }),
    openReal: async () => null,
    onInput: () => () => {},
    ...over,
  }
  const user = userEvent.setup()
  render(<App wiring={wiring} />)
  return { t, user }
}

async function demo(t = new DemoTransport()) {
  const ctx = setup({}, t)
  await ctx.user.click(screen.getByRole('button', { name: 'Try demo' }))
  await screen.findByText('Settings loaded.')
  return ctx
}

const status = () => screen.getByRole('status')
const wrote = (t: DemoTransport) => t.log.some(([c]) => c === CMD_WRITE)
const tile = (name: string) => screen.getByRole('button', { name })
const bar = () => screen.queryByRole('region', { name: 'Pending changes' })
const changes = () => within(screen.getByRole('dialog')).getAllByRole('listitem').map((li) => (li.textContent as string).replace(/\s+/g, ' ').trim())

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  delete document.documentElement.dataset.theme
})

describe('tela inicial', () => {
  it('navegador sem WebHID: aviso, conectar desabilitado apontando pro aviso, demo disponível', () => {
    setup({ supported: false })
    expect(screen.getByRole('alert')).toHaveTextContent(/Chrome or Edge/)
    const connect = screen.getByRole('button', { name: 'Connect controller' })
    expect(connect).toBeDisabled()
    expect(connect).toHaveAccessibleDescription(/Chrome or Edge/)
    expect(screen.getByRole('button', { name: 'Try demo' })).toBeEnabled()
  })

  it('mostra o desenho do controle e explica a regra udev do Linux', () => {
    setup()
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('8BitDo Ultimate 2 Studio')
    expect(document.querySelector('svg.pad')).not.toBeNull()
    expect(screen.getByText(/ATTRS\{idVendor\}=="2dc8"/)).toBeInTheDocument()
  })

  it('cancelar o seletor do Chrome só avisa', async () => {
    const { user } = setup()
    await user.click(screen.getByRole('button', { name: 'Connect controller' }))
    expect(await screen.findByText('No controller selected. Choose the 8BitDo device to open the editor.')).toBeInTheDocument()
  })

  it('controle mudo: pede pra mexer um analógico ou reconectar', async () => {
    const t = new DemoTransport()
    const dead: InputDrain = { start: () => {}, stop: () => {}, running: false, onInput: () => () => {} }
    const { user } = setup({ openReal: async () => ({ session: new ConfigSession(t, dead, FAST), demo: false }) })
    await user.click(screen.getByRole('button', { name: 'Connect controller' }))
    expect(await screen.findByText(/Move a stick/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Connect controller' })).toBeEnabled()
  })

  it('erro ao abrir aparece como veio (ex. falta da regra udev)', async () => {
    const t = new DemoTransport()
    t.open = () => Promise.reject(new Error('precisa da regra udev'))
    const { user } = setup({ openReal: async () => ({ session: new ConfigSession(t, t, FAST), demo: false }) })
    await user.click(screen.getByRole('button', { name: 'Connect controller' }))
    expect(await screen.findByText('precisa da regra udev')).toBeInTheDocument()
  })

  it('controle de verdade conectado não mostra a faixa de demo', async () => {
    const t = new DemoTransport()
    const { user } = setup({ openReal: async () => ({ session: new ConfigSession(t, t, FAST), demo: false }) })
    await user.click(screen.getByRole('button', { name: 'Connect controller' }))
    await screen.findByText('Settings loaded.')
    expect(screen.queryByText(/Demo/)).toBeNull()
    expect(screen.getByText('Connected via WebHID')).toBeInTheDocument()
    await user.click(tile('Profile'))
    expect(screen.getByText(/reading the gamepad/)).toBeInTheDocument()
  })
})

describe('tema claro e escuro', () => {
  it('a cor da barra do navegador (theme-color) acompanha o botão', async () => {
    vi.stubGlobal('matchMedia', () => ({ matches: false }))
    document.head.innerHTML = '<meta name="theme-color" media="(prefers-color-scheme: light)" content="#f5f4f8"><meta name="theme-color" media="(prefers-color-scheme: dark)" content="#141416">'
    const metas = () => [...document.querySelectorAll('meta[name="theme-color"]')].map((m) => m.getAttribute('content'))
    const { user } = setup()
    await user.click(screen.getByRole('button', { name: 'Toggle theme' }))
    expect(metas()).toEqual(['#141416', '#141416'])
    await user.click(screen.getByRole('button', { name: 'Toggle theme' }))
    expect(metas()).toEqual(['#f5f4f8', '#f5f4f8'])
    document.head.innerHTML = ''
  })

  it('segue o sistema até a pessoa trocar no botão', async () => {
    vi.stubGlobal('matchMedia', (q: string) => ({ matches: q === '(prefers-color-scheme: dark)' }))
    const { user } = setup()
    const toggle = screen.getByRole('button', { name: 'Toggle theme' })
    expect(document.documentElement.dataset.theme).toBeUndefined()
    await user.click(toggle)
    expect(document.documentElement.dataset.theme).toBe('light')
    await user.click(toggle)
    expect(document.documentElement.dataset.theme).toBe('dark')
  })
})

describe('modo demo', () => {
  it('deixa claro q é simulado e mostra as infos do controle', async () => {
    const { user } = await demo()
    expect(screen.getByText(/Demo/)).toBeInTheDocument()
    expect(screen.getByText('Active profile · Profile 1')).toBeInTheDocument()
    expect(screen.getByText('Simulated controller')).toBeInTheDocument()
    expect(screen.getByText('firmware 1.10')).toBeInTheDocument()
    await user.click(tile('Profile'))
    const info = within(screen.getByRole('region', { name: 'Controller' }))
    expect(info.getByText('1.10')).toBeInTheDocument()
    expect(info.getByText('0x6012 (Ultimate 2)')).toBeInTheDocument()
    expect(info.getByText('Windows (XInput)')).toBeInTheDocument()
    expect(info.getByText('Profile 1')).toBeInTheDocument()
    expect(info.getByText('Dynamic')).toBeInTheDocument()
  })

  it('firmware beta, perfil padrão e tema unknown', async () => {
    const t = new DemoTransport()
    t.beta = 2
    t.theme = 9
    t.reportPid = 0x1234
    t.cfg[18] = 3
    const { user } = await demo(t)
    expect(screen.getByText('Active profile · Default')).toBeInTheDocument()
    await user.click(tile('Profile'))
    const info = within(screen.getByRole('region', { name: 'Controller' }))
    expect(info.getByText('1.10 beta 2')).toBeInTheDocument()
    expect(info.getByText('0x1234 (?)')).toBeInTheDocument()
    expect(info.getByText('Default')).toBeInTheDocument()
    expect(info.getByText('unknown')).toBeInTheDocument()
  })

  it('tema q o controle não informa aparece como unknown', async () => {
    const t = new DemoTransport()
    t.silent.add(CMD_GET_THEME)
    const { user } = await demo(t)
    await user.click(tile('Profile'))
    expect(within(screen.getByRole('region', { name: 'Controller' })).getByText('unknown')).toBeInTheDocument()
  })
})

describe('categorias e desenho', () => {
  it('abre em Buttons e cada bloco troca o painel', async () => {
    const { user } = await demo()
    expect(tile('Buttons')).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('region', { name: 'Buttons' })).toBeInTheDocument()
    for (const name of ['Sticks', 'Triggers', 'LEDs', 'Profile']) {
      await user.click(tile(name))
      expect(tile(name)).toHaveAttribute('aria-pressed', 'true')
      expect(screen.getByRole('region', { name })).toBeInTheDocument()
    }
    expect(tile('Buttons')).toHaveAttribute('aria-pressed', 'false')
  })

  it('só mostra categoria q a versão web edita (sem giroscópio nem macro)', async () => {
    await demo()
    const names = within(screen.getByRole('group', { name: 'Categories' })).getAllByRole('button').map((b) => b.textContent)
    expect(names).toEqual(['Buttons', 'Sticks', 'Triggers', 'LEDs', 'Profile'])
  })

  it.each([
    ['Buttons ABXY', 'Buttons', 'A'], ['LB', 'Buttons', 'LB'], ['L4', 'Buttons', 'L4 (P3)'], ['R4', 'Buttons', 'R4 (P4)'],
    ['D-pad', 'Buttons', 'Up'], ['Back paddles PL / PR', 'Buttons', 'PR (P1)'], ['Left stick', 'Sticks', 'LS dead zone'],
    ['Right stick', 'Sticks', 'RS dead zone'], ['LT', 'Triggers', 'LT start'], ['RT', 'Triggers', 'RT start'],
  ])('legenda %s leva pro campo certo', async (callout, panel, field) => {
    const { user } = await demo()
    await user.click(tile('LEDs'))
    await user.click(screen.getByRole('button', { name: callout }))
    expect(tile(panel)).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByLabelText(field)).toHaveFocus()
  })

  it('legenda num perfil vazio só abre o painel', async () => {
    const { user } = await demo()
    await user.click(screen.getByRole('button', { name: 'Profile 2' }))
    await user.click(screen.getByRole('button', { name: 'LT' }))
    expect(within(screen.getByRole('region', { name: 'Triggers' })).getByText(/profile is empty/)).toBeInTheDocument()
  })
})

describe('remapear e gravar', () => {
  it('nada sai pro controle antes da confirmação; depois grava e confere', async () => {
    const { t, user } = await demo()
    await user.selectOptions(screen.getByLabelText('A'), 'B')
    await user.click(screen.getByRole('button', { name: 'Review changes' }))
    const dialog = screen.getByRole('dialog', { name: 'Review changes' })
    expect(changes()).toEqual(['Profile 1 · mapping/A A → B'])
    expect(wrote(t)).toBe(false)
    await user.click(within(dialog).getByRole('button', { name: 'Save to controller' }))
    expect(await screen.findByText('Saved and verified.')).toBeInTheDocument()
    expect(decode(t.cfg).slots[0].mapping.A).toBe('B')
    expect(screen.getByLabelText('A')).toHaveValue('B')
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(bar()).toBeNull()
  })

  it('cancelar ou Esc fecha a revisão sem gravar', async () => {
    const { t, user } = await demo()
    await user.selectOptions(screen.getByLabelText('B'), 'A')
    await user.click(screen.getByRole('button', { name: 'Review changes' }))
    await user.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(screen.queryByRole('dialog')).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Review changes' }))
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(wrote(t)).toBe(false)
  })

  it('barra de changes conta o q tá staged e some quando volta pro lido', async () => {
    const { user } = await demo()
    expect(bar()).toBeNull()
    expect(screen.queryByRole('button', { name: 'Review changes' })).toBeNull()
    await user.selectOptions(screen.getByLabelText('A'), 'B')
    expect(bar()).toHaveTextContent('1 change')
    expect(screen.getByLabelText('A').closest('.remap')).toHaveAttribute('data-changed')
    expect(screen.getByLabelText('B').closest('.remap')).not.toHaveAttribute('data-changed')
    await user.selectOptions(screen.getByLabelText('B'), 'A')
    await user.click(tile('LEDs'))
    await user.click(screen.getByLabelText('Off'))
    expect(bar()).toHaveTextContent('3 changes')
    await user.click(tile('Buttons'))
    await user.selectOptions(screen.getByLabelText('A'), 'A')
    await user.selectOptions(screen.getByLabelText('B'), 'B')
    await user.click(tile('LEDs'))
    await user.click(screen.getByLabelText('Dynamic'))
    expect(bar()).toBeNull()
  })

  it('releitura diferente vira erro na tela', async () => {
    const { t, user } = await demo()
    t.corruptCommit = true
    await user.selectOptions(screen.getByLabelText('X'), 'Y')
    await user.click(screen.getByRole('button', { name: 'Review changes' }))
    await user.click(screen.getByRole('button', { name: 'Save to controller' }))
    expect(await screen.findByText(/Readback failed/)).toBeInTheDocument()
  })

  it('código unknown lido do controle continua como opção', async () => {
    const t = new DemoTransport()
    const doc = decode(t.cfg)
    doc.slots[0].mapping.P1 = '0x00077777'
    t.cfg = encode(doc, t.cfg).record
    await demo(t)
    expect(screen.getByLabelText('PR (P1)')).toHaveValue('0x00077777')
  })
})

describe('perfis', () => {
  it('abas no topo, ponto no perfil ativo do controle', async () => {
    await demo()
    const tabs = within(screen.getByRole('group', { name: 'Profiles' }))
    expect(tabs.getByRole('button', { name: 'Profile 1' })).toHaveAttribute('aria-pressed', 'true')
    expect(tabs.getByRole('button', { name: 'Profile 1' }).querySelector('.dot')).not.toBeNull()
    expect(tabs.getByRole('button', { name: 'Profile 2' }).querySelector('.dot')).toBeNull()
  })

  it('perfil vazio: cria com os padrões do app e renomeia', async () => {
    const { user } = await demo()
    await user.click(screen.getByRole('button', { name: 'Profile 2' }))
    expect(screen.getByRole('button', { name: 'Profile 2' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.queryByLabelText('A')).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Create from defaults' }))
    expect(screen.getByLabelText('A')).toBeInTheDocument()
    await user.click(tile('Profile'))
    const name = screen.getByLabelText('Profile name')
    expect(name).toHaveValue('Profile 2')
    await user.clear(name)
    await user.type(name, 'Linux')
    await user.click(screen.getByRole('button', { name: 'Review changes' }))
    expect(changes()).toContain('Profile 2 · name → Linux')
  })
})

describe('analógicos, gatilhos e LED', () => {
  it('valor fora da faixa trava a gravação e mostra o problema', async () => {
    const { t, user } = await demo()
    await user.click(tile('Sticks'))
    const dz = screen.getByLabelText('LS dead zone (value)')
    await user.clear(dz)
    await user.type(dz, '200')
    expect(bar()).toHaveTextContent('0 to 128')
    expect(screen.getByRole('button', { name: 'Review changes' })).toBeDisabled()
    expect(wrote(t)).toBe(false)
  })

  it('deslizante e caixa de número mexem no mesmo valor', async () => {
    const { user } = await demo()
    await user.click(tile('Sticks'))
    fireEvent.change(screen.getByLabelText('RS range'), { target: { value: '100' } })
    expect(screen.getByLabelText('RS range (value)')).toHaveValue(100)
  })

  it('gatilho e features entram no plano', async () => {
    const { user } = await demo()
    await user.click(tile('Triggers'))
    const lt = screen.getByLabelText('LT end (value)')
    await user.clear(lt)
    await user.type(lt, '200')
    await user.click(screen.getByRole('switch', { name: 'Swap triggers' }))
    await user.click(screen.getByRole('switch', { name: 'Swap triggers' }))
    await user.click(tile('Sticks'))
    await user.click(screen.getByRole('switch', { name: 'Invert LS Y' }))
    await user.click(screen.getByRole('button', { name: 'Review changes' }))
    expect(changes()).toContain('Profile 1 · triggers/left_end 255 → 200')
    expect(changes()).toContain('Profile 1 · special/features → invert_LS_Y')
  })

  it('features em formato unknown não ficam editáveis', async () => {
    const t = new DemoTransport()
    const doc = decode(t.cfg)
    doc.slots[0].special.features = '0xffffffff'
    t.cfg = encode(doc, t.cfg).record
    const { user } = await demo(t)
    await user.click(tile('Sticks'))
    expect(screen.queryByRole('switch')).toBeNull()
    expect(screen.getByText(/0xffffffff/)).toBeInTheDocument()
    await user.click(tile('Triggers'))
    expect(screen.queryByRole('switch')).toBeNull()
  })

  it('tema e cor dynamic entram na revisão e são aplicados', async () => {
    const { t, user } = await demo()
    await user.click(tile('LEDs'))
    expect(screen.getByLabelText('Dynamic')).toBeChecked()
    await user.click(screen.getByLabelText('Off'))
    // input type=color não aceita digitação no jsdom, vai pelo evento
    fireEvent.input(screen.getByLabelText('Effect colour'), { target: { value: '#00ff00' } })
    await user.click(screen.getByRole('button', { name: 'Background colour: #0a84ff' }))
    expect(screen.getByLabelText('Background colour')).toHaveValue('#0a84ff')
    await user.click(screen.getByRole('button', { name: 'Review changes' }))
    expect(changes()).toContain('Ring effect Dynamic → Off')
    expect(changes()).toContain('Profile 1 · led_dynamic/color #260032 → #00ff00')
    expect(changes()).toContain('Profile 1 · led_dynamic/bg_color #084e50 → #0a84ff')
    await user.click(screen.getByRole('button', { name: 'Save to controller' }))
    await screen.findByText('Saved and verified.')
    expect(t.theme).toBe(5)
  })
})

describe('ações da sessão', () => {
  it('descartar volta pro q foi lido', async () => {
    const { user } = await demo()
    await user.selectOptions(screen.getByLabelText('A'), 'Home')
    await user.click(screen.getByRole('button', { name: 'Discard' }))
    expect(screen.getByLabelText('A')).toHaveValue('A')
    expect(bar()).toBeNull()
  })

  it('reler pega o q tá no controle agora', async () => {
    const { t, user } = await demo()
    const doc = decode(t.cfg)
    doc.slots[0].mapping.Y = 'LB'
    t.cfg = encode(doc, t.cfg).record
    await user.click(screen.getByRole('button', { name: 'Reload' }))
    await waitFor(() => expect(screen.getByLabelText('Y')).toHaveValue('LB'))
  })

  it('reler sem resposta mostra o erro e mantém a tela', async () => {
    const { t, user } = await demo()
    t.silent.add(0x0100)
    await user.click(screen.getByRole('button', { name: 'Reload' }))
    expect(await screen.findByText(/Move a stick/)).toBeInTheDocument()
    expect(screen.getByLabelText('A')).toBeInTheDocument()
  })

  it('backup baixa os 1592 bytes lidos', async () => {
    const { t, user } = await demo()
    const blobs: Blob[] = []
    URL.createObjectURL = vi.fn((b: Blob) => (blobs.push(b), 'blob:x'))
    URL.revokeObjectURL = vi.fn()
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    await user.click(screen.getByRole('button', { name: 'Backup' }))
    expect(click).toHaveBeenCalled()
    expect(new Uint8Array(await (blobs[0] as Blob).arrayBuffer())).toEqual(t.cfg)
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:x')
  })

  it('desconectar volta pra tela inicial e desliga o dreno', async () => {
    const { t, user } = await demo()
    await user.click(screen.getByRole('button', { name: 'Disconnect' }))
    expect(screen.getByRole('button', { name: 'Try demo' })).toBeInTheDocument()
    expect(status()).toHaveTextContent('Disconnected.')
    expect(t.running).toBe(false)
  })
})

describe('botões acendendo ao vivo', () => {
  const part = (name: string) => document.querySelector(`svg.pad [data-part="${name}"]`) as Element
  const lit = (name: string) => part(name).classList.contains('lit')
  const HINT = 'Press a controller button to see it light up.'

  // fonte de input falsa: guarda quem assinou e deixa o teste empurrar estados
  function source() {
    const src: { push: (i: LiveInput) => void; offs: number } = { push: () => {}, offs: 0 }
    const onInput = (cb: (i: LiveInput) => void) => {
      src.push = cb
      cb(IDLE)
      return () => void src.offs++
    }
    return { src, onInput }
  }

  it('tela inicial: o desenho do hero acende com o gamepad q o navegador já expõe', async () => {
    const { src, onInput } = source()
    const { user } = setup({ onInput })
    expect(lit('A')).toBe(false)
    act(() => src.push({ ...IDLE, pressed: ['A'] }))
    await waitFor(() => expect(lit('A')).toBe(true))
    // ao sair da tela inicial para de ler
    await user.click(screen.getByRole('button', { name: 'Try demo' }))
    await screen.findByText('Settings loaded.')
    expect(src.offs).toBe(1)
  })

  it('controle conectado: botões, d-pad, gatilho proporcional e analógico deslocado, com a dica embaixo', async () => {
    const t = new DemoTransport()
    const { src, onInput } = source()
    const drain: InputDrain = { start: () => t.start(), stop: () => t.stop(), get running() { return t.running }, onInput }
    const { user } = setup({ openReal: async () => ({ session: new ConfigSession(t, drain, FAST), demo: false }) })
    await user.click(screen.getByRole('button', { name: 'Connect controller' }))
    await screen.findByText('Settings loaded.')
    expect(screen.getByText(HINT)).toBeInTheDocument()
    // vários estados no mesmo quadro: só o último chega na tela
    act(() => {
      src.push({ ...IDLE, pressed: ['B'] })
      src.push({ pressed: ['Up', 'R3', 'Home', 'RB'], lt: 0.5, rt: 0, left: [1, -0.5], right: [0, 0] })
    })
    await waitFor(() => expect(lit('Up')).toBe(true))
    expect(['B', 'A', 'Down', 'RB', 'Home', 'R3'].map(lit)).toEqual([false, false, false, true, true, true])
    expect(lit('LT')).toBe(true)
    expect(lit('RT')).toBe(false)
    expect(part('LT').querySelector('clipPath rect')?.getAttribute('height')).toBe('17')
    expect(part('RT').querySelector('clipPath rect')?.getAttribute('height')).toBe('0')
    // analógico mexido acende e mostra pra onde o dedão foi; o outro fica no centro
    expect(lit('L3')).toBe(true)
    expect((part('L3').querySelector('.thumb') as HTMLElement).style.transform).toBe('translate(8px, -4px)')
    expect((part('R3').querySelector('.thumb') as HTMLElement).style.transform).toBe('translate(0px, 0px)')
    // fora do demo o ponteiro não finge aperto
    fireEvent.pointerDown(part('A'))
    expect(lit('A')).toBe(false)
    act(() => src.push(IDLE))
    await waitFor(() => expect(lit('Up')).toBe(false))
    expect(lit('LT')).toBe(false)
  })

  it('modo demo: apertar uma parte do desenho com o ponteiro acende até soltar', async () => {
    await demo()
    expect(screen.queryByText(HINT)).toBeNull()
    expect(screen.getByText(/Select a control on the diagram/)).toBeInTheDocument()
    fireEvent.pointerDown(part('A'))
    expect(lit('A')).toBe(true)
    fireEvent.pointerUp(part('A'))
    expect(lit('A')).toBe(false)
    fireEvent.pointerDown(part('RT'))
    expect(part('RT').querySelector('clipPath rect')?.getAttribute('height')).toBe('34')
    fireEvent.pointerLeave(part('RT'))
    expect(lit('RT')).toBe(false)
    fireEvent.pointerDown(part('L3'))
    expect(lit('L3')).toBe(true)
  })

  it('traseiros, L4/R4 e o botão estrela não acendem: o Gamepad API não entrega eles', () => {
    setup()
    for (const name of ['PL', 'PR', 'L4', 'R4', 'Star']) expect(part(name)).toBeNull()
  })
})

describe('acabamento da interface', () => {
  const noTranslate = (el: Element | null) => el?.closest('[translate="no"]') ?? null

  it('enquanto conecta o status termina em reticências', async () => {
    const { user } = setup({ openReal: () => new Promise(() => {}) })
    await user.click(screen.getByRole('button', { name: 'Connect controller' }))
    expect(status()).toHaveTextContent(/^Reading controller settings…$/)
  })

  it('nome do controle, WebHID e teclas não passam pelo tradutor do navegador', async () => {
    setup()
    expect(noTranslate(screen.getByText('8BitDo Ultimate 2', { selector: '.brand *' }))).not.toBeNull()
    expect(noTranslate(screen.getByText('8BitDo Ultimate 2', { selector: 'h1 *' }))).not.toBeNull()
    expect(noTranslate(screen.getByText('WebHID', { selector: '.eyebrow *' }))).not.toBeNull()
    expect(noTranslate(screen.getByText(/ATTRS/))).not.toBeNull()
    expect(noTranslate(document.querySelector('svg.pad'))).not.toBeNull()
    await userEvent.click(screen.getByRole('button', { name: 'Try demo' }))
    await screen.findByText('Settings loaded.')
    expect(noTranslate(screen.getByRole('heading', { level: 1 }))).not.toBeNull()
    expect(noTranslate(screen.getByLabelText('A'))).not.toBeNull()
    expect(noTranslate(screen.getByText('A', { selector: 'label' }))).not.toBeNull()
  })

  it('link pra pular direto pro conteúdo', () => {
    setup()
    expect(screen.getByRole('link', { name: 'Skip to content' })).toHaveAttribute('href', '#conteudo')
    expect(screen.getByRole('main')).toHaveAttribute('id', 'conteudo')
  })

  it('problema de validação é anunciado sem roubar o foco', async () => {
    const { user } = await demo()
    await user.click(tile('Sticks'))
    const dz = screen.getByLabelText('LS dead zone (value)')
    await user.clear(dz)
    await user.type(dz, '200')
    expect(within(bar() as HTMLElement).getByText(/0 to 128/)).toHaveAttribute('aria-live', 'polite')
  })

  it('com a revisão aberta o resto da página fica inerte', async () => {
    const { user } = await demo()
    await user.selectOptions(screen.getByLabelText('A'), 'B')
    await user.click(screen.getByRole('button', { name: 'Review changes' }))
    for (const el of document.querySelectorAll('.topbar, main, .statusbar')) expect(el).toHaveAttribute('inert')
    await user.click(screen.getByRole('button', { name: 'Cancel' }))
    for (const el of document.querySelectorAll('.topbar, main, .statusbar')) expect(el).not.toHaveAttribute('inert')
  })

  it('sair da página com change staged pede confirmação', async () => {
    const { user } = await demo()
    const leave = () => {
      const e = new Event('beforeunload', { cancelable: true })
      window.dispatchEvent(e)
      return e.defaultPrevented
    }
    expect(leave()).toBe(false)
    await user.selectOptions(screen.getByLabelText('A'), 'B')
    expect(leave()).toBe(true)
    await user.click(screen.getByRole('button', { name: 'Discard' }))
    expect(leave()).toBe(false)
  })

  it('nome do perfil não chama o gerenciador de senha nem o corretor', async () => {
    const { user } = await demo()
    await user.click(tile('Profile'))
    const name = screen.getByLabelText('Profile name')
    expect(name).toHaveAttribute('autocomplete', 'off')
    expect(name).toHaveAttribute('spellcheck', 'false')
    expect(name).toHaveAttribute('name', 'profile-name')
  })
})

it('exports a silent 20% warning by default and previews the selected threshold', async () => {
  const {user,t}=setup()
  await user.click(screen.getByText(/Firmware builder options/))
  const download=screen.getByRole('link',{name:/Export build settings/})
  const settings=()=>JSON.parse(decodeURIComponent(download.getAttribute('href')?.split(',')[1] ?? ''))
  expect(settings()).toEqual({format:'u2w-1.10-v1',lowBatteryPercent:20,bluetoothProfiles:false})
  const range=screen.getByRole('slider',{name:/Warn at/})
  fireEvent.change(range,{target:{value:'15'}})

  expect(settings().lowBatteryPercent).toBe(15)
  expect(screen.getByText('Steady')).toBeInTheDocument()
  await user.click(screen.getByRole('checkbox'))
  expect(settings().bluetoothProfiles).toBe(true)
  expect(t.log).toHaveLength(0)
})

it('declines a dongle session without writing', async () => {
  const t=new DemoTransport()
  t.reportPid=0x6013
  t.radioStatus=[90,109,0,0,0,1]
  const {user}=setup({openReal: async()=>({session:new ConfigSession(t,t,FAST),demo:false})},t)
  await user.click(tile('Connect controller'))
  await screen.findByText(/This version supports/)
  expect(wrote(t)).toBe(false)
  expect(t.running).toBe(false)
})


it('loads the paired pad through a 1.06 receiver, displays battery, and saves a reviewed paddle mapping', async () => {
  const t=new DemoTransport()
  t.reportPid=0x6013
  t.firmware=106
  t.radioStatus=[76,110,0,0,0,1]
  const {user}=setup({openReal: async()=>({session:new ConfigSession(t,t,FAST),demo:false})},t)
  await user.click(tile('Connect controller'))
  await screen.findByText('Battery 76%')
  expect(t.log.some(([cmd,,len])=>cmd===289 && len===6)).toBe(true)
  expect(screen.getByText('firmware 1.10')).toBeVisible()
  const key=document.getElementById('map-P1') as HTMLSelectElement
  await user.selectOptions(key,'A')
  expect(wrote(t)).toBe(false)
  await user.click(tile('Review changes'))
  await user.click(tile('Save to controller'))
  await screen.findByText('Saved and verified.')
  expect(decode(t.cfg).slots[0].mapping.P1).toBe('A')
  expect(wrote(t)).toBe(true)
})

it('declines a receiver without a connected pad', async () => {
  const t=new DemoTransport()
  t.reportPid=0x6013
  t.firmware=106
  const {user}=setup({openReal: async()=>({session:new ConfigSession(t,t,FAST),demo:false})},t)
  await user.click(tile('Connect controller'))
  await screen.findByText(/Receiver found/)
  expect(wrote(t)).toBe(false)
  expect(t.running).toBe(false)
})

it('checks the paired device again before saving and rejects changes in receiver data', async () => {
  const t=new DemoTransport()
  t.reportPid=0x6013
  t.firmware=106
  t.radioStatus=[128+73,110,0,0,0,1]
  const {user}=setup({openReal: async()=>({session:new ConfigSession(t,t,FAST),demo:false})},t)
  await user.click(tile('Connect controller'))
  await screen.findByText('Charging · 73%')
  await user.selectOptions(screen.getByLabelText('A'),'B')
  await user.click(tile('Review changes'))
  t.radioStatus=[73,110,0,0,0,4]
  await user.click(tile('Save to controller'))
  await screen.findByText('Controller settings changed. Reload before saving.')
  expect(wrote(t)).toBe(false)
})

it('follows hardware, preserves a draft, highlights nondefaults and saves global light options', async()=>{
  const t=new DemoTransport()
  t.cfg.set([210,33,20],505)
  const {user}=setup({openReal: async()=>({session:new ConfigSession(t,t,FAST),demo:false})},t)
  await user.click(tile('Connect controller'))
  await screen.findByText('Settings loaded.')
  await user.selectOptions(screen.getByLabelText('A'),'B')
  expect(screen.getByLabelText('A').closest('.remap')).toHaveAttribute('data-custom','true')
  t.cfg[18]=1
  await screen.findByText('Editing Profile 2',{}, {timeout:2400})
  await user.click(tile('Profile 1'))
  expect(screen.getByLabelText('A')).toHaveValue('B')
  await user.click(tile('LEDs'))
  fireEvent.change(screen.getByLabelText(/Home brightness/),{target:{value:'3'}})
  await user.selectOptions(screen.getByLabelText(/Profile light timeout/),'4')
  fireEvent.change(screen.getByLabelText(/Battery warning/),{target:{value:'25'}})
  await user.click(tile('Review changes'))
  await user.click(tile('Save to controller'))
  await screen.findByText('Saved and verified.')
  expect([...t.cfg.slice(505,508)]).toEqual([210,67,25])
  expect(t.cfg[18]).toBe(1)
})

it('saves the full brightness and battery ranges and warns before switching Home off', async()=>{
  const t=new DemoTransport()
  t.cfg.set([0xa2,7,20],505)
  const {user}=await demo(t)
  await user.click(tile('LEDs'))
  for(const [b,w] of [[0,99],[100,0]] as const) {
    fireEvent.change(screen.getByRole('slider',{name:'Home brightness'}),{target:{value:String(b)}})
    fireEvent.change(screen.getByRole('slider',{name:'Battery warning'}),{target:{value:String(w)}})
    if (!b) expect(screen.getByText(/At 0% the Home ring/)).toBeVisible()
    await user.click(tile('Review changes'))
    if (!b) expect(screen.getByText(/Saving 0%/)).toBeVisible()
    await user.click(tile('Save to controller'))
    await screen.findByText('Saved and verified.')
    expect([...t.cfg.slice(505,508)]).toEqual([0xa2,b,w])
  }
})

it('reads battery over direct USB and refreshes the charging flag without writing', async()=>{
  const t=new DemoTransport()
  t.radioStatus=[92,110,0,0,0,1]
  const {user}=setup({openReal: async()=>({session:new ConfigSession(t,t,FAST),demo:false})},t)
  await user.click(tile('Connect controller'))
  await screen.findByText('USB · XInput')
  await screen.findByText('Battery 92%')
  t.radioStatus=[128+93,110,0,0,0,1]
  fireEvent(document,new Event('visibilitychange'))
  await screen.findByText('Charging · 93%')
  t.radioStatus=[127,110,0,0,0,1]
  fireEvent(document,new Event('visibilitychange'))
  await screen.findByText('Battery unavailable')
  expect(wrote(t)).toBe(false)
})

it('follows the hardware to Default without copying or overwriting custom mappings', async()=>{
  const t=new DemoTransport()
  t.radioStatus=[93,110,0,0,0,1]
  const {user}=setup({openReal: async()=>({session:new ConfigSession(t,t,FAST),demo:false})},t)
  await user.click(tile('Connect controller'))
  await screen.findByText('Settings loaded.')
  await user.selectOptions(screen.getByLabelText('A'),'B')
  t.cfg[18]=3
  await screen.findByText(/Factory reference only/,{}, {timeout:2400})
  expect(tile('Default')).toHaveAttribute('aria-pressed','true')
  expect(screen.getByLabelText('A')).toBeDisabled()
  expect(screen.getByLabelText('A')).toHaveValue('A')
  expect(document.querySelector('#map-P1')).toHaveValue('None')
  await user.click(tile('Profile 1'))
  expect(screen.getByLabelText('A')).toHaveValue('B')
  expect(wrote(t)).toBe(false)
})

it('edits Default only after confirmation and keeps global lighting available',async()=>{
  const t=new DemoTransport()
  t.cfg[18]=3
  t.cfg.set([162,7,20],505)
  t.radioStatus=[66,110,0,0,0,1]
  const session=new ConfigSession(t,t,FAST)
  const extras=vi.spyOn(session,'extras').mockResolvedValueOnce([0x2000000,0x4000000,0x200000,0x40000000])
    .mockResolvedValueOnce([8192,0x4000000,0x200000,0x40000000])
  const {user}=setup({openReal:async()=>({session,demo:false})},t)
  await user.click(tile('Connect controller'))
  await screen.findByText('Settings loaded.')
  await user.click(tile('Read Default shortcuts'))
  await screen.findByText('Default mappings loaded.')
  await user.selectOptions(screen.getByLabelText('New assignment'),'8192')
  const ask=vi.spyOn(window,'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true)
  await user.click(tile('Apply Default shortcut'))
  expect(extras).toHaveBeenCalledTimes(1)
  await user.click(tile('Apply Default shortcut'))
  await screen.findByText(/Default mapping verified/)
  expect(extras).toHaveBeenLastCalledWith({id:0,mask:8192,before:[0x2000000,0x4000000,0x200000,0x40000000]})
  expect(document.querySelector('#map-P1')).toHaveValue('A')
  expect(wrote(t)).toBe(false)
  ask.mockRestore()
  await user.click(tile('LEDs'))
  expect(screen.getByRole('slider',{name:'Home brightness'})).toBeVisible()
  expect(screen.getByText('Ring effect · all profiles')).toBeVisible()
})
