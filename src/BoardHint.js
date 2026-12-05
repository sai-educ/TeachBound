// src/BoardHint.js
import React from 'react';
import { APP_NAME, APP_TAGLINE } from './toolbar/toolConfig';

const HINTS = [
  { keys: ['P'], label: 'Pen' },
  { keys: ['N'], label: 'Sticky note' },
  { keys: ['T'], label: 'Text' },
  { keys: ['Space'], label: 'Hold and drag to move around' },
  { keys: ['?'], label: 'All shortcuts' }
];

/**
 * What an empty board says. It sits behind the pointer (no pointer events), so
 * the first stroke goes straight through it, and it disappears as soon as there
 * is anything on the board.
 */
const BoardHint = () => (
  <div className="board-hint" aria-hidden="true">
    {/* Only shown where the toolbar has no room for it (phones). */}
    <p className="board-hint-brand">{APP_NAME} — {APP_TAGLINE.charAt(0).toLowerCase() + APP_TAGLINE.slice(1)}</p>
    <p className="board-hint-title">Pick a tool and start drawing</p>
    <p className="board-hint-subtitle">Your board saves itself in this browser as you work.</p>
    <ul className="board-hint-keys">
      {HINTS.map((hint) => (
        <li key={hint.label}>
          {hint.keys.map((key) => <kbd key={key}>{key}</kbd>)}
          <span>{hint.label}</span>
        </li>
      ))}
    </ul>
  </div>
);

export default BoardHint;
