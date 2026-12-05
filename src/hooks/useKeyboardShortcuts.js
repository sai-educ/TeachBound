// src/hooks/useKeyboardShortcuts.js
import { useEffect, useRef } from 'react';
import { TOOL_BY_SHORTCUT, IMAGE_SHORTCUT } from '../toolbar/toolConfig';

const NUDGE_STEP = 1;
const NUDGE_BIG_STEP = 10;

const ARROWS = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1]
};

const isTypingTarget = (node) =>
  Boolean(node) && (['TEXTAREA', 'INPUT', 'SELECT'].includes(node.tagName) || node.isContentEditable);

/** Shortcuts that need Ctrl (or ⌘ on a Mac). Returns true when handled. */
const handleModifierKey = (event, key, actions) => {
  switch (key) {
    case 'z':
      if (event.shiftKey) actions.onRedo();
      else actions.onUndo();
      return true;
    case 'y':
      actions.onRedo();
      return true;
    case 'd':
      actions.onDuplicate();
      return true;
    case 'a':
      actions.onSelectAll();
      return true;
    case 's':
      actions.onSave();
      return true;
    case 'g':
      if (event.shiftKey) actions.onUngroup();
      else actions.onGroup();
      return true;
    default:
      // Copy, cut and paste are left to the browser's own clipboard events.
      return false;
  }
};

const handlePlainKey = (event, key, actions) => {
  if (ARROWS[event.key]) {
    const step = event.shiftKey ? NUDGE_BIG_STEP : NUDGE_STEP;
    const [dx, dy] = ARROWS[event.key];
    return actions.onNudge(dx * step, dy * step);
  }

  switch (event.key) {
    case 'Escape':
      actions.onEscape();
      return true;
    case 'Delete':
    case 'Backspace':
      actions.onDelete();
      return true;
    case 'PageUp':
      actions.onPreviousPage();
      return true;
    case 'PageDown':
      actions.onNextPage();
      return true;
    case '?':
      actions.onShowShortcuts();
      return true;
    case ']':
      actions.onBringToFront();
      return true;
    case '[':
      actions.onSendToBack();
      return true;
    case '+':
    case '=':
      actions.onZoomIn();
      return true;
    case '-':
    case '_':
      actions.onZoomOut();
      return true;
    case '0':
      actions.onZoomReset();
      return true;
    case '1':
      actions.onZoomFit();
      return true;
    default:
      break;
  }

  if (event.shiftKey) return false;
  if (key === IMAGE_SHORTCUT.toLowerCase()) {
    actions.onPickImage();
    return true;
  }
  if (TOOL_BY_SHORTCUT[key]) {
    actions.onSelectTool(TOOL_BY_SHORTCUT[key]);
    return true;
  }
  return false;
};

/**
 * Board-wide keyboard shortcuts. `actions` may be a new object on every render;
 * the single window listener always calls the latest one.
 */
export const useKeyboardShortcuts = (actions, { isDisabled = false } = {}) => {
  const actionsRef = useRef(actions);
  const isDisabledRef = useRef(isDisabled);

  useEffect(() => {
    actionsRef.current = actions;
    isDisabledRef.current = isDisabled;
  });

  useEffect(() => {
    const handleKeyDown = (event) => {
      if (isDisabledRef.current || event.defaultPrevented) return;
      // Typing into a field must never switch tools or delete the selection.
      if (isTypingTarget(event.target)) return;

      const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
      const hasModifier = event.metaKey || event.ctrlKey;
      if (event.altKey) return;

      const isHandled = hasModifier
        ? handleModifierKey(event, key, actionsRef.current)
        : handlePlainKey(event, key, actionsRef.current);
      if (isHandled) event.preventDefault();
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);
};
