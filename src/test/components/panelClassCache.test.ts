// @vitest-environment jsdom
import { createElement as h } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const KEY = 'ds_qam_panel_classes'
const OLD_CLIENT = ['_10BxjeNEe7t7ZWYcnl3-J6', 'JAewWdUpiV3X2NTJykahD', '_321l150NTQBTsPZ9NnzZIz']

async function modalCss(): Promise<string> {
  const { DeckModalStyles } = await import('../../components/styles/DeckModalStyles')
  return renderToStaticMarkup(h(DeckModalStyles))
}

function editorFieldRules(css: string): string {
  return css.split('\n').filter((line) => line.includes('.deck-shelves-editor-fields .')).map((line) => line.trim()).join('\n')
}

beforeEach(() => {
  vi.resetModules()
  localStorage.clear()
})

afterEach(() => {
  vi.doUnmock('../../runtime/host/decky')
  vi.resetModules()
  localStorage.clear()
})

describe('shelf editor panel classes', () => {
  it("are the ones the library reads from this client, whatever an older build saved", async () => {
    localStorage.setItem(KEY, JSON.stringify({ PanelSection: '_old', PanelSectionRow: '_old', PanelSectionTitle: '_old' }))
    vi.doMock('../../runtime/host/decky', async (importOriginal) => ({
      ...(await importOriginal<Record<string, unknown>>()),
      quickAccessControlsClasses: { PanelSection: '_sec', PanelSectionRow: '_row', PanelSectionTitle: '_title' },
    }))
    const rules = editorFieldRules(await modalCss())
    expect(rules).toContain('.deck-shelves-editor-fields ._sec {')
    expect(rules).toContain('.deck-shelves-editor-fields ._row {')
    expect(rules).toContain('.deck-shelves-editor-fields ._title {')
    expect(rules).not.toContain('_old')
  })

  it('carry no class of an earlier client when the library has no group', async () => {
    const rules = editorFieldRules(await modalCss())
    for (const cls of OLD_CLIENT) expect(rules).not.toContain(cls)
  })
})

describe('Quick Access panel classes', () => {
  it('are not saved anywhere', async () => {
    vi.doMock('../../runtime/host/decky', async (importOriginal) => ({
      ...(await importOriginal<Record<string, unknown>>()),
      quickAccessControlsClasses: { PanelSection: '_sec', PanelSectionRow: '_row', PanelSectionTitle: '_title' },
    }))
    await import('../../components/styles/DeckQAMStyles')
    expect(localStorage.getItem(KEY)).toBeNull()
  })
})
