// src/board/elementOps.js
//
// Pure operations on a page's element list. Every function returns new arrays
// and objects; nothing here ever changes its input, which is what keeps undo
// history intact.

import { SHAPE_TYPES, translateElement } from '../canvas/geometry';
import { createElementId } from './elementId';
import { detachGroups, describeGrouping } from './groups';

export const PASTE_OFFSET = 24;

const FILLABLE_TYPES = ['rectangle', 'circle', 'triangle'];

const isInk = (element) =>
  (element.type === 'stroke' && !element.isEraser) || element.type === 'text' || SHAPE_TYPES.includes(element.type);

export const pickByIds = (elements, ids) => {
  const idSet = new Set(ids);
  return elements.filter((element) => idSet.has(element.id));
};

export const removeByIds = (elements, ids) => {
  const idSet = new Set(ids);
  return elements.filter((element) => !idSet.has(element.id));
};

/**
 * Fresh copies with new ids, shifted so they do not hide the originals. A
 * copied group stays a group, but one of its own.
 */
export const cloneElements = (elements, offset = PASTE_OFFSET) =>
  detachGroups(
    elements.map((element) => ({ ...translateElement(element, offset, offset), id: createElementId() }))
  );

export const nudgeElements = (elements, ids, dx, dy) => {
  const idSet = new Set(ids);
  return elements.map((element) => (idSet.has(element.id) ? translateElement(element, dx, dy) : element));
};

/** Move the chosen elements above everything else, keeping their own order. */
export const bringToFront = (elements, ids) => {
  const idSet = new Set(ids);
  return [
    ...elements.filter((element) => !idSet.has(element.id)),
    ...elements.filter((element) => idSet.has(element.id))
  ];
};

export const sendToBack = (elements, ids) => {
  const idSet = new Set(ids);
  return [
    ...elements.filter((element) => idSet.has(element.id)),
    ...elements.filter((element) => !idSet.has(element.id))
  ];
};

const updateWhere = (elements, ids, change) => {
  const idSet = new Set(ids);
  return elements.map((element) => {
    if (!idSet.has(element.id)) return element;
    const patch = change(element);
    return patch ? { ...element, ...patch } : element;
  });
};

/** Recolour the ink of the chosen elements: strokes, shape outlines and text. */
export const setInkColor = (elements, ids, color) =>
  updateWhere(elements, ids, (element) => {
    if (!isInk(element)) return null;
    return SHAPE_TYPES.includes(element.type) ? { strokeColor: color } : { color };
  });

export const setFillColor = (elements, ids, fillColor) =>
  updateWhere(elements, ids, (element) => (FILLABLE_TYPES.includes(element.type) ? { fillColor } : null));

export const setNoteColor = (elements, ids, backgroundColor) =>
  updateWhere(elements, ids, (element) => (element.type === 'sticky' ? { backgroundColor } : null));

export const setFontSize = (elements, ids, fontSize) =>
  updateWhere(elements, ids, (element) => (element.type === 'text' ? { fontSize } : null));

/** What a selection contains, so the toolbar offers only actions that apply. */
export const describeSelection = (elements, ids) => {
  const selected = pickByIds(elements, ids);
  const texts = selected.filter((element) => element.type === 'text');
  const sizes = new Set(texts.map((element) => element.fontSize));
  return {
    count: selected.length,
    hasInk: selected.some(isInk),
    hasFillable: selected.some((element) => FILLABLE_TYPES.includes(element.type)),
    hasSticky: selected.some((element) => element.type === 'sticky'),
    hasText: texts.length > 0,
    // Only meaningful when every selected text shares one size.
    fontSize: sizes.size === 1 ? texts[0].fontSize : null,
    ...describeGrouping(elements, ids)
  };
};

/** Plain text of the chosen elements, for the system clipboard. */
export const textOfElements = (elements) =>
  elements
    .filter((element) => (element.type === 'text' || element.type === 'sticky') && element.text)
    .map((element) => element.text)
    .join('\n');
