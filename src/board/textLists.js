// src/board/textLists.js
//
// Bulleted and numbered lists are stored as ordinary text with a marker at the
// start of each line, so they export and copy exactly as they look.

const LIST_MARKER = /^\s*(?:[-*•]\s+|\d+\.\s+)/;
const NUMBER_MARKER = /^\s*(\d+)\.\s/;
const BULLET = '• ';

export const stripListMarker = (line) => line.replace(LIST_MARKER, '');

/** Re-mark every line of `text` for the given list type. */
export const formatTextForList = (text, listType) => {
  const lines = (text || '').split('\n').map(stripListMarker);
  if (listType === 'bullet') return lines.map((line) => `${BULLET}${line}`).join('\n');
  if (listType === 'numbered') return lines.map((line, index) => `${index + 1}. ${line}`).join('\n');
  return lines.join('\n');
};

/** True when there is something other than list markers and spaces. */
export const hasMeaningfulText = (text) =>
  (text || '').split('\n').some((line) => stripListMarker(line).trim().length > 0);

/** What a brand-new piece of text starts with. */
export const listStarter = (listType) => {
  if (listType === 'bullet') return BULLET;
  if (listType === 'numbered') return '1. ';
  return '';
};

/** The marker for a line added after the caret. */
export const nextListMarker = (text, caretIndex, listType) => {
  if (listType === 'bullet') return BULLET;
  if (listType !== 'numbered') return '';

  const linesBefore = text.slice(0, caretIndex).split('\n');
  for (let index = linesBefore.length - 1; index >= 0; index -= 1) {
    const match = linesBefore[index].match(NUMBER_MARKER);
    if (match) return `${Number(match[1]) + 1}. `;
  }
  return '1. ';
};
