// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const state = vi.hoisted(() => ({
  renderer: null as unknown,
  lookups: 0,
  shown: [] as any[],
  fallback: [] as number[],
  injected: [] as unknown[],
  react: null as any,
  menuClass: null as unknown,
}))

vi.mock('../../runtime/host/decky', () => ({
  showContextMenu: (el: unknown) => { state.shown.push(el) },
  getFrontendLib: () => ({ showContextMenu: (el: unknown) => { state.shown.push(el) } }),
}))
vi.mock('../../runtime/steamHost', () => ({
  getPreferredSteamDocument: () => document,
  getPreferredSteamWindow: () => window,
  getAllSteamDocuments: () => [document],
}))
vi.mock('../../core/steamOSVersion', () => ({ isSteamOS38OrLater: () => true }))
vi.mock('../../core/focusRestore', () => ({ saveFocusTarget: () => undefined }))
vi.mock('../../steam/internals', () => ({
  steamAppStore: () => ({ GetAppOverviewByAppID: (appid: number) => ({ appid }) }),
  steamUIStore: () => null,
  steamReact: () => state.react,
  steamJsxRuntime: () => null,
}))
vi.mock('../../core/menu/itemBuilders', () => ({ buildShelfContextMenu: () => [], buildLibraryAddToShelfItems: () => [] }))
vi.mock('../../core/menu/menuContext', () => ({
  DS_ROOT_KEYS: new Set<string>(),
  buildDeckShelvesMenuItems: () => [],
  findCardAnchor: () => null,
  getActiveAppIdForMenu: () => 0,
  resolveShelfIdByAppid: () => undefined,
  resolveShelfIdFromProps: () => undefined,
  setActiveShelfIdForMenu: () => undefined,
}))
vi.mock('../../core/menu/menuTreeInjection', () => ({ getInjectedMenuComponent: (c: unknown) => { state.injected.push(c); return c }, injectDeckShelvesIntoTree: () => undefined }))
vi.mock('../../core/menu/fallbackMenu', () => ({ showFallbackMenu: (appid: number) => { state.fallback.push(appid) } }))
vi.mock('../../core/menu/libraryMenuLocator', () => ({
  locateLibraryMenuClass: () => state.menuClass,
  locateLibraryMenuRenderer: () => { state.lookups += 1; return state.renderer },
  isGameMenuItemList: () => false,
}))
vi.mock('../../core/menu/gameMenuEntries', () => ({ installGameMenuEntries: () => null }))
vi.mock('../../runtime/runtimeDisposer', () => ({ registerDisposer: () => undefined }))

async function freshMenu() {
  vi.resetModules()
  return import('../../core/steamGameMenu')
}

// One of Steam's tiles as the capture finds it: a focusable panel with art and a menu handler in its fiber.
function addSteamTile(openMenu: () => void): void {
  const tile = document.createElement('div')
  tile.className = 'Panel Focusable'
  tile.append(document.createElement('img'))
  tile.getBoundingClientRect = () => ({ width: 120, height: 180 }) as DOMRect
  ;(tile as any)['__reactFiber$test'] = { memoizedProps: { onMenuButton: openMenu }, return: null }
  document.body.append(tile)
}

// The Escape presses sent to the page, read from the dispatch itself: no listener is left on the page.
function countEscapes(): () => number {
  const sent = vi.spyOn(document, 'dispatchEvent')
  return () => sent.mock.calls.filter(([e]) => e.type === 'keydown' && (e as KeyboardEvent).key === 'Escape').length
}

beforeEach(() => {
  Object.assign(state, { renderer: null, lookups: 0, shown: [], fallback: [], injected: [], menuClass: null })
  state.react = { createElement: (type: unknown, props: unknown) => ({ type, props }) }
})

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
  document.body.innerHTML = ''
})

