// @vitest-environment jsdom
import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { PerShelfHero } from '../../components/shelf/PerShelfHero'

vi.mock('../../runtime/sessionState', () => ({
  getSessionState: () => ({ gameRunning: false }),
  subscribeSessionState: () => () => {},
}))

const APP = 123
const PLACEHOLDER = 'https://steamloopback.host/images/defaultAppHero.jpg'
const STEAM_ART = `https://steamloopback.host/clientassets/libraryhero/${APP}/library_hero.jpg`
const STEAM_STORE_ART = `https://shared.steamstatic.com/store_item_assets/steam/apps/${APP}/library_hero.jpg`

let root: Root
let shelf: HTMLDivElement
let detailsIn: boolean
let steamArt: string[]
let deliverDetails: (details: unknown) => void

// Steam's own art component, as the plugin finds it behind one of the client's images.
class SteamAsset {
  props: any
  GetSourcesForAsset() { return detailsIn ? [...steamArt, PLACEHOLDER] : [PLACEHOLDER] }
  RegisterForAppDetails() {}
}

function addSteamImage(): void {
  const img = document.createElement('img')
  ;(img as any)['__reactFiber$test'] = {
    memoizedProps: {},
    stateNode: null,
    return: { memoizedProps: { eAssetType: 1 }, stateNode: new SteamAsset(), return: null },
  }
  document.body.append(img)
}

beforeEach(async () => {
  vi.useFakeTimers()
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} })
  vi.stubGlobal('requestAnimationFrame', (fn: FrameRequestCallback) => setTimeout(() => fn(performance.now()), 16))
  vi.stubGlobal('cancelAnimationFrame', (id: number) => clearTimeout(id))
  detailsIn = false
  steamArt = [STEAM_ART]
  vi.stubGlobal('appStore', { GetAppOverviewByAppID: (appid: number) => ({ appid }) })
  vi.stubGlobal('appDetailsStore', {
    GetAppDetails: () => (detailsIn ? {} : null),
    RequestAppDetails: () => new Promise((resolve) => { deliverDetails = resolve }),
  })
  addSteamImage()
  shelf = document.createElement('div')
  const card = document.createElement('div')
  card.className = 'ds-card gpfocus'
  card.dataset.appid = String(APP)
  const row = document.createElement('div')
  row.className = 'ds-row-scroll'
  row.append(card)
  const mount = document.createElement('div')
  shelf.append(row, mount)
  document.body.append(shelf)
  root = createRoot(mount)
  await act(async () => {
    root.render(createElement(PerShelfHero, { containerRef: { current: shelf }, showArt: true, isFirstShelf: false, forceLayoutAsRecents: false }))
  })
})

afterEach(async () => {
  await act(async () => root.unmount())
  vi.restoreAllMocks()
  vi.clearAllTimers()
  vi.useRealTimers()
  vi.unstubAllGlobals()
  document.body.replaceChildren()
})

const heroImages = () => Array.from(shelf.querySelectorAll<HTMLImageElement>('img.ds-per-shelf-hero-img'))
const stagedImage = () => heroImages()[0]
const heroOpacity = () => shelf.querySelector<HTMLElement>('[data-ds-per-shelf-hero]')!.style.opacity

async function detailsArrive(): Promise<void> {
  detailsIn = true
  await act(async () => { deliverDetails({}); await vi.advanceTimersByTimeAsync(0) })
}

async function fail(img: HTMLImageElement): Promise<void> {
  await act(async () => { img.dispatchEvent(new Event('error')) })
}

async function load(img: HTMLImageElement): Promise<void> {
  Object.defineProperty(img, 'naturalWidth', { value: 1920, configurable: true })
  Object.defineProperty(img, 'naturalHeight', { value: 620, configurable: true })
  await act(async () => { img.dispatchEvent(new Event('load')) })
}

describe('hero art of a card focused before Steam has its details', () => {
  it("starts from the plugin's own list, never from Steam's placeholder", () => {
    expect(heroImages()).toHaveLength(1)
    expect(stagedImage().getAttribute('src')).toContain(`/customimages/${APP}_hero.png`)
    expect(heroOpacity()).toBe('0')
  })

  it("moves to Steam's art when the details arrive and shows it, with no second focus", async () => {
    await detailsArrive()
    expect(heroImages()).toHaveLength(1)
    expect(stagedImage().getAttribute('src')).toBe(STEAM_ART)
    await load(stagedImage())
    expect(heroOpacity()).toBe('1')
    expect(stagedImage().classList.contains('is-loaded')).toBe(true)
  })

  it("shows the hero again when Steam's art loads after the plugin's own list ran out", async () => {
    for (let i = 0; i < 8 && heroOpacity() === '0'; i++) {
      const before = stagedImage().getAttribute('src')
      await fail(stagedImage())
      if (stagedImage().getAttribute('src') === before) break
    }
    expect(stagedImage().getAttribute('src')).toContain('library_hero.jpg')
    expect(stagedImage().getAttribute('src')).not.toBe(STEAM_ART)
    await detailsArrive()
    expect(stagedImage().getAttribute('src')).toBe(STEAM_ART)
    await load(stagedImage())
    expect(heroOpacity()).toBe('1')
  })

  it('keeps art that already loaded from its own list when the details arrive', async () => {
    await fail(stagedImage())
    await fail(stagedImage())
    const own = stagedImage().getAttribute('src')
    expect(own).toContain('library_hero.jpg')
    await load(stagedImage())
    expect(heroOpacity()).toBe('1')
    await detailsArrive()
    expect(heroImages().map((img) => img.getAttribute('src'))).toEqual([own])
  })

  it("ignores a late error of the image it replaced, so Steam's first source is not skipped", async () => {
    steamArt = [STEAM_ART, STEAM_STORE_ART]
    const replaced = stagedImage()
    await act(async () => {
      detailsIn = true
      deliverDetails({})
      await vi.advanceTimersByTimeAsync(0)
      replaced.dispatchEvent(new Event('error'))
    })
    expect(stagedImage().getAttribute('src')).toBe(STEAM_ART)
    await fail(stagedImage())
    expect(stagedImage().getAttribute('src')).toBe(STEAM_STORE_ART)
  })
})
