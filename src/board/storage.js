// src/board/storage.js
//
// Everything that crosses the boundary between the app and stored data: the
// browser's localStorage auto-save and board files the user opens from disk.
// Both are untrusted input, so both go through the same sanitiser.

import { createPage, getPageElements } from './boardReducer';

const STORAGE_KEY = 'teachbound-canvas-data';
const STORAGE_VERSION = 2;
const BOARD_FILE_APP = 'teachbound';
const MAX_TEXT_LENGTH = 20000;
const MAX_PAGES = 200;
const DEFAULT_LINE_WIDTH = 5;
const DEFAULT_FONT_SIZE = 16;

const ELEMENT_TYPES = new Set([
  'stroke', 'sticky', 'text', 'rectangle', 'circle', 'triangle', 'line', 'arrow', 'image'
]);

const isFiniteNumber = (value) => typeof value === 'number' && Number.isFinite(value);
const isValidId = (value) => isFiniteNumber(value) || (typeof value === 'string' && value.length > 0);
const hasPosition = (raw) => isFiniteNumber(raw.x) && isFiniteNumber(raw.y);
const clipText = (value) => (typeof value === 'string' ? value.slice(0, MAX_TEXT_LENGTH) : '');

const sanitizePoint = (point) => {
  if (!point || !isFiniteNumber(point.x) || !isFiniteNumber(point.y)) return null;
  return isFiniteNumber(point.p)
    ? { x: point.x, y: point.y, p: point.p }
    : { x: point.x, y: point.y };
};

const sanitizeStroke = (raw) => {
  const path = Array.isArray(raw.path) ? raw.path.map(sanitizePoint).filter(Boolean) : [];
  if (path.length === 0) return null;
  return {
    ...raw,
    path,
    lineWidth: isFiniteNumber(raw.lineWidth) && raw.lineWidth > 0 ? raw.lineWidth : DEFAULT_LINE_WIDTH
  };
};

const sanitizeImage = (raw) => {
  const isDataImage = typeof raw.imageData === 'string' && raw.imageData.startsWith('data:image/');
  const hasSize = isFiniteNumber(raw.width) && isFiniteNumber(raw.height) && raw.width > 0 && raw.height > 0;
  // Only inline images are accepted: a remote URL in a board file would make
  // the browser fetch it the moment the file is opened.
  if (!hasPosition(raw) || !isDataImage || !hasSize) return null;
  return { ...raw, rotation: isFiniteNumber(raw.rotation) ? raw.rotation : 0 };
};

const SANITIZERS = {
  stroke: sanitizeStroke,
  image: sanitizeImage,
  sticky: (raw) => (hasPosition(raw) ? { ...raw, text: clipText(raw.text) } : null),
  text: (raw) =>
    hasPosition(raw)
      ? {
        ...raw,
        text: clipText(raw.text),
        fontSize: isFiniteNumber(raw.fontSize) && raw.fontSize > 0 ? raw.fontSize : DEFAULT_FONT_SIZE
      }
      : null,
  rectangle: (raw) =>
    hasPosition(raw) && isFiniteNumber(raw.width) && isFiniteNumber(raw.height) ? raw : null,
  circle: (raw) => (hasPosition(raw) && isFiniteNumber(raw.radius) && raw.radius >= 0 ? raw : null),
  triangle: (raw) => (hasPosition(raw) && isFiniteNumber(raw.endX) && isFiniteNumber(raw.endY) ? raw : null),
  line: (raw) => (hasPosition(raw) && isFiniteNumber(raw.endX) && isFiniteNumber(raw.endY) ? raw : null),
  arrow: (raw) => (hasPosition(raw) && isFiniteNumber(raw.endX) && isFiniteNumber(raw.endY) ? raw : null)
};

/** A group id that is not a usable id is dropped; the element itself is kept. */
const withValidGroup = (element) => {
  if (element.groupId === undefined || isValidId(element.groupId)) return element;
  const { groupId, ...rest } = element;
  return rest;
};

