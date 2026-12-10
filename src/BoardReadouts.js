// src/BoardReadouts.js
//
// Two small readouts that float above the zoom controls: how much of the board
// is on screen, and how fast the page is painting. Each is switched on in
// Settings. They are ordinary DOM on top of the board, so they never appear in
// an exported image or a printout.

import React, { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import { EMPTY_FPS_WINDOW, formatBoardSize, getVisibleBoardSize, sampleFrame } from './canvas/readouts';
import './BoardReadouts.css';

const PLACEHOLDER = '–';

/**
 * Width × height of the visible board area, in board units (pixels at 100%
 * zoom). The view lives in refs, so this follows it through `subscribe` and
 * re-renders only when the text it shows changes — panning costs nothing.
 */
const SizeReadout = ({ subscribe, getViewport }) => {
  const getLabel = useCallback(() => formatBoardSize(getVisibleBoardSize(getViewport())), [getViewport]);
  const label = useSyncExternalStore(subscribe, getLabel);

  return (
    <span className="board-readout">
      <span className="visually-hidden">Visible board area: </span>
      {label || PLACEHOLDER}
    </span>
  );
};

/**
 * Frames per second of the page. It counts its own animation frames, which
 * only happens while it is on screen, and shows a new average about twice a
 * second rather than re-rendering on every frame.
 */
const FpsReadout = () => {
  const [fps, setFps] = useState(null);

  useEffect(() => {
    let fpsWindow = EMPTY_FPS_WINDOW;
    let frameId = null;

    const countFrame = (now) => {
      const step = sampleFrame(fpsWindow, now);
      fpsWindow = step.fpsWindow;
      if (step.fps !== null) setFps(step.fps);
      frameId = requestAnimationFrame(countFrame);
    };

    // A hidden tab stops painting. Starting again when it comes back keeps the
    // time away from being counted as one very slow frame.
    const startOver = () => {
      fpsWindow = EMPTY_FPS_WINDOW;
    };

    frameId = requestAnimationFrame(countFrame);
    document.addEventListener('visibilitychange', startOver);
    return () => {
      cancelAnimationFrame(frameId);
      document.removeEventListener('visibilitychange', startOver);
    };
  }, []);

  return (
    <span className="board-readout">
      <span className="visually-hidden">Frames per second: </span>
      <span className="board-readout-fps">{fps === null ? PLACEHOLDER : fps}</span>
      <span className="board-readout-unit" aria-hidden="true">FPS</span>
    </span>
  );
};

const BoardReadouts = ({ isSizeVisible = false, isFpsVisible = false, subscribeToView, getViewport }) => {
  if (!isSizeVisible && !isFpsVisible) return null;

  return (
    <div className="board-readouts floating-pill" role="group" aria-label="Board readouts">
      {isSizeVisible && <SizeReadout subscribe={subscribeToView} getViewport={getViewport} />}
      {isSizeVisible && isFpsVisible && <span className="pill-divider" aria-hidden="true" />}
      {isFpsVisible && <FpsReadout />}
    </div>
  );
};

export default React.memo(BoardReadouts);
