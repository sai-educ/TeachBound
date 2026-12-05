// src/hooks/useReloadNotices.js
//
// What people are told about reloading or closing the page.
//
// The board is saved in the browser as it changes, so a reload does not lose
// it. What a reload does lose is narrower: the undo history, text that is still
// being typed, and — only if saving has failed — whatever was drawn since the
// last successful save. This hook says so at the three moments it matters:
//
//   1. Before leaving, the browser is asked to confirm. Browsers show their own
//      fixed wording there and do not let a page change it.
//   2. If the person then chooses to stay, the page explains in its own words
//      what that reload would have cost.
//   3. After a reload, a short message confirms the board came back.

import { useEffect, useRef } from 'react';
import { getPageElements, hasUndoHistory } from '../board/boardReducer';

const STAY_NOTICE_DELAY_MS = 250;
const NOTICE_DURATION_MS = 9000;
const RESTORED_DURATION_MS = 7000;

const STAY_NOTICES = {
  unsaved: {
    tone: 'error',
    text: 'This board has stopped saving in this browser, so reloading would lose your recent work. '
      + 'Use File → Save as a board file first.'
  },
  typing: {
    tone: 'info',
    text: 'Reloading would lose the text you are typing — press Enter to finish it first. '
      + 'The rest of your board is saved in this browser.'
  },
  history: {
    tone: 'info',
    text: 'Your board is saved in this browser and comes back after a reload. '
      + 'Reloading only clears your undo history.'
  }
};

/** What a reload would lose right now, most serious first; null when nothing. */
export const getLeaveReason = ({ saveStatus, isTyping, hasHistory }) => {
  if (saveStatus === 'failed') return 'unsaved';
  if (isTyping) return 'typing';
  if (hasHistory) return 'history';
  return null;
};

const wasReloaded = () => {
  try {
    return performance.getEntriesByType?.('navigation')?.[0]?.type === 'reload';
  } catch {
    // Without navigation timing the gentler wording is used.
    return false;
  }
};

export const useReloadNotices = ({ board, isTyping, saveStatus, showToast }) => {
  const reason = getLeaveReason({ saveStatus, isTyping, hasHistory: hasUndoHistory(board) });

  const latestRef = useRef({ reason, showToast });
  useEffect(() => {
    latestRef.current = { reason, showToast };
  });

  // The listener is only attached while there is something to lose: a page with
  // a `beforeunload` listener cannot be kept in the browser's back/forward cache.
  const isArmed = reason !== null;
  useEffect(() => {
    if (!isArmed) return undefined;

    const handleBeforeUnload = (event) => {
      event.preventDefault();
      // Some browsers only show the confirmation when this is set as well.
      event.returnValue = '';
      // Timers are frozen while the browser's confirmation is open, so if this
      // one ever runs, the person chose to stay.
      setTimeout(() => {
        const latest = latestRef.current;
        const notice = STAY_NOTICES[latest.reason];
        if (notice) latest.showToast(notice.text, { tone: notice.tone, duration: NOTICE_DURATION_MS });
      }, STAY_NOTICE_DELAY_MS);
    };

    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [isArmed]);

  // Once, when the page opens with a board already on it.
  const hasGreetedRef = useRef(false);
  const initialBoardRef = useRef(board);
  useEffect(() => {
    if (hasGreetedRef.current) return;
    hasGreetedRef.current = true;

    const hasContent = initialBoardRef.current.pages.some((page) => getPageElements(page).length > 0);
    if (!hasContent) return;

    showToast(
      wasReloaded()
        ? 'Your board was restored from this browser. Undo history starts fresh after a reload.'
        : 'Welcome back — your board was restored from this browser.',
      { tone: 'success', duration: RESTORED_DURATION_MS }
    );
  }, [showToast]);
};
