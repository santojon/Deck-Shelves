// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

type SwapModule = typeof import('../../components/shelf/perShelfHeroSwap')

let swap: SwapModule
let imgScans = 0
let slots: Array<string | null>
let slotNames: Array<'A' | 'B'>
let nativeSources: (appid: number) => string[]

class NativeAsset {
  props: any
  GetSourcesForAsset() { return nativeSources(this.props.app.appid) }
}

function addNativeImage(): void {
  const img = document.createElement('img')
  ;(img as any)['__reactFiber$test'] = {
    memoizedProps: {},
    stateNode: null,
    return: { memoizedProps: { eAssetType: 1 }, stateNode: new NativeAsset(), return: null },
  }
  document.body.append(img)
}

const setters = {
  setSlot: (slot: 'A' | 'B', url: string | null) => { slotNames.push(slot); slots.push(url) },
  setPending: () => {},
}

function focusApp(hero: ReturnType<SwapModule['freshHeroState']>, appid: number): void {
  hero.currentKey = appid
  swap.swapAppHero(hero, setters, appid)
}

beforeEach(async () => {
  vi.useFakeTimers()
  vi.resetModules()
  vi.stubGlobal('appStore', { GetAppOverviewByAppID: (appid: number) => ({ appid }) })
  imgScans = 0
  slots = []
  slotNames = []
  nativeSources = (appid) => [`/native/${appid}_hero.jpg`]
  const original = document.querySelectorAll.bind(document)
  vi.spyOn(document, 'querySelectorAll').mockImplementation(((selector: string) => {
    if (selector === 'img') imgScans++
    return original(selector)
  }) as typeof document.querySelectorAll)
  swap = await import('../../components/shelf/perShelfHeroSwap')
})

afterEach(() => {
  vi.restoreAllMocks()
  vi.clearAllTimers()
  vi.useRealTimers()
  vi.unstubAllGlobals()
  document.body.replaceChildren()
})

describe('hero native asset discovery', () => {
  it('scans the documents once for a focus change when no native image exists', () => {
    const hero = swap.freshHeroState()
    focusApp(hero, 10)
    expect(imgScans).toBe(1)
    expect(slots[0]).toContain('/customimages/10_hero')
  })

  it('skips the scan for a focus change shortly after a miss and scans again once the window passes', () => {
    const hero = swap.freshHeroState()
    focusApp(hero, 10)
    vi.advanceTimersByTime(100)
    focusApp(hero, 20)
    vi.advanceTimersByTime(30)
    expect(imgScans).toBe(1)
    vi.advanceTimersByTime(470)
    focusApp(hero, 30)
    vi.advanceTimersByTime(30)
    expect(imgScans).toBe(2)
  })

  it('keeps the shown hero after a miss without scanning again later', () => {
    const hero = swap.freshHeroState()
    focusApp(hero, 10)
    expect(imgScans).toBe(1)
    vi.advanceTimersByTime(5000)
    expect(imgScans).toBe(1)
    expect(slots).toHaveLength(1)
    expect(vi.getTimerCount()).toBe(0)
  })

  it('keeps a found native asset without scanning again', () => {
    addNativeImage()
    const hero = swap.freshHeroState()
    focusApp(hero, 10)
    expect(imgScans).toBe(1)
    expect(slots[0]).toBe('/native/10_hero.jpg')
    vi.advanceTimersByTime(100)
    focusApp(hero, 20)
    vi.advanceTimersByTime(30)
    expect(imgScans).toBe(1)
    expect(slots[1]).toBe('/native/20_hero.jpg')
  })

  it('adopts a native image that appears after a miss at the first focus change past the window', () => {
    const hero = swap.freshHeroState()
    focusApp(hero, 10)
    addNativeImage()
    vi.advanceTimersByTime(100)
    focusApp(hero, 20)
    vi.advanceTimersByTime(30)
    expect(slots[1]).toContain('/customimages/20_hero')
    vi.advanceTimersByTime(470)
    focusApp(hero, 30)
    vi.advanceTimersByTime(30)
    expect(slots[2]).toBe('/native/30_hero.jpg')
  })
})

const PLACEHOLDER = 'https://steamloopback.host/images/defaultAppHero.jpg'
const steamArt = (appid: number) => `https://steamloopback.host/clientassets/libraryhero/${appid}/library_hero.jpg`

