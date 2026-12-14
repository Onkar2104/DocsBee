const blockerMessages = {
  document_reference: 'An existing document uses this template version.',
  case_reference: 'An existing case uses this template version.',
  repository_content: 'This item contains protected repository content.',
  shared_file_reference: 'Another DocsBee record uses this Google Drive file.',
  incomplete_storage_metadata: 'DocsBee could not verify the Google Drive storage metadata.',
}

const cleanupErrors = {
  ...blockerMessages,
  drive_disconnected: 'Reconnect the storage owner’s Google Drive account.',
  drive_access_denied: 'The storage owner must reconnect Google Drive or review file permissions.',
  drive_account_mismatch: 'Reconnect the Google account originally used for this backup.',
  drive_rate_limited: 'Google Drive is limiting requests. Cleanup will retry automatically.',
  drive_timeout: 'Google Drive timed out. Cleanup will retry automatically.',
  drive_unavailable: 'Google Drive is temporarily unavailable. Cleanup will retry automatically.',
  drive_file_unavailable: 'Google Drive could not verify this file. The owner should check file access.',
  drive_deletion_unconfirmed: 'Google Drive could not confirm deletion. DocsBee has retained the item.',
  drive_file_shared: 'The backup is shared in Google Drive.',
  drive_identity_or_ownership_mismatch: 'DocsBee could not verify the file’s identity, ownership or deletion permission.',
  drive_checksum_mismatch: 'The Google Drive file does not match the stored backup checksum.',
  storage_metadata_changed: 'The backup information changed. DocsBee has retained the item.',
  trash_state_changed: 'The item’s Trash state changed. Refresh Trash to see the latest status.',
  database_finalize_failed: 'Google Drive deletion succeeded. DocsBee will retry removing the Trash record.',
  cleanup_internal_error: 'DocsBee paused cleanup after an internal error and will retry automatically.',
}

export function templateTrashState(item) {
  const cleanup = item.cleanup
  const blockers = (item.deletion_blockers ?? []).map(code => blockerMessages[code] ?? 'This item is protected.')
  const canRestore = item.can_restore !== false && cleanup?.can_restore !== false
  let cleanupMessage = ''
  if (cleanup?.status === 'failed') cleanupMessage = cleanupErrors[cleanup.error_code] ?? 'Cleanup failed. DocsBee has retained the item.'
  if (cleanup?.status === 'pending') cleanupMessage = canRestore
    ? 'Permanent deletion queued. You can restore this item before Drive cleanup starts.'
    : 'Permanent deletion queued.'
  if (cleanup?.status === 'processing') cleanupMessage = 'Google Drive cleanup is in progress. Restore will stay disabled until the cleanup is resolved.'
  return {
    blockers,
    cleanupMessage,
    canRestore,
    action: blockers.length ? null : cleanup ? (cleanup.can_retry ? 'retry' : null) : 'delete',
  }
}

export function trashActionNotice(label, permanent, status) {
  if (status === 202) return { text: 'Permanent deletion queued for “' + label + '”.', queued: true }
  return { text: '“' + label + '” was ' + (permanent ? 'permanently deleted.' : 'restored.'), queued: false }
}

export function availableTrashPage(page, totalPages) {
  return Math.min(page, Math.max(1, totalPages || 1))
}