describe("the game menu on a card, with none of Steam's tiles to capture it from", () => {
  it("draws Steam's menu through its located wrapper, for the card's game", async () => {
    const renderer = function Wrapper() { return null }
    state.renderer = renderer
    const { showGameMenu } = await freshMenu()
    showGameMenu(42)
    expect(state.fallback).toEqual([])
    expect(state.shown).toHaveLength(1)
    const drawn = state.shown[0].type(state.shown[0].props)
    expect(drawn.type).toBe(renderer)
    expect(drawn.props).toMatchObject({ overview: { appid: 42 }, client: 'mostavailable', launchSource: 1000, bInGamepadUI: true, strCollectionId: '' })
  })

  it("passes the shelf on and leaves the wrapper out of the tree injection", async () => {
    const renderer = function Wrapper() { return null }
    state.renderer = renderer
    const { showGameMenu } = await freshMenu()
    showGameMenu(42, 'shelf-1')
    const drawn = state.shown[0].type(state.shown[0].props)
    expect([drawn.type, drawn.props._dsShelfId]).toEqual([renderer, 'shelf-1'])
    expect(state.injected).toEqual([])
  })

  it('looks the wrapper up once, and shows the fallback menu when there is none', async () => {
    const { showGameMenu } = await freshMenu()
    showGameMenu(42)
    showGameMenu(43)
    expect(state.shown).toEqual([])
    expect(state.fallback).toEqual([42, 43])
    expect(state.lookups).toBe(1)
  })
})

describe("the game menu on a card, with one of Steam's tiles on screen", () => {
  it("draws through the located wrapper and never opens the tile's own menu", async () => {
    const renderer = function Wrapper() { return null }
    state.renderer = renderer
    const openTileMenu = vi.fn()
    addSteamTile(openTileMenu)
    const escapes = countEscapes()
    const { showGameMenu } = await freshMenu()
    showGameMenu(42, 'shelf-1')
    expect(openTileMenu).not.toHaveBeenCalled()
    expect(escapes()).toBe(0)
    expect(state.shown).toHaveLength(1)
    const drawn = state.shown[0].type(state.shown[0].props)
    expect([drawn.type, drawn.props._dsShelfId]).toEqual([renderer, 'shelf-1'])
    expect(state.injected).toEqual([])
  })

  it("captures the menu from the tile when Steam's wrapper cannot be located", async () => {
    const TileMenu = function TileMenu() { return null }
    const openTileMenu = vi.fn(() => { state.react.createElement(TileMenu, { overview: { appid: 7 }, client: 'tile', launchSource: 5 }) })
    addSteamTile(openTileMenu)
    const escapes = countEscapes()
    const { showGameMenu } = await freshMenu()
    showGameMenu(42, 'shelf-1')
    expect(openTileMenu).toHaveBeenCalledTimes(1)
    expect(escapes()).toBeGreaterThan(0)
    expect(state.fallback).toEqual([])
    const drawn = state.shown[0].type(state.shown[0].props)
    expect(drawn.type).toBe(TileMenu)
    expect(drawn.props).toMatchObject({ overview: { appid: 42 }, client: 'tile', launchSource: 5, _dsShelfId: 'shelf-1' })
    expect(state.injected).toContain(TileMenu)
  })
})

describe("the capture of Steam's menu from a tile after the Home opens", () => {
  const TileMenu = function TileMenu() { return null }
  const tileThatOpensItsMenu = () => vi.fn(() => { state.react.createElement(TileMenu, { overview: { appid: 7 }, client: 'tile' }) })

  it("opens no tile's menu while Steam's menu class is located", async () => {
    vi.useFakeTimers()
    state.menuClass = class SteamMenu { render() { return null } }
    const openTileMenu = tileThatOpensItsMenu()
    addSteamTile(openTileMenu)
    const escapes = countEscapes()
    const menu = await freshMenu()
    menu.installLibraryContextMenuPatch()
    const stop = menu.prewarmMenuExtraction()
    vi.advanceTimersByTime(8000)
    stop()
    expect(openTileMenu).not.toHaveBeenCalled()
    expect(escapes()).toBe(0)
  })

  it('opens one tile menu, once, when the class was not located', async () => {
    vi.useFakeTimers()
    const openTileMenu = tileThatOpensItsMenu()
    addSteamTile(openTileMenu)
    const menu = await freshMenu()
    menu.installLibraryContextMenuPatch()
    const stop = menu.prewarmMenuExtraction()
    vi.advanceTimersByTime(200)
    expect(openTileMenu).toHaveBeenCalledTimes(1)
    vi.advanceTimersByTime(8000)
    stop()
    expect(openTileMenu).toHaveBeenCalledTimes(1)
    expect(state.injected).toContain(TileMenu)
  })
})
