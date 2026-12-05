// src/board/elementId.js

const SEQUENCE_SLOTS = 1000;
let sequence = 0;

/**
 * A numeric id that is unique even when several elements are created inside
 * the same millisecond (pasting a group, duplicating a selection). A bare
 * `Date.now()` is not: two elements sharing an id move and delete together.
 */
export const createElementId = () => {
  sequence = (sequence + 1) % SEQUENCE_SLOTS;
  return Date.now() * SEQUENCE_SLOTS + sequence;
};
