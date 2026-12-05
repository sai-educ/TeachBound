// src/hooks/useCollabSync.js
import { useCallback, useEffect, useRef } from 'react';

const toSyncedMap = (elements) => new Map(elements.map((element) => [String(element.id), element]));

/**
 * Mirrors local edits into the shared room.
 *
 * Rather than every editing action remembering to announce itself, this
 * compares the page before and after each change: elements are immutable, so
 * any element whose object identity changed was edited, and any id that
 * disappeared was deleted. Undo, redo, paste and clear are covered for free.
 *
 * Returns a wrapper for updates arriving *from* the room, which records them
 * as already shared so they are not echoed straight back.
 */
export const useCollabSync = ({ elements, isActive, emitUpdate, emitDelete }) => {
  const syncedRef = useRef(null);

  const trackRemote = useCallback((updater) => (current) => {
    const next = updater(current);
    if (Array.isArray(next)) syncedRef.current = toSyncedMap(next);
    return next;
  }, []);

  useEffect(() => {
    if (!isActive) {
      syncedRef.current = null;
      return;
    }

    const next = toSyncedMap(elements);
    const synced = syncedRef.current;
    syncedRef.current = next;

    // On joining, what is already on the board is the baseline. The
    // collaboration hook seeds an empty room with it; a room that already has
    // content replaces it instead, so it is never pushed onto other people.
    if (!synced) return;

    next.forEach((element, key) => {
      if (synced.get(key) !== element) emitUpdate(element);
    });
    const removedKeys = Array.from(synced.keys()).filter((key) => !next.has(key));
    if (removedKeys.length > 0) emitDelete(removedKeys);
  }, [elements, isActive, emitUpdate, emitDelete]);

  return trackRemote;
};
