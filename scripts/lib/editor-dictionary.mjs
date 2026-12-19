// Editor wording for the staging flow (Caret `dictionary` overrides, en UI).
//
// In this project "Publish" means exactly one thing: the site goes live. Caret's
// own publish only sends to STAGING (scripts/publish-hook.mjs), so every Caret
// message that says "publish / visitors see it" is reworded to "staging".
// Placeholders like {changes}, {count}, {names}, {done}, {date} are kept.
// Keys = CaretCMS 0.7.2 message keys (verified against its message tables).
export const editorDictionary = {
  // ── on-page toolbar ──
  'editor.toolbar.publish': 'Send to staging',
  'editor.toolbar.publishChanges': 'Send {changes} to staging',
  'editor.toolbar.publishCount': 'Send {count} to staging',
  'editor.toolbar.publishConfirmOne': 'Send 1 change to staging? It will not go live.',
  'editor.toolbar.publishConfirmOther': 'Send {count} changes to staging? They will not go live.',
  'editor.toolbar.publishTitle': 'Send your drafts to the staging site — going live is a separate step',
  'editor.toolbar.publishTitleStatic':
    'Send your drafts to the staging site. Going live is the separate “Publish · go live” step',
  'editor.toolbar.publishing': 'Sending to staging…',
  'editor.toolbar.published': 'On staging',
  'editor.toolbar.publishedAfterReload': 'Sent {changes} to staging',
  'editor.toolbar.publishAndSignOut': 'Send to staging and sign out',
  'editor.toolbar.publishFailed': 'Staging failed',
  'editor.toolbar.publishFailedCopy':
    'Staging could not finish. Some content may already be on staging. Retry “Send to staging” to recover.',
  'editor.toolbar.publishUnconfirmed': 'Staging didn’t finish: {changes} still waiting. Try again.',
  'editor.toolbar.discardNeedsRecovery': 'Some drafts need staging recovery. Retry “Send to staging” before discarding.',
  'editor.toolbar.publishCopy': 'This sends {changes} to staging. Nothing goes live.',
  'editor.toolbar.publishCopyStaticOne':
    'This sends {changes} to staging. Going live is the separate “Publish · go live” step.',
  'editor.toolbar.publishCopyStaticOther':
    'This sends {changes} to staging. Going live is the separate “Publish · go live” step.',
  'editor.toolbar.updateRequestedCopy': 'Staging update requested. Live is unchanged.',
  'editor.toolbar.hintStatic':
    'Your changes are a draft. “Send to staging” puts them on the staging site; “Publish · go live” is the separate step.',
  'editor.toolbar.hintPublished': 'Everything is on staging. Your next change starts as a draft.',
  'editor.toolbar.changesOne': '1 change not on staging yet',
  'editor.toolbar.changesOther': '{count} changes not on staging yet',
  'editor.toolbar.unpublishedTitle': 'Changes not on staging yet',
  'editor.toolbar.signOutKeepOne':
    'You have 1 change that isn’t on staging yet. Send it to staging now, keep the draft for your next sign-in, or discard it.',
  'editor.toolbar.signOutKeepOther':
    'You have {count} changes that aren’t on staging yet. Send them to staging now, keep the drafts for your next sign-in, or discard them.',
  'editor.toolbar.signOutLoseOne':
    'You have 1 change that isn’t on staging yet. Drafts from this session can’t be reopened after signing out, so send it to staging, discard, or cancel.',
  'editor.toolbar.signOutLoseOther':
    'You have {count} changes that aren’t on staging yet. Drafts from this session can’t be reopened after signing out, so send them to staging, discard, or cancel.',

  // ── on-page toasts ──
  'editor.publish.nowOne': 'Staged {changes}. Not live yet — “Publish · go live” is the next step.',
  'editor.publish.nowOther': 'Staged {changes}. Not live yet — “Publish · go live” is the next step.',
  'editor.publish.siteUpdating': 'The staging site is updating',
  'editor.publish.notUpdated': 'Staged, but the staging site was not updated',
  'editor.publish.unfinished': 'Staging didn’t finish',
  'editor.publish.failed': '{names} couldn’t be sent to staging. Your drafts are kept. Try again.',
  'editor.publish.failedPartial': '{names} couldn’t be sent to staging ({done}). Your drafts are kept. Try again.',
  'editor.publish.notPublished': 'Not on staging',
  'editor.publish.conflictOne':
    '{names} changed on the site since you started editing, so it wasn’t sent to staging. Your draft is kept: copy your edits, reload the page, and make them again.',
  'editor.publish.conflictOther':
    '{names} changed on the site since you started editing, so they weren’t sent to staging. Your drafts are kept: copy your edits, reload the page, and make them again.',
  'editor.publish.sameFieldOne':
    '{names} changed on the site in the same place you edited, so it wasn’t sent to staging. Choose which version to keep.',
  'editor.publish.sameFieldOther':
    '{names} changed on the site in the same places you edited, so they weren’t sent to staging. Choose which versions to keep.',
  'editor.publish.uncommittedOne': '{names} wasn’t sent to staging: its file has changes that aren’t committed to Git yet.',
  'editor.publish.uncommittedOther':
    '{names} weren’t sent to staging: their files have changes that aren’t committed to Git yet.',
  'editor.publish.rebuildFailed':
    'Saved for staging, but the staging site couldn’t start updating. Is the hook running? Start it with `pnpm dev:cms`.',
  'editor.publish.nothing': 'Nothing to send to staging',
  'editor.publish.updatingOne': 'Staged {changes}. The staging site is updating.',
  'editor.publish.updatingOther': 'Staged {changes}. The staging site is updating.',
  'editor.publish.nextUpdateOne': 'Staged {changes}. The staging site updates with the next staging run.',
  'editor.publish.nextUpdateOther': 'Staged {changes}. The staging site updates with the next staging run.',
  'editor.edit.draftSaved': 'Draft saved. Send it to staging when ready.',
  'editor.image.draftSaved': 'Image saved as a draft. Send it to staging when ready.',
  'editor.uncommitted.copy':
    '{names}: the content file was changed outside CaretCMS and those changes aren’t committed to Git. Sending to staging commits them together with yours.',
  'editor.uncommitted.publishAnyway': 'Send to staging anyway',
  'editor.changes.mine': 'Your change, not on staging yet',
  'editor.intro.draft':
    'Welcome. Everything outlined can be changed: click it and type, or click an image to replace it. Your changes stay a private draft until you press “Send to staging”.',
  'editor.conflict.keptMine': 'Your version is kept. Send it to staging to continue.',
  'editor.conflict.removedCopy':
    'This entry was deleted on the site after you edited it. Keep your draft to send it to staging again as a new entry, or drop your draft.',
  'editor.undoPublish.panel': 'Undo last send to staging',
  'editor.undoPublish.done': 'Undone. The content is back as it was before; send to staging again to update the staging site.',
  'editor.undoPublish.changed': 'This can’t be undone: the page changed since.',
  'editor.undoPublish.drafted':
    'This can’t be undone while you have newer changes to the same page. Send them to staging or discard them first.',
  'editor.undoPublish.text': 'That send to staging changed text in the page’s body. Restore it from History in the Studio.',
  'editor.undoPublish.unknown': 'This can’t be undone. Restore an earlier version from History in the Studio.',
  'editor.pageHistory.since': 'on staging since {date}',
  'editor.pageHistory.restored': 'The earlier version is now a draft. Send it to staging.',
  'editor.pageHistory.textPublishes': 'Its body text differs: restoring it puts it on staging at once.',

  // ── Studio ──
  'collection.draft': 'Not on staging',
  'entry.publish': 'Send to staging',
  'entry.publishing': 'Sending to staging…',
  'entry.deleteNotPublished': 'Deleted, not on staging yet',
  'entry.discardCopy': 'This entry goes back to what is on staging now, and your unpublished changes are removed.',
  'entry.draftChanges': '{count} changes not on staging yet',
  'entry.draftChangesOne': '1 change not on staging yet',
  'entry.newNotPublished': 'New, not on staging yet',
  'history.published': 'On staging',
  'home.allPublished': 'Everything is on staging',
  'home.notPublished': 'Not on staging yet',
  'home.publishAll': 'Send all to staging',
  'signOut.draftsTitle': 'Changes not on staging yet',
  'signOut.draftsCopyOne':
    'You have 1 change not on staging yet. Drafts from this session can’t be reopened after you sign out. Open the site to send it to staging first.',
  'signOut.draftsCopyOther':
    'You have {count} changes not on staging yet. Drafts from this session can’t be reopened after you sign out. Open the site to send them to staging first.',
  'signOut.openSite': 'Open site to send to staging',
};
