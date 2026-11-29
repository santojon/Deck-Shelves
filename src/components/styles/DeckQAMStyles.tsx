import { gamepadDialogClasses } from '../../runtime/host/decky'
import { THEMED_RADIUS, themedRadius, useThemeRadius } from '../../themes'

// A theme reaches Steam's buttons by class name; inside our screens they follow its radius directly.
const THEMED_BUTTONS = `
      :is(.deck-shelves-qam-panel, .deck-shelves-settings-page, .deck-shelves-info-page) .DialogButton {
        border-radius: ${THEMED_RADIUS} !important;
      }
`

export function DeckQAMStyles() {
  const [styleRef, themed] = useThemeRadius()
  return (
    <style ref={styleRef}>{`
      :where(:root, .deck-shelves-qam-panel, .deck-shelves-settings-page, .deck-shelves-root, .deck-shelves-info-page, .deck-shelves-dialog) {
        --ds-surface:        rgba(255, 255, 255, 0.04);
        --ds-surface-hi:     rgba(255, 255, 255, 0.08);
        --ds-surface-row:    rgba(255, 255, 255, 0.03);
        --ds-border:         rgba(255, 255, 255, 0.06);
        --ds-border-strong:  rgba(255, 255, 255, 0.10);
        --ds-text:           #fff;
        --ds-text-dim:       rgba(255, 255, 255, 0.65);
        --ds-text-faint:     rgba(255, 255, 255, 0.45);
        --ds-accent:         var(--gpSystemLighterStill, rgba(120, 180, 255, 0.85));
        --ds-accent-soft:    rgba(120, 180, 255, 0.18);
        --ds-danger:         rgba(255, 110, 110, 0.95);
        --ds-danger-soft:    rgba(255, 80, 80, 0.10);
        --ds-warn:           rgba(255, 200, 90, 0.9);
        --ds-link:           #7aa9d6;
        --ds-callout-note:        #5b9bd5;
        --ds-callout-note-soft:   rgba(91, 155, 213, 0.10);
        --ds-callout-tip:         #4caf50;
        --ds-callout-tip-soft:    rgba(76, 175, 80, 0.10);
        --ds-callout-caution:     #f0a742;
        --ds-callout-caution-soft:rgba(240, 167, 66, 0.10);
        --ds-radius-sm: ${themedRadius('4px')};
        --ds-radius-md: ${themedRadius('6px')};
        --ds-radius-lg: ${themedRadius('8px')};
        --ds-gap-xs:  4px;
        --ds-gap-sm:  6px;
        --ds-gap-md:  8px;
        --ds-gap-lg: 12px;
        --ds-pad-row:    16px;
        --ds-pad-card:   "12px 14px";
      }

      .deck-shelves-qam-panel {
        position: relative;
        width: 100%;
        overflow-x: clip;
      }

      .deck-shelves-qam-flex {
        display: flex;
        flex-direction: row;
        flex: 1 1 auto;
        align-items: stretch;
      }
      .deck-shelves-qam-main {
        width: 300px;
        min-width: 300px;
      }
      .deck-shelves-qam-panel[data-ds-qam-expanded="1"] {
        overflow-x: visible;
        overflow-y: visible;
      }
      .deck-shelves-root:has(.deck-shelves-qam-panel[data-ds-qam-expanded="1"]),
      .deck-shelves-root:has(.deck-shelves-qam-panel[data-ds-qam-expanded="1"]) ~ *,
      [id^="quickaccess_content_"]:has(.deck-shelves-qam-panel[data-ds-qam-expanded="1"]),
      [id^="quickaccess_content_"]:has(.deck-shelves-qam-panel[data-ds-qam-expanded="1"]) > * {
        overflow: visible !important;
      }

      .deck-shelves-qam-panel .${gamepadDialogClasses.Field} {
        padding-inline: var(--ds-pad-row, 16px);
      }
      .deck-shelves-qam-panel .deck-shelves-bare-row {
        display: flex;
        align-items: center;
        gap: var(--ds-gap-sm, 6px);
        padding: var(--ds-gap-sm, 6px) var(--ds-pad-row, 16px);
        box-sizing: border-box;
      }
      .deck-shelves-qam-panel .deck-shelves-bare-row > .deck-shelves-action-btn {
        flex: 1 1 0;
        min-width: 0;
      }
      .deck-shelves-divider {
        margin-inline: var(--ds-pad-row, 16px);
        border-top: 1px solid var(--ds-border-strong, rgba(255, 255, 255, 0.1));
      }
      .deck-shelves-qam-sidecar .deck-shelves-divider {
        margin-inline-end: 60px;
      }

      .deck-shelves-qam-panel .deck-shelves-shelf-list {
        padding: 0;
      }
      .deck-shelves-qam-panel .deck-shelves-empty {
        padding: var(--ds-gap-md, 8px) var(--ds-pad-row, 16px);
        color: var(--ds-text-faint, rgba(255, 255, 255, 0.45));
      }
      .deck-shelves-qam-panel .deck-shelves-shelf-list .${gamepadDialogClasses.Field} {
        overflow: hidden;
      }
      .deck-shelves-qam-panel .deck-shelves-shelf-list .${gamepadDialogClasses.Field} > div {
        overflow: hidden;
        min-width: 0;
      }
      .deck-shelves-qam-panel .deck-shelves-shelf-list .${gamepadDialogClasses.FieldChildrenInner} {
        overflow: hidden;
        min-width: 0;
        flex-wrap: nowrap !important;
      }
      .deck-shelves-qam-panel .deck-shelves-shelf-list .${gamepadDialogClasses.FieldLabel} {
        overflow: hidden;
        min-width: 0;
        flex: 1 1 0;
      }
      .deck-shelves-qam-panel .ds-grab-target {
        flex: 1 1 auto;
        width: 100%;
        max-width: 100%;
        min-width: 0;
        overflow: hidden;
      }

      .deck-shelves-qam-panel .deck-shelves-nameplate {
        display: flex;
        align-items: center;
        flex: 1 1 auto;
        min-width: 0;
        overflow: hidden;
      }
      .deck-shelves-qam-panel .deck-shelves-hidden-icon {
        margin-right: 8px;
        flex-shrink: 0;
        display: inline-flex;
        align-items: center;
        opacity: 0.85;
      }
      .deck-shelves-qam-panel .deck-shelves-nameplate-text {
        white-space: nowrap;
        min-width: 0;
        max-width: 100%;
        overflow: hidden;
        text-overflow: ellipsis;
        line-height: 1.3;
        flex: 1 1 0;
      }
      .deck-shelves-qam-panel .deck-shelves-hidden {
        opacity: 0.56;
      }

      .deck-shelves-qam-panel .ds-collapsible-row,
      .deck-shelves-settings-page .ds-collapsible-row {
        display: flex;
        align-items: center;
        min-height: 40px;
        box-sizing: border-box;
        transition: background 0.1s;
      }
      .deck-shelves-qam-panel .ds-collapsible-row.gpfocuswithin,
      .deck-shelves-qam-panel .ds-collapsible-row:focus-within,
      .deck-shelves-settings-page .ds-collapsible-row.gpfocuswithin,
      .deck-shelves-settings-page .ds-collapsible-row:focus-within {
        background: rgba(255, 255, 255, 0.1);
        outline: none;
      }
      .deck-shelves-qam-panel .ds-collapsible-header,
      .deck-shelves-settings-page .ds-collapsible-header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        padding: 8px 16px;
        cursor: pointer;
        font-weight: 600;
        font-size: 12px;
        text-transform: uppercase;
        letter-spacing: 0.5px;
        color: var(--ds-text-dim, #b8bcbf);
        user-select: none;
        width: 100%;
        box-sizing: border-box;
        border-radius: 0;
      }
      .deck-shelves-qam-panel .ds-collapsible-badge,
      .deck-shelves-settings-page .ds-collapsible-badge {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        background: var(--ds-surface-hi, rgba(255,255,255,0.14));
        border-radius: var(--ds-radius-lg, 8px);
        padding: 1px 7px;
        font-size: 10px;
        font-weight: 700;
        margin-right: 4px;
        color: #fff;
      }
      .deck-shelves-qam-panel .ds-collapsible-box {
        margin-top: 8px;
      }
      .deck-shelves-settings-page .ds-collapsible-box {
        background: var(--ds-surface, rgba(255,255,255,0.04));
        border: 1px solid var(--ds-border, rgba(255,255,255,0.08));
        border-radius: ${themedRadius('10px')};
        overflow: hidden;
        margin-bottom: 12px;
      }
      .deck-shelves-qam-panel .ds-collapsible-content {
        padding: 2px 0 10px;
      }
      .deck-shelves-settings-page .ds-collapsible-content {
        padding: 10px 14px 12px;
      }

      .deck-shelves-settings-page .${gamepadDialogClasses.Field}:has([role="checkbox"]) {
        background: var(--ds-surface, rgba(255, 255, 255, 0.04)) !important;
        border: 1px solid var(--ds-border, rgba(255, 255, 255, 0.06));
        border-radius: var(--ds-radius-md, 6px);
      }
      .deck-shelves-settings-page .${gamepadDialogClasses.Field}:has([role="checkbox"]).${gamepadDialogClasses.WithBottomSeparatorStandard}::after {
        display: none;
      }
      .deck-shelves-info-page .${gamepadDialogClasses.Field} {
        background: transparent !important;
      }

      .ds-settings-section {
        display: flex;
        flex-direction: column;
        gap: var(--ds-gap-md, 8px);
        padding: 12px 14px;
        margin-bottom: var(--ds-gap-md, 8px);
        border-radius: var(--ds-radius-lg, 8px);
        background: var(--ds-surface, rgba(255, 255, 255, 0.04));
        border: 1px solid var(--ds-border, rgba(255, 255, 255, 0.06));
      }
      .ds-settings-section__header {
        display: flex;
        align-items: flex-start;
        gap: var(--ds-gap-lg, 12px);
      }
      .ds-settings-section__heading { flex: 1; min-width: 0; }
      .ds-settings-section__title {
        font-weight: 600;
        font-size: 14px;
        color: var(--ds-text, #fff);
      }
      .ds-settings-section__desc {
        font-size: 12px;
        color: var(--ds-text-dim, rgba(255, 255, 255, 0.65));
        margin-top: 4px;
        line-height: 1.35;
      }
      .ds-settings-section__trailing { flex-shrink: 0; display: inline-flex; align-items: center; gap: var(--ds-gap-sm, 6px); }
      .ds-settings-section__body { display: flex; flex-direction: column; gap: var(--ds-gap-md, 8px); }

      .ds-log-row.gpfocus,
      .ds-log-row:focus,
      .ds-log-row:focus-within,
      .ds-log-row[data-cs-gpfocused="true"] {
        background: var(--ds-surface-hi, rgba(255,255,255,0.10)) !important;
        outline: none;
      }

      .ds-settings-section__header {
        display: flex;
        align-items: flex-start;
        gap: 12px;
      }
      .ds-settings-section__heading { flex: 1; min-width: 0; }
      .ds-settings-section__title {
        font-weight: 600;
        font-size: 14px;
        color: #fff;
      }
      .ds-settings-section__desc {
        font-size: 12px;
        opacity: 0.65;
        margin-top: 4px;
        line-height: 1.35;
      }
      .ds-settings-section__trailing { flex-shrink: 0; display: inline-flex; align-items: center; gap: 6px; }
      .ds-settings-section__body { display: flex; flex-direction: column; gap: 8px; }

      .deck-shelves-qam-panel .deck-shelves-qam-sidecar-row.gpfocus,
      .deck-shelves-qam-panel .deck-shelves-qam-sidecar-row:focus {
        background: rgba(255, 255, 255, 0.1);
        outline: none;
      }

      .deck-shelves-qam-sidecar {
        position: fixed;
        left: 348px;
        top: 14px;
        width: 503px;
        height: 440px;
        background: transparent;
        border-left: 1px solid rgba(255, 255, 255, 0.06);
        padding: 0;
        z-index: 5;
        box-sizing: border-box;
      }
      :has(> [data-ds-sidecar-menu]) {
        overflow: visible !important;
        transform: none !important;
      }
      .ModalOverlayBackground:has(~ .ModalOverlayContent [data-ds-sidecar-menu]) {
        backdrop-filter: none !important;
        background: transparent !important;
      }
      [data-ds-sidecar-list="1"] .ModalOverlayBackground {
        backdrop-filter: none !important;
        background: transparent !important;
      }
      .ds-sidecar-title {
        position: absolute;
        top: 0;
        left: 0;
        right: 0;
        height: 40px;
        padding: 4px 16px 4px 10px;
        display: flex;
        align-items: center;
        gap: 8px;
        font-weight: 700;
        font-size: 18px;
        color: #ffffff;
        letter-spacing: 0.3px;
        background: transparent;
        border-bottom: 1px solid rgba(255, 255, 255, 0.06);
        box-sizing: border-box;
        z-index: 2;
      }
      .ds-sidecar-tabs {
        display: flex;
        align-items: center;
        gap: 4px;
        flex: 1 1 auto;
        min-width: 0;
      }
      .ds-sidecar-tab {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        height: 34px;
        padding: 0 12px;
        border-radius: 17px;
        font-size: 12px;
        font-weight: 700;
        letter-spacing: 0.5px;
        text-transform: uppercase;
        color: #dcdedf;
        background: transparent;
      }
      .ds-sidecar-tab[data-active="1"] {
        color: #ffffff;
        background: rgba(255, 255, 255, 0.15);
      }
      .ds-sidecar-back {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        width: 36px;
        height: 32px;
        flex: 0 0 auto;
        border-radius: var(--ds-radius-sm, 4px);
        background: rgba(255, 255, 255, 0.08);
        color: #ffffff;
        cursor: pointer;
        user-select: none;
      }
      .ds-sidecar-back.gpfocus,
      .ds-sidecar-back:focus,
      .ds-sidecar-back:focus-within {
        background: rgba(255, 255, 255, 0.20);
        outline: 2px solid rgba(255, 255, 255, 0.45);
        outline-offset: -2px;
      }
      .ds-sidecar-body {
        position: absolute;
        top: 40px;
        left: 0;
        right: 0;
        bottom: 16px;
        overflow-y: auto;
        padding: 16px;
        box-sizing: border-box;
      }

      .ds-hide-row {
        display: flex;
        align-items: center;
        width: 100%;
        gap: 8px;
        padding-right: 8px;
        box-sizing: border-box;
        position: relative;
      }
      .ds-hide-row > :first-child {
        flex: 1 1 auto;
        min-width: 0;
      }
      .ds-hide-row .${gamepadDialogClasses.WithBottomSeparatorStandard}::after {
        display: none;
      }
      .ds-hide-row::after {
        content: '';
        position: absolute;
        left: 16px;
        right: 60px;
        bottom: 0;
        height: 1px;
        background: rgba(255, 255, 255, 0.06);
        pointer-events: none;
      }
      .ds-eye-btn {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        width: 44px;
        height: 36px;
        min-width: 44px;
        flex: 0 0 auto;
        border-radius: var(--ds-radius-md, 6px);
        background: rgba(255, 255, 255, 0.04);
        color: var(--ds-text-dim, #b8bcbf);
        cursor: pointer;
        user-select: none;
      }
      .ds-eye-btn.gpfocus,
      .ds-eye-btn:focus,
      .ds-eye-btn:focus-within {
        background: rgba(255, 255, 255, 0.20);
        color: #ffffff;
        outline: 2px solid rgba(255, 255, 255, 0.45);
        outline-offset: -2px;
      }
      .ds-eye-btn[data-ds-eye-state="hidden"] {
        opacity: 0.55;
      }
      .ds-eye-btn-section {
        margin: 4px 8px 4px 0;
      }
      ${themed ? THEMED_BUTTONS : ''}
    `}</style>
  )
}
