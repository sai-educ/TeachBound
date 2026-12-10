// src/canvas/readouts.js
//
// The arithmetic behind the small readouts that float on the board (see
// BoardReadouts.js): how much of the board is on screen, and how fast the page
// is painting. Pure, so it can be tested without a browser.

/** How long the frame counter averages over before it shows a new number. */
export const FPS_SAMPLE_MS = 500;

const MS_PER_SECOND = 1000;

/**
 * The size of the part of the board on screen, in board units — the pixels it
 * would cover at 100% zoom. `width` and `height` are the board area's size on
 * screen and `scale` is the zoom. Null until the board has been measured.
 */
export const getVisibleBoardSize = ({ width, height, scale }) => {
  if (!(width > 0) || !(height > 0) || !(scale > 0)) return null;
  return { width: Math.round(width / scale), height: Math.round(height / scale) };
};

export const formatBoardSize = (size) => (size ? `${size.width} × ${size.height}` : '');

/** A sampling window that has not seen a frame yet. */
export const EMPTY_FPS_WINDOW = Object.freeze({ startedAt: null, frames: 0 });

/**
 * Advances a sampling window by one animation frame at time `now` (ms).
 * Returns the window to carry into the next frame and, once the window has run
 * for FPS_SAMPLE_MS, the frames per second it averaged — otherwise `fps` is
 * null. The frame that closes one window opens the next, so no time is lost
 * between readings.
 */
export const sampleFrame = (fpsWindow, now) => {
  if (fpsWindow.startedAt === null) {
    return { fpsWindow: { startedAt: now, frames: 0 }, fps: null };
  }

  const frames = fpsWindow.frames + 1;
  const elapsed = now - fpsWindow.startedAt;
  if (elapsed < FPS_SAMPLE_MS) {
    return { fpsWindow: { startedAt: fpsWindow.startedAt, frames }, fps: null };
  }

  return {
    fpsWindow: { startedAt: now, frames: 0 },
    fps: Math.round((frames * MS_PER_SECOND) / elapsed)
  };
};
