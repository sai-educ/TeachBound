// src/ui/Popover.js
import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { keepFocusOnMouseDown } from './keepFocus';
import './ui.css';

const GAP = 8;
const VIEWPORT_MARGIN = 8;
const MIN_PANEL_HEIGHT = 160;
const FOCUSABLE = 'button:not(:disabled), a[href], input:not(:disabled), [tabindex]:not([tabindex="-1"])';

/**
 * A panel anchored below the button that opened it. It is rendered at the end
 * of <body> with fixed positioning, so it can never be clipped by a scrolling
 * toolbar or pushed off the edge of a small screen.
 */
const Popover = ({ isOpen, onClose, anchorRef, align = 'start', label, className = '', children }) => {
  const panelRef = useRef(null);
  const [position, setPosition] = useState(null);

  const place = useCallback(() => {
    const anchor = anchorRef.current;
    const panel = panelRef.current;
    if (!anchor || !panel) return;

    const anchorRect = anchor.getBoundingClientRect();
    const width = panel.offsetWidth;
    const preferredLeft = align === 'end' ? anchorRect.right - width : anchorRect.left;
    const maxLeft = Math.max(VIEWPORT_MARGIN, window.innerWidth - width - VIEWPORT_MARGIN);
    const top = anchorRect.bottom + GAP;
    const next = {
      top,
      left: Math.min(Math.max(VIEWPORT_MARGIN, preferredLeft), maxLeft),
      maxHeight: Math.max(MIN_PANEL_HEIGHT, window.innerHeight - top - VIEWPORT_MARGIN)
    };

    setPosition((current) => (
      current && current.top === next.top && current.left === next.left && current.maxHeight === next.maxHeight
        ? current
        : next
    ));
  }, [anchorRef, align]);

  // Re-measured after every render, not just on opening: a choice made inside
  // the panel can move the button it hangs from (switching the toolbar between
  // one row and two), and the panel has to follow it. This cannot loop: `place`
  // only stores a position that differs from the one already held.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useLayoutEffect(() => {
    if (isOpen) place();
    else setPosition(null);
  });

  useEffect(() => {
    if (!isOpen) return undefined;
    window.addEventListener('resize', place);
    return () => window.removeEventListener('resize', place);
  }, [isOpen, place]);

  useEffect(() => {
    if (!isOpen) return undefined;

    const handlePointerDown = (event) => {
      if (panelRef.current?.contains(event.target)) return;
      // The anchor toggles the popover itself; closing here as well would
      // reopen it on the same click.
      if (anchorRef.current?.contains(event.target)) return;
      onClose();
    };
    const handleKeyDown = (event) => {
      if (event.key !== 'Escape') return;
      event.stopPropagation();
      // Hand focus back to the button only if the keyboard had taken it into
      // the panel; a mouse user's focus was never moved in the first place.
      const hadFocusInside = panelRef.current?.contains(document.activeElement);
      onClose();
      if (hadFocusInside) anchorRef.current?.focus?.();
    };

    document.addEventListener('pointerdown', handlePointerDown, true);
    document.addEventListener('keydown', handleKeyDown, true);
    window.addEventListener('blur', onClose);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown, true);
      document.removeEventListener('keydown', handleKeyDown, true);
      window.removeEventListener('blur', onClose);
    };
  }, [isOpen, onClose, anchorRef]);

  // Opened from the keyboard: carry focus into the panel so arrow/tab keys
  // continue from there. A mouse click never focused the button to begin with.
  useEffect(() => {
    if (!isOpen || !position) return;
    if (document.activeElement !== anchorRef.current) return;
    panelRef.current?.querySelector(FOCUSABLE)?.focus();
    // Only when the panel first appears, not every time it is re-placed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, position === null]);

  if (!isOpen) return null;

  return createPortal(
    <div
      ref={panelRef}
      className={`popover ${position ? 'is-placed' : ''} ${className}`}
      role="dialog"
      aria-label={label}
      style={position
        ? { top: position.top, left: position.left, maxHeight: position.maxHeight }
        : { top: 0, left: 0, visibility: 'hidden' }}
      onMouseDown={keepFocusOnMouseDown}
    >
      {children}
    </div>,
    document.body
  );
};

export default Popover;
