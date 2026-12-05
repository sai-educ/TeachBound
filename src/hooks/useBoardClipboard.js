// src/hooks/useBoardClipboard.js
import { useCallback, useEffect, useRef, useState } from 'react';
import { isImageFile } from '../board/imageImport';
import { PASTE_OFFSET, pickByIds, cloneElements, textOfElements } from '../board/elementOps';
import { getElementBounds, unionBounds, translateElement } from '../canvas/geometry';

const isTypingTarget = (node) =>
  Boolean(node) && (['TEXTAREA', 'INPUT', 'SELECT'].includes(node.tagName) || node.isContentEditable);

const normalizeNewlines = (text) => (text || '').replace(/\r\n/g, '\n');

const isBoardPoint = (value) => Boolean(value) && Number.isFinite(value.x) && Number.isFinite(value.y);

/** Shift copied elements so they are centred on `center`. */
const centerOn = (elements, center) => {
  const bounds = unionBounds(elements.map(getElementBounds).filter(Boolean));
  if (!bounds) return elements;
  const dx = center.x - (bounds.left + bounds.right) / 2;
  const dy = center.y - (bounds.top + bounds.bottom) / 2;
  return elements.map((element) => translateElement(element, dx, dy));
};

/**
 * Copy, cut, paste and duplicate for board elements.
 *
 * Copied elements are kept in memory, and a line of plain text is put on the
 * system clipboard alongside them. That text doubles as a fingerprint: if it
 * is still what the system clipboard holds at paste time, the elements are
 * pasted; if something else has been copied since — a picture, text from
 * another app — that is what gets pasted instead.
 */
export const useBoardClipboard = ({
  canvasRef, latestRef, onAdd, onDeleteSelection, onPasteImages, onPasteText, showToast
}) => {
  const clipboardRef = useRef(null);
  const [hasClipboard, setHasClipboard] = useState(false);

  // The callbacks may change between renders; the document listeners below are
  // attached once and always call the latest.
  const callbacksRef = useRef({});
  useEffect(() => {
    callbacksRef.current = { onAdd, onDeleteSelection, onPasteImages, onPasteText, showToast };
  });

  const getSelected = useCallback(() => {
    const ids = canvasRef.current?.getSelectedIds() ?? [];
    return pickByIds(latestRef.current.elements, ids);
  }, [canvasRef, latestRef]);

  /** Remember the selection. Returns the fingerprint text, or null if nothing is selected. */
  const remember = useCallback(() => {
    const picked = getSelected();
    if (picked.length === 0) return null;

    const fingerprint = textOfElements(picked)
      || `Teach Bound: ${picked.length} ${picked.length === 1 ? 'item' : 'items'}`;
    clipboardRef.current = {
      elements: picked,
      fingerprint,
      pageId: latestRef.current.page.id,
      pasteCount: 0
    };
    setHasClipboard(true);
    return fingerprint;
  }, [getSelected, latestRef]);

  /**
   * Paste what was copied. With `at` (a board point, from the right-click
   * menu) the copies are centred there.
   */
  const pasteClipboard = useCallback(({ at } = {}) => {
    const clip = clipboardRef.current;
    if (!clip) return;

    if (isBoardPoint(at)) {
      callbacksRef.current.onAdd(cloneElements(centerOn(clip.elements, at), 0));
      return;
    }

    const pasteCount = clip.pasteCount + 1;
    clipboardRef.current = { ...clip, pasteCount };

    // On the page they came from, copies step away from the original so each
    // paste is visible. Anywhere else they land in the middle of the view.
    const isSamePage = clip.pageId === latestRef.current.page.id;
    const center = canvasRef.current?.getViewCenter();
    const copies = isSamePage || !center
      ? cloneElements(clip.elements, PASTE_OFFSET * pasteCount)
      : cloneElements(centerOn(clip.elements, center), 0);
    callbacksRef.current.onAdd(copies);
  }, [canvasRef, latestRef]);

  /** Copy from a button or menu: there is no clipboard event to write to, so use the async API. */
  const rememberAndShare = useCallback(() => {
    const fingerprint = remember();
    if (fingerprint === null) return false;
    navigator.clipboard?.writeText?.(fingerprint).catch(() => {
      // Without clipboard permission the in-memory copy still works.
    });
    return true;
  }, [remember]);

  const copySelection = useCallback(() => {
    if (rememberAndShare()) callbacksRef.current.showToast('Copied', { tone: 'success', duration: 1600 });
  }, [rememberAndShare]);

  const cutSelection = useCallback(() => {
    if (rememberAndShare()) callbacksRef.current.onDeleteSelection();
  }, [rememberAndShare]);

  const duplicateSelection = useCallback(() => {
    const picked = getSelected();
    if (picked.length > 0) callbacksRef.current.onAdd(cloneElements(picked));
  }, [getSelected]);

  useEffect(() => {
    const writeSelection = (event) => {
      if (isTypingTarget(event.target)) return false;
      const fingerprint = remember();
      if (fingerprint === null) return false;
      event.clipboardData?.setData('text/plain', fingerprint);
      event.preventDefault();
      return true;
    };

    const handleCopy = (event) => {
      writeSelection(event);
    };

    const handleCut = (event) => {
      if (writeSelection(event)) callbacksRef.current.onDeleteSelection();
    };

    const handlePaste = (event) => {
      if (isTypingTarget(event.target)) return;

      const images = Array.from(event.clipboardData?.files || []).filter(isImageFile);
      if (images.length > 0) {
        event.preventDefault();
        callbacksRef.current.onPasteImages(images);
        return;
      }

      const text = normalizeNewlines(event.clipboardData?.getData('text/plain'));
      const clip = clipboardRef.current;
      if (clip && (!text || text === normalizeNewlines(clip.fingerprint))) {
        event.preventDefault();
        pasteClipboard();
        return;
      }
      if (text.trim()) {
        event.preventDefault();
        callbacksRef.current.onPasteText(text);
      }
    };

    document.addEventListener('copy', handleCopy);
    document.addEventListener('cut', handleCut);
    document.addEventListener('paste', handlePaste);
    return () => {
      document.removeEventListener('copy', handleCopy);
      document.removeEventListener('cut', handleCut);
      document.removeEventListener('paste', handlePaste);
    };
  }, [remember, pasteClipboard]);

  return { hasClipboard, copySelection, cutSelection, pasteClipboard, duplicateSelection };
};
