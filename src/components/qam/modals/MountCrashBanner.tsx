import { Focusable, DialogButton, showModal } from '../../../runtime/host/decky'
import type { SettingsController } from '../../../features/settings/controller'
import { resetMountFailed } from '../../../runtime/homePatch'
import { getUserDownloadsDir } from '../../../core/userPaths'
import { ExportAndClearModal } from './ExportAndClearModal'
import { confirmAction } from './ConfirmActionModal'
import { openBugReport } from '../../../core/issueReport'
import { openSnapshotPicker } from './RestoreSnapshotModal'

export function MountCrashBanner({ controller, error, onDismiss }: { controller: SettingsController; error: string | null; onDismiss: () => void }) {
  const { t } = controller
  const openExportAndClear = () => {
    let handle: any = null
    const close = () => {
      try {
        if (typeof handle === 'function') return handle()
        if (handle?.Close) return handle.Close()
        if (handle?.closeModal) return handle.closeModal()
      } catch {}
    }
    handle = showModal(<ExportAndClearModal closeModal={close} controller={controller} folderPath={getUserDownloadsDir()} />)
  }
  const reportIssue = () => confirmAction({
    title: t('report_issue_title'),
    body: t('report_issue_desc'),
    okText: t('confirm_continue'),
    cancelText: t('cancel'),
    toggleLabel: t('report_issue_hardware'),
    toggleDesc: t('report_issue_hardware_desc'),
    toggleDefault: false,
    onConfirm: (includeHardware) => { void openBugReport({ includeHardware, error }) },
  })
  return (
    <div style={{ margin: '8px 16px', padding: '12px 14px', background: 'rgba(248,113,113,0.08)', border: '1px solid rgba(248,113,113,0.35)', borderRadius: 'var(--ds-radius-md, 6px)' }}>
      <div style={{ fontWeight: 700, fontSize: 14, marginBottom: 6, color: 'var(--ds-danger, #f87171)' }}>{t('mount_crash_title')}</div>
      <div style={{ fontSize: 12, color: 'var(--ds-text-dim, rgba(255,255,255,0.75))', lineHeight: 1.4, marginBottom: 12 }}>{t('mount_crash_banner_desc')}</div>
      {error ? <div style={{ fontSize: 11, opacity: 0.6, marginBottom: 12, wordBreak: 'break-word' }}>{error.substring(0, 140)}</div> : null}
      <Focusable style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <DialogButton
          onClick={() => { resetMountFailed(); onDismiss(); }}
          onOKButton={() => { resetMountFailed(); onDismiss(); }}
          style={{ width: '100%', minWidth: 0, padding: '10px 8px' }}
        >{t('mount_crash_reset')}</DialogButton>
        <DialogButton
          onClick={openSnapshotPicker}
          onOKButton={openSnapshotPicker}
          style={{ width: '100%', minWidth: 0, padding: '10px 8px' }}
        >{t('snapshot_recovery_button')}</DialogButton>
        <DialogButton
          onClick={openExportAndClear}
          onOKButton={openExportAndClear}
          style={{ width: '100%', minWidth: 0, padding: '10px 8px' }}
        >{t('mount_crash_export_and_reset')}</DialogButton>
        <DialogButton
          onClick={reportIssue}
          onOKButton={reportIssue}
          style={{ width: '100%', minWidth: 0, padding: '10px 8px' }}
        >{t('mount_crash_report')}</DialogButton>
      </Focusable>
    </div>
  )
}