/** Keep only well-formed elements; anything malformed is dropped, not repaired. */
export const sanitizeElements = (rawElements) => {
  if (!Array.isArray(rawElements)) return [];
  return rawElements
    .filter((raw) => raw && typeof raw === 'object' && ELEMENT_TYPES.has(raw.type) && isValidId(raw.id))
    .map((raw) => SANITIZERS[raw.type](raw))
    .filter(Boolean)
    .map(withValidGroup);
};

const pagesFromRaw = (rawPages) => {
  if (!Array.isArray(rawPages)) return [];
  return rawPages
    .slice(0, MAX_PAGES)
    .filter((raw) => raw && typeof raw === 'object')
    .map((raw) => createPage(sanitizeElements(raw.elements)));
};

/** Boards saved before pages existed stored a single undo history. */
const pagesFromLegacy = (data) => {
  if (!Array.isArray(data.history) || data.history.length === 0) return [];
  const step = Number.isInteger(data.historyStep) ? data.historyStep : data.history.length - 1;
  const safeStep = Math.max(0, Math.min(step, data.history.length - 1));
  return [createPage(sanitizeElements(data.history[safeStep]))];
};

/** Read the auto-saved board, or null when there is nothing usable. */
export const loadBoard = () => {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (!saved) return null;

    const data = JSON.parse(saved);
    if (!data || typeof data !== 'object') return null;

    const pages = Array.isArray(data.pages) ? pagesFromRaw(data.pages) : pagesFromLegacy(data);
    if (pages.length === 0) return null;

    const pageIndex = Number.isInteger(data.pageIndex)
      ? Math.max(0, Math.min(data.pageIndex, pages.length - 1))
      : 0;
    return { pages, pageIndex };
  } catch (error) {
    console.error('Could not read the saved board:', error);
    return null;
  }
};

const toStoredPages = (board) =>
  board.pages.map((page) => ({ id: page.id, elements: getPageElements(page) }));

/**
 * Auto-save the board. Only the current contents of each page are stored — not
 * the undo history, which would multiply the size of every image by the number
 * of steps and blow through the browser's storage quota.
 */
export const saveBoard = (board) => {
  try {
    const payload = {
      version: STORAGE_VERSION,
      pageIndex: board.pageIndex,
      pages: toStoredPages(board),
      timestamp: Date.now()
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    return { ok: true };
  } catch (error) {
    const isQuota = error?.name === 'QuotaExceededError' || error?.code === 22;
    console.error('Could not save the board:', error);
    // The previous save is deliberately left in place: an older copy of the
    // board is better than none.
    return { ok: false, reason: isQuota ? 'quota' : 'error' };
  }
};

export const clearSavedBoard = () => {
  try {
    localStorage.removeItem(STORAGE_KEY);
    return true;
  } catch (error) {
    console.error('Could not clear the saved board:', error);
    return false;
  }
};

/** Serialise the whole board (every page) as a portable file. */
export const serializeBoardFile = (board, background) =>
  JSON.stringify({
    app: BOARD_FILE_APP,
    version: STORAGE_VERSION,
    background,
    pages: toStoredPages(board)
  });

/**
 * Parse a board file chosen by the user.
 * @throws {Error} with a message fit to show the user when the file is not a board.
 */
export const parseBoardFile = (text) => {
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error('That file is not a Teach Bound board.');
  }

  if (!data || typeof data !== 'object' || data.app !== BOARD_FILE_APP) {
    throw new Error('That file is not a Teach Bound board.');
  }

  const pages = pagesFromRaw(data.pages);
  if (pages.length === 0) throw new Error('That board file has no pages in it.');

  return {
    pages,
    background: typeof data.background === 'string' ? data.background : null
  };
};

/** Hand a generated file to the browser's download flow. */
export const downloadBlob = (blob, filename) => {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  // Revoking immediately can cancel the download in Safari.
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};
