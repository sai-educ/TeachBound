// src/roomCode.js
//
// Room codes get read aloud to a room full of students and typed by hand on
// iPads, so they are built from short, common, unambiguous words rather than a
// random hash. "brisk-otter-42" survives being said across a classroom;
// "k3f9a1" does not.

// Deliberately short, concrete and easy to spell. Nothing that sounds like
// another word on the list when spoken quickly.
const ADJECTIVES = [
  'brave', 'brisk', 'calm', 'clever', 'bright', 'eager', 'gentle', 'happy',
  'jolly', 'kind', 'lively', 'lucky', 'merry', 'neat', 'proud', 'quick',
  'quiet', 'sharp', 'smooth', 'sunny', 'swift', 'tidy', 'warm', 'wise'
];

const NOUNS = [
  'otter', 'panda', 'robin', 'tiger', 'zebra', 'koala', 'raven', 'finch',
  'moose', 'lemur', 'heron', 'bison', 'gecko', 'llama', 'crane', 'shark',
  'eagle', 'badger', 'walrus', 'falcon', 'turtle', 'rabbit', 'dolphin', 'beaver'
];

const MIN_SUFFIX = 10;
const MAX_SUFFIX = 99;
const ROOM_CODE_PATTERN = /^[a-z]+-[a-z]+-\d{2}$/;

/** Cryptographically strong when available, Math.random otherwise. */
const randomInt = (max) => {
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    const buffer = new Uint32Array(1);
    crypto.getRandomValues(buffer);
    return buffer[0] % max;
  }
  return Math.floor(Math.random() * max);
};

const pick = (list) => list[randomInt(list.length)];

/**
 * Generate a speakable room code, e.g. "swift-otter-42".
 * The keyspace is 24 * 24 * 90 = 51,840 — ample for concurrent classrooms and
 * small enough to stay memorable. Codes are not secrets; treat a board as
 * readable by anyone who has the code.
 */
export const generateRoomCode = () => {
  const suffix = MIN_SUFFIX + randomInt(MAX_SUFFIX - MIN_SUFFIX + 1);
  return `${pick(ADJECTIVES)}-${pick(NOUNS)}-${suffix}`;
};

/**
 * Accept what a person actually types: stray spaces, capitals, or spaces used
 * in place of hyphens.
 */
export const normalizeRoomCode = (raw) =>
  (raw || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');

export const isValidRoomCode = (raw) => {
  const normalized = normalizeRoomCode(raw);
  // Generated codes match the word pattern, but a hand-picked code (or a link
  // from an older session) just needs to be a safe, sane URL segment.
  return (
    ROOM_CODE_PATTERN.test(normalized) ||
    /^[a-z0-9-]{3,64}$/.test(normalized)
  );
};

export const isGeneratedRoomCode = (raw) =>
  ROOM_CODE_PATTERN.test(normalizeRoomCode(raw));
