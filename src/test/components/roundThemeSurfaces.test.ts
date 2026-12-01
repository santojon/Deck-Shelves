// @vitest-environment jsdom
import { act, createElement as h } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DeckQAMStyles } from '../../components/styles/DeckQAMStyles'
import { DeckModalStyles } from '../../components/styles/DeckModalStyles'

let root: Root
const html = document.documentElement

function cssOf(component: () => unknown): string {
  act(() => root.render(h(component as never)))
  return document.querySelector('style')?.textContent ?? ''
}

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  const mount = document.createElement('div')
  document.body.append(mount)
  root = createRoot(mount)
})

afterEach(() => {
  act(() => root.unmount())
  html.style.removeProperty('--round-radius-size')
  document.body.replaceChildren()
  vi.unstubAllGlobals()
})

describe("the Round theme in the plugin's own screens", () => {
  it("gives Steam's buttons the theme's radius while the theme declares one", () => {
    html.style.setProperty('--round-radius-size', '15px')
    expect(cssOf(DeckQAMStyles)).toContain(':is(.deck-shelves-qam-panel, .deck-shelves-settings-page, .deck-shelves-info-page) .DialogButton')
    expect(cssOf(DeckModalStyles)).toContain('.deck-shelves-dialog .DialogButton { border-radius: var(--round-radius-size) !important; }')
  })

  it("leaves Steam's buttons alone without the theme", () => {
    expect(cssOf(DeckQAMStyles)).not.toContain('.DialogButton {')
    expect(cssOf(DeckModalStyles)).not.toContain('.DialogButton {')
  })

  it('makes its own boxes follow the theme, with their usual radius otherwise', () => {
    for (const component of [DeckQAMStyles, DeckModalStyles]) {
      const css = cssOf(component)
      expect(css).toContain('--ds-radius-sm: var(--round-radius-size, 4px);')
      expect(css).toContain('--ds-radius-md: var(--round-radius-size, 6px);')
      expect(css).toContain('--ds-radius-lg: var(--round-radius-size, 8px);')
    }
  })
})
