// src/features.js
//
// Single place to turn optional features on and off.

/**
 * Real-time multi-user collaboration (shared room codes, live cursors).
 *
 * Turned OFF: the board is single-user and everything is saved locally in the
 * browser. No WebSocket connection is attempted, the Share button is hidden,
 * and a `?room=` link is ignored.
 *
 * To turn it back on, set this to true and point REACT_APP_COLLAB_URL at a
 * deployed collaboration server (see worker/README.md). Nothing else needs to
 * change — the collaboration code is intact, just dormant.
 */
export const ENABLE_COLLABORATION = false;
