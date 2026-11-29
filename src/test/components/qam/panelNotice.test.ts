// @vitest-environment jsdom
import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

type Listeners = Set<(value?: unknown) => void>

const edge = vi.hoisted(() => {
  const source = () => new Set<(value?: unknown) => void>()
  return {
    last: null as unknown,
    settings: null as unknown,
    mountFailed: false,
    replaceFailed: false,
    replaceForced: false,
    safeMode: false,
    listeners: { check: source(), settings: source(), mount: source(), replace: source(), safeMode: source() },
    subscribeTo: (set: Set<(value?: unknown) => void>) => (listener: (value?: unknown) => void) => { set.add(listener); return () => { set.delete(listener) } },
  }
})

vi.mock('../../../core/updateNotifier', () => ({ getLastUpdateCheck: () => edge.last, subscribeUpdateCheck: edge.subscribeTo(edge.listeners.check) }))
vi.mock('../../../store/settingsStore', () => ({ getCurrentSettings: () => edge.settings, subscribeSettings: edge.subscribeTo(edge.listeners.settings) }))
vi.mock('../../../runtime/homePatch', () => ({ getMountFailed: () => edge.mountFailed, subscribeMountFailed: edge.subscribeTo(edge.listeners.mount) }))
vi.mock('../../../runtime/recentsReplace', () => ({ getRecentsReplaceFailed: () => edge.replaceFailed, subscribeRecentsReplaceFailed: edge.subscribeTo(edge.listeners.replace) }))
vi.mock('../../../runtime/safeMode', () => ({ isSafeModeActive: () => edge.safeMode, subscribeSafeMode: edge.subscribeTo(edge.listeners.safeMode) }))
vi.mock('../../../qa/harness', () => ({ isReplaceFailedForced: () => edge.replaceForced }))

import { PANEL_NOTICE_COLOR, isUpdatePending, panelNotice, usePanelNotice } from '../../../components/qam/panelNotice'
import mountCrashBox from '../../../components/qam/modals/MountCrashBanner.tsx?raw'
import recentsErrorBox from '../../../components/qam/modals/RecentsReplaceErrorBanner.tsx?raw'
import safeModeBox from '../../../components/qam/modals/SafeModeBanner.tsx?raw'
import updateBox from '../../../components/qam/UpdateBanner.tsx?raw'

const FOUND = { hasUpdate: true, latestVersion: '9.9.9' }

function quiet(): void {
  edge.last = null
  edge.settings = null
  edge.mountFailed = false
  edge.replaceFailed = false
  edge.replaceForced = false
  edge.safeMode = false
}

afterEach(quiet)

describe('an update waiting for the user', () => {
  it.each([
    ['no check has run yet', null, null, false],
    ['the last check found nothing newer', { hasUpdate: false, latestVersion: '1.0.0' }, {}, false],
    ['the last check found a version with no name', { hasUpdate: true, latestVersion: null }, {}, false],
    ['a newer version was found and the settings are not in yet', FOUND, null, true],
    ['a newer version was found', FOUND, {}, true],
    ['update notices are off', FOUND, { updateNotifyEnabled: false }, false],
    ['that version was dismissed', FOUND, { updateNotifyDismissedVersion: '9.9.9' }, false],
    ['an older version was dismissed', FOUND, { updateNotifyDismissedVersion: '9.9.8' }, true],
  ])('%s', (_name, last, settings, expected) => {
    edge.last = last
    edge.settings = settings
    expect(isUpdatePending()).toBe(expected)
  })
})

describe("the panel's notice", () => {
  it('is none while the panel has nothing on top', () => {
    expect(panelNotice()).toBeNull()
  })

  it('is the update while only an update waits', () => {
    edge.last = FOUND
    expect(panelNotice()).toBe('update')
  })

  it('is the warning in Safe Mode, also with an update waiting', () => {
    edge.last = FOUND
    edge.safeMode = true
    expect(panelNotice()).toBe('warning')
  })

  it.each([
    ['the Home failed to mount', () => { edge.mountFailed = true }],
    ['the recents replacement failed', () => { edge.replaceFailed = true }],
    ['the recents replacement failure is forced for a QA run', () => { edge.replaceForced = true }],
  ])('is the error when %s, ahead of a warning and an update', (_name, fail) => {
    edge.last = FOUND
    edge.safeMode = true
    fail()
    expect(panelNotice()).toBe('error')
  })
})

describe("the dot's colours", () => {
  const rgb = (hex: string) => [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16)).join(',')

  it.each([
    ['error', 'the Home mount failure', mountCrashBox],
    ['error', 'the recents replacement failure', recentsErrorBox],
    ['warning', 'Safe Mode', safeModeBox],
    ['update', 'the waiting update', updateBox],
  ] as const)("the %s colour is the one of the panel's box for %s", (kind, _name, source) => {
    expect(source).toContain(`rgba(${rgb(PANEL_NOTICE_COLOR[kind])},`)
  })
})

describe('a component that shows the notice', () => {
  let root: Root
  let mount: HTMLDivElement
  let renders: number
  const Probe = () => { renders++; return createElement('span', null, String(usePanelNotice())) }
  const tell = (set: Listeners, value?: unknown) => act(() => { set.forEach((listener) => listener(value)) })

  beforeEach(() => {
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
    renders = 0
    mount = document.createElement('div')
    document.body.append(mount)
    root = createRoot(mount)
    act(() => root.render(createElement(Probe)))
  })

  afterEach(() => {
    act(() => root.unmount())
    document.body.replaceChildren()
    vi.unstubAllGlobals()
  })

  it('follows every source of a notice, the most serious first', () => {
    expect(mount.textContent).toBe('null')
    edge.last = FOUND
    tell(edge.listeners.check)
    expect(mount.textContent).toBe('update')
    edge.safeMode = true
    tell(edge.listeners.safeMode)
    expect(mount.textContent).toBe('warning')
    edge.replaceFailed = true
    tell(edge.listeners.replace)
    expect(mount.textContent).toBe('error')
    edge.replaceFailed = false
    edge.mountFailed = true
    tell(edge.listeners.replace)
    tell(edge.listeners.mount)
    expect(mount.textContent).toBe('error')
    edge.mountFailed = false
    tell(edge.listeners.mount)
    expect(mount.textContent).toBe('warning')
    edge.safeMode = false
    tell(edge.listeners.safeMode)
    expect(mount.textContent).toBe('update')
    edge.settings = { updateNotifyDismissedVersion: '9.9.9' }
    tell(edge.listeners.settings, edge.settings)
    expect(mount.textContent).toBe('null')
  })

  it('draws again only when the notice changes', () => {
    edge.last = FOUND
    tell(edge.listeners.check)
    const drawn = renders
    edge.settings = { enabled: true }
    tell(edge.listeners.settings, edge.settings)
    tell(edge.listeners.check)
    tell(edge.listeners.mount)
    expect(renders).toBe(drawn)
  })

  it('stops listening to all of them when it leaves', () => {
    const sizes = () => Object.values(edge.listeners).map((set) => set.size)
    expect(sizes()).toEqual([1, 1, 1, 1, 1])
    act(() => root.unmount())
    expect(sizes()).toEqual([0, 0, 0, 0, 0])
    root = createRoot(mount)
  })
})
