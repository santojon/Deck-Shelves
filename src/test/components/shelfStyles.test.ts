// @vitest-environment jsdom
import { afterEach, describe, it, expect, vi } from 'vitest'
import { clampCardGap } from '../../components/shelf/shelfStyles'

describe('clampCardGap', () => {
  it('floors a near-zero gap to 8px (TiltedHome skew guard)', () => {
    expect(clampCardGap(0, 134)).toBe(8)
    expect(clampCardGap(2, 134)).toBe(8)
  })

  it('passes a normal measured gap through unchanged', () => {
    expect(clampCardGap(11, 134)).toBe(11)
    expect(clampCardGap(12, 134)).toBe(12)
  })

  it('caps a bogus/huge measured gap at half the card width', () => {
    expect(clampCardGap(9999, 134)).toBe(67)
    expect(clampCardGap(300, 134)).toBe(67)
  })

  it('scales the ceiling with card width (native-size matching uses a measured width)', () => {
    expect(clampCardGap(9999, 200)).toBe(100)
  })
})

describe('removeGlobalStyles', () => {
  it('takes the row stylesheet and the root variables out of the page', async () => {
    const { removeGlobalStyles } = await import('../../components/shelf/shelfStyles')
    const style = document.createElement('style')
    style.id = 'deck-shelves-row-style'
    document.head.appendChild(style)
    document.documentElement.style.setProperty('--ds-card-radius', '4px')
    document.documentElement.style.setProperty('--ds-native-card-w', '134px')
    removeGlobalStyles()
    expect(document.getElementById('deck-shelves-row-style')).toBeNull()
    expect(document.documentElement.style.getPropertyValue('--ds-card-radius')).toBe('')
    expect(document.documentElement.style.getPropertyValue('--ds-native-card-w')).toBe('')
  })
})

describe('the card radius', () => {
  const html = document.documentElement
  const g = globalThis as any

  async function radiusNow(): Promise<string> {
    vi.resetModules()
    vi.useFakeTimers()
    const styles = await import('../../components/shelf/shelfStyles')
    styles.globalStylesStart()
    const radius = styles.getCachedCardRadius()
    styles.globalStylesStop()
    return radius
  }

  function steamCard(radius: string, width: number): HTMLElement {
    g.__DS_CLASS_MAP = { nativeCard: 'cardNow' }
    const card = document.createElement('div')
    card.className = 'cardNow Panel'
    card.style.borderRadius = radius
    card.getBoundingClientRect = () => ({ left: 0, top: 0, right: width, bottom: width, width, height: width, x: 0, y: 0, toJSON() {} })
    document.body.append(card)
    return card
  }

  afterEach(() => {
    vi.useRealTimers()
    html.style.removeProperty('--round-radius-size')
    document.body.innerHTML = ''
    delete g.__DS_CLASS_MAP
  })

  it("is the theme's own radius when none of Steam's cards is on screen", async () => {
    html.style.setProperty('--round-radius-size', '15px')
    expect(await radiusNow()).toBe('15px')
    steamCard('0px', 0)
    expect(await radiusNow()).toBe('15px')
  })

  it("matches one of Steam's cards on screen, also a square one under the theme", async () => {
    html.style.setProperty('--round-radius-size', '15px')
    steamCard('0px', 120)
    expect(await radiusNow()).toBe('0px')
    document.body.innerHTML = ''
    steamCard('9px', 120)
    expect(await radiusNow()).toBe('9px')
  })

  it('is square with neither', async () => {
    expect(await radiusNow()).toBe('0px')
  })
})
