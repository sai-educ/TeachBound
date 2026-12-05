// src/ZoomControls.js
import React from 'react';
import { Minus, Plus, Maximize } from 'lucide-react';

/** Floating zoom buttons in the corner of the board. */
const ZoomControls = ({ zoomPercent, canZoomIn, canZoomOut, onZoomIn, onZoomOut, onReset, onFit }) => (
  <div className="zoom-controls floating-pill" role="group" aria-label="Zoom">
    <button
      type="button"
      className="pill-button"
      onClick={onZoomOut}
      disabled={!canZoomOut}
      aria-label="Zoom out"
      title="Zoom out (−)"
    >
      <Minus size={16} />
    </button>
    <button
      type="button"
      className="pill-button pill-readout"
      onClick={onReset}
      aria-label={`Zoom ${zoomPercent} percent. Reset to 100 percent`}
      title="Reset to 100% (0)"
    >
      {zoomPercent}%
    </button>
    <button
      type="button"
      className="pill-button"
      onClick={onZoomIn}
      disabled={!canZoomIn}
      aria-label="Zoom in"
      title="Zoom in (+)"
    >
      <Plus size={16} />
    </button>
    <span className="pill-divider" aria-hidden="true" />
    <button
      type="button"
      className="pill-button"
      onClick={onFit}
      aria-label="Fit everything on screen"
      title="Fit everything on screen (1)"
    >
      <Maximize size={15} />
    </button>
  </div>
);

export default React.memo(ZoomControls);
