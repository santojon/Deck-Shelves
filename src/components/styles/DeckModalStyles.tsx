import { gamepadDialogClasses, quickAccessControlsClasses } from '../../runtime/host/decky'
import { THEMED_RADIUS, themedRadius, useThemeRadius } from '../../themes'

export function DeckModalStyles() {
  const { PanelSection: _panelSection, PanelSectionRow: _panelSectionRow, PanelSectionTitle: _panelSectionTitle } = quickAccessControlsClasses
  const [styleRef, themed] = useThemeRadius()
  return (
    <style ref={styleRef}>{`
      .deck-shelves-dialog {
        --ds-radius-sm: ${themedRadius('4px')};
        --ds-radius-md: ${themedRadius('6px')};
        --ds-radius-lg: ${themedRadius('8px')};
      }
      .deck-shelves-dialog .ds-tour-modal .DialogHeader {
        display: none;
      }
      .deck-shelves-dialog .DialogHeader {
        padding-inline-start: var(--ds-pad-row, 16px);
      }

      .deck-shelves-dialog .${gamepadDialogClasses.Field}:has([role="checkbox"]) {
        background: var(--ds-surface, rgba(255, 255, 255, 0.04)) !important;
        border: 1px solid var(--ds-border, rgba(255, 255, 255, 0.06));
        border-radius: var(--ds-radius-md, 6px);
      }
      .deck-shelves-dialog .${gamepadDialogClasses.Field}:has([role="checkbox"]).${gamepadDialogClasses.WithBottomSeparatorStandard}::after {
        display: none;
      }

      .deck-shelves-dialog .${gamepadDialogClasses.Field}:is(.${gamepadDialogClasses.WithBottomSeparatorStandard}, .${gamepadDialogClasses.WithBottomSeparatorThick})::after {
        display: none;
      }
      .deck-shelves-dialog .${gamepadDialogClasses.Field}.${gamepadDialogClasses.WithBottomSeparatorStandard}:not(:has([role="checkbox"])) {
        box-shadow: inset 0 -1px 0 var(--ds-border-strong, rgba(255, 255, 255, 0.1));
      }
      .deck-shelves-dialog .${gamepadDialogClasses.Field}.${gamepadDialogClasses.WithBottomSeparatorThick}:not(:has([role="checkbox"])) {
        box-shadow: inset 0 -2px 0 var(--ds-border-strong, rgba(255, 255, 255, 0.1));
      }

      .deck-shelves-dialog .deck-shelves-editor-fields .${gamepadDialogClasses.Field} {
        margin-inline: 0;
        width: auto;
        padding-inline: var(--ds-pad-row, 16px);
      }
      .deck-shelves-dialog .deck-shelves-title-input {
        padding-inline: var(--ds-pad-row, 16px);
        margin-block: var(--ds-gap-sm, 6px);
      }
      .deck-shelves-dialog .deck-shelves-title-input .${gamepadDialogClasses.Field} {
        margin-inline: 0;
        width: auto;
        padding-inline: 0;
      }
      .deck-shelves-dialog:has(.ds-editor-header) .DialogHeader,
      .deck-shelves-dialog .ds-editor-header .deck-shelves-title-input {
        padding-inline: 0;
      }

      .deck-shelves-dialog .ds-collapsible-box {
        margin-top: var(--ds-gap-sm, 6px);
        background: var(--ds-surface, rgba(255, 255, 255, 0.04));
        border: 1px solid var(--ds-border, rgba(255, 255, 255, 0.06));
        border-radius: var(--ds-radius-md, 6px);
      }
      .deck-shelves-dialog .ds-collapsible-row {
        display: flex;
        align-items: center;
        min-height: 40px;
        border-radius: var(--ds-radius-md, 6px);
      }
      .deck-shelves-dialog .ds-collapsible-row:is(.gpfocuswithin, :focus-within) {
        background: rgba(255, 255, 255, 0.1);
        box-shadow: inset 0 0 0 2px var(--ds-accent, #4a9eff);
      }
      .deck-shelves-dialog .ds-collapsible-header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: var(--ds-gap-md, 8px);
        padding: 8px var(--ds-pad-row, 16px);
        font-weight: 600;
        cursor: pointer;
        user-select: none;
        box-sizing: border-box;
      }
      .deck-shelves-dialog .ds-collapsible-badge {
        padding: 1px 7px;
        border-radius: var(--ds-radius-lg, 8px);
        background: var(--ds-surface-hi, rgba(255, 255, 255, 0.14));
        font-size: 10px;
        font-weight: 700;
      }
      .deck-shelves-dialog .ds-collapsible-content {
        padding: 2px 0 var(--ds-gap-md, 8px);
      }
      .deck-shelves-dialog .deck-shelves-divider {
        margin-inline: var(--ds-pad-row, 16px);
        border-top: 1px solid var(--ds-border-strong, rgba(255, 255, 255, 0.1));
      }

      .deck-shelves-dialog .ds-editor-tabbar {
        display: flex;
        align-items: flex-start;
        gap: var(--ds-gap-md, 8px);
      }
      .deck-shelves-dialog .ds-editor-tab-hint {
        flex-shrink: 0;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        min-width: 26px;
        height: 20px;
        margin-top: 11px;
        padding: 0 5px;
        border-radius: 4px;
        box-sizing: border-box;
        font-size: 11px;
        font-weight: 700;
        color: #dcdedf;
        background: var(--gpSystemLighterStill, rgba(255, 255, 255, 0.18));
        cursor: pointer;
        user-select: none;
      }
      .deck-shelves-dialog .ds-editor-tabs {
        flex: 1;
        min-width: 0;
        display: flex;
        flex-wrap: wrap;
        justify-content: center;
        gap: var(--ds-gap-xs, 4px);
        padding: var(--ds-gap-xs, 4px) 0 var(--ds-gap-md, 8px);
      }
      .deck-shelves-dialog .ds-editor-tab {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        height: 34px;
        padding: 0 12px;
        border-radius: 17px;
        box-sizing: border-box;
        font-size: 12px;
        font-weight: 700;
        letter-spacing: 0.5px;
        text-transform: uppercase;
        color: #dcdedf;
        cursor: pointer;
        user-select: none;
      }
      .deck-shelves-dialog .ds-editor-tab[data-active="1"] {
        color: #ffffff;
        background: rgba(255, 255, 255, 0.15);
      }
      .deck-shelves-dialog .ds-editor-tab:is(.gpfocus, :focus-visible) {
        box-shadow: inset 0 0 0 2px var(--ds-accent, #4a9eff);
      }

      .deck-shelves-dialog .deck-shelves-editor-fields .${_panelSection} {
        padding: 0;
      }
      .deck-shelves-dialog .deck-shelves-editor-fields .${_panelSectionTitle} {
        padding-left: 0;
        padding-right: 0;
      }
      .deck-shelves-dialog .deck-shelves-editor-fields .${_panelSectionRow} {
        padding: 0;
        margin: 0;
      }
      .deck-shelves-dialog .deck-shelves-editor-fields .${_panelSectionRow} input[type="text"] {
        width: 100%;
        min-width: 0;
        box-sizing: border-box;
      }


      ${themed ? `.deck-shelves-dialog .DialogButton { border-radius: ${THEMED_RADIUS} !important; }` : ''}
    `}</style>
  )
}