// Steam's store as the client has it: no art listed for an app until its details are in.
function stubDetailsStore() {
  const known = new Set<number>()
  const waiting = new Map<number, (details: unknown) => void>()
  const RequestAppDetails = vi.fn((appid: number) => new Promise((resolve) => { waiting.set(appid, resolve) }))
  vi.stubGlobal('appDetailsStore', { GetAppDetails: (appid: number) => (known.has(appid) ? {} : null), RequestAppDetails })
  nativeSources = (appid) => (known.has(appid) ? [steamArt(appid), PLACEHOLDER] : [PLACEHOLDER])
  const arrive = async (appid: number) => {
    known.add(appid)
    waiting.get(appid)?.({})
    await vi.advanceTimersByTimeAsync(0)
  }
  return { known, arrive, RequestAppDetails }
}

describe('hero art for an app Steam has no details for yet', () => {
  it.each([['a path', '/images/defaultAppHero.jpg'], ['a full URL', PLACEHOLDER]])("does not take Steam's placeholder for art, given as %s", (_form, placeholder) => {
    addNativeImage()
    nativeSources = () => [placeholder]
    const hero = swap.freshHeroState()
    focusApp(hero, 10)
    expect(slots).toHaveLength(1)
    expect(slots[0]).toContain('/customimages/10_hero')
    expect(hero.urls).not.toContain(placeholder)
  })

  it("redoes the swap from Steam's list, in the slot it staged, once the details arrive", async () => {
    addNativeImage()
    const store = stubDetailsStore()
    const hero = swap.freshHeroState()
    focusApp(hero, 10)
    expect(slots[0]).toContain('/customimages/10_hero')
    expect(store.RequestAppDetails).toHaveBeenCalledTimes(1)
    await store.arrive(10)
    expect(slots).toEqual([slots[0], steamArt(10)])
    expect(slotNames).toEqual(['B', 'B'])
    expect(hero.urls).toEqual([steamArt(10)])
    expect(hero.fallbackIdx).toBe(0)
    expect(vi.getTimerCount()).toBe(0)
  })

  it('keeps the art its slot already shows when the details arrive', async () => {
    addNativeImage()
    const store = stubDetailsStore()
    const hero = swap.freshHeroState()
    focusApp(hero, 10)
    hero.activeSlot = 'B'
    await store.arrive(10)
    expect(slots).toHaveLength(1)
  })

  it('drops details that arrive after the focus moved to another app', async () => {
    addNativeImage()
    const store = stubDetailsStore()
    const hero = swap.freshHeroState()
    focusApp(hero, 10)
    focusApp(hero, 20)
    vi.advanceTimersByTime(30)
    expect(slots).toHaveLength(2)
    await store.arrive(10)
    expect(slots).toHaveLength(2)
    await store.arrive(20)
    expect(slots[2]).toBe(steamArt(20))
  })

  it('asks for no details when Steam already lists the art', () => {
    addNativeImage()
    const store = stubDetailsStore()
    store.known.add(10)
    const hero = swap.freshHeroState()
    focusApp(hero, 10)
    expect(slots).toEqual([steamArt(10)])
    expect(store.RequestAppDetails).not.toHaveBeenCalled()
  })

  it('asks for no details when they are in and Steam still lists no art', () => {
    addNativeImage()
    const store = stubDetailsStore()
    store.known.add(10)
    nativeSources = () => [PLACEHOLDER]
    const hero = swap.freshHeroState()
    focusApp(hero, 10)
    expect(slots[0]).toContain('/customimages/10_hero')
    expect(store.RequestAppDetails).not.toHaveBeenCalled()
  })

  it('asks for no details for an app outside the library', () => {
    addNativeImage()
    const store = stubDetailsStore()
    vi.stubGlobal('appStore', { GetAppOverviewByAppID: () => null })
    const hero = swap.freshHeroState()
    focusApp(hero, 10)
    expect(slots[0]).toContain('/customimages/10_hero')
    expect(store.RequestAppDetails).not.toHaveBeenCalled()
  })

  it('leaves the swap as it is when the store answers with nothing or the request fails', async () => {
    addNativeImage()
    const RequestAppDetails = vi.fn((appid: number) => (appid === 10 ? Promise.resolve(undefined) : Promise.reject(new Error('no answer'))))
    vi.stubGlobal('appDetailsStore', { GetAppDetails: () => null, RequestAppDetails })
    nativeSources = () => [PLACEHOLDER]
    const hero = swap.freshHeroState()
    focusApp(hero, 10)
    await vi.advanceTimersByTimeAsync(0)
    focusApp(hero, 20)
    await vi.advanceTimersByTimeAsync(30)
    expect(RequestAppDetails).toHaveBeenCalledTimes(2)
    expect(slots).toHaveLength(2)
  })
})
