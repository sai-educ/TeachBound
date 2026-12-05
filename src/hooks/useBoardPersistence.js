// src/hooks/useBoardPersistence.js
import { useCallback, useEffect, useRef, useState } from 'react';
import { saveBoard } from '../board/storage';

const SAVE_DELAY_MS = 500;

/**
 * Auto-save the board to this browser a moment after it stops changing.
 *
 * Saving is debounced because serialising a board with images is not free and
 * a drawing session changes the board many times a second. Anything still
 * pending is written immediately when the tab is hidden or closed.
 *
 * @returns {{ saveStatus: 'saved'|'saving'|'failed', saveNow: () => boolean }}
 */
export const useBoardPersistence = (board, { onSaveFailed } = {}) => {
  const [saveStatus, setSaveStatus] = useState('saved');
  const boardRef = useRef(board);
  const savedBoardRef = useRef(board);
  const timerRef = useRef(null);
  const hasReportedFailureRef = useRef(false);
  const onSaveFailedRef = useRef(onSaveFailed);

  useEffect(() => {
    onSaveFailedRef.current = onSaveFailed;
  });

  const saveNow = useCallback(() => {
    clearTimeout(timerRef.current);
    timerRef.current = null;

    const current = boardRef.current;
    const result = saveBoard(current);
    if (result.ok) {
      savedBoardRef.current = current;
      hasReportedFailureRef.current = false;
      setSaveStatus('saved');
      return true;
    }

    setSaveStatus('failed');
    // Say so once, not on every stroke that follows.
    if (!hasReportedFailureRef.current) {
      hasReportedFailureRef.current = true;
      onSaveFailedRef.current?.(result.reason);
    }
    return false;
  }, []);

  useEffect(() => {
    boardRef.current = board;
    if (board === savedBoardRef.current) return undefined;

    setSaveStatus((status) => (status === 'failed' ? status : 'saving'));
    clearTimeout(timerRef.current);
    timerRef.current = setTimeout(saveNow, SAVE_DELAY_MS);
    return undefined;
  }, [board, saveNow]);

  useEffect(() => {
    const flush = () => {
      if (boardRef.current !== savedBoardRef.current) saveNow();
    };
    const handleVisibility = () => {
      if (document.visibilityState === 'hidden') flush();
    };

    window.addEventListener('pagehide', flush);
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      window.removeEventListener('pagehide', flush);
      document.removeEventListener('visibilitychange', handleVisibility);
      flush();
    };
  }, [saveNow]);

  return { saveStatus, saveNow };
};
