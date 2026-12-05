// src/ui/ContextMenu.js
import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import './ui.css';

const VIEWPORT_MARGIN = 8;
const ITEM_SELECTOR = '.menu-item:not(:disabled), .swatch';
const NAVIGATION_KEYS = ['ArrowDown', 'ArrowUp', 'Home', 'End'];

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

/**
 * Where the menu goes: down and to the right of the pointer, flipped to the
 * other side of it wherever that would run off the edge of the window.
 */
const placeAt = (point, panel) => {
  const width = panel.offsetWidth;
  const height = panel.offsetHeight;
  const maxLeft = Math.max(VIEWPORT_MARGIN, window.innerWidth - width - VIEWPORT_MARGIN);
  const maxTop = Math.max(VIEWPORT_MARGIN, window.innerHeight - height - VIEWPORT_MARGIN);
  const left = point.x + width > window.innerWidth - VIEWPORT_MARGIN ? point.x - width : point.x;
  const top = point.y + height > window.innerHeight - VIEWPORT_MARGIN ? point.y - height : point.y;
  return { left: clamp(left, VIEWPORT_MARGIN, maxLeft), top: clamp(top, VIEWPORT_MARGIN, maxTop) };
};

/**
 * A menu opened at a point on screen rather than from a button. `point` is in
 * window coordinates; `null` means closed. It closes itself on Escape, on a
 * click anywhere else, and whenever what it points at may have moved.
 */
const ContextMenu = ({ point, onClose, label, children }) => {
  const panelRef = useRef(null);
  const [placement, setPlacement] = useState(null);

  // Measured before the browser paints, so the menu never flashes in the
  // corner first. A new point (right-clicking somewhere else) re-places it.
  useLayoutEffect(() => {
    if (!point || !panelRef.current) {
      setPlacement(null);
      return;
    }
    setPlacement(placeAt(point, panelRef.current));
  }, [point]);

  // Takes the keyboard once it is visible (a hidden element cannot be focused),
  // so the arrow keys move through the menu.
  useEffect(() => {
    if (placement) panelRef.current?.focus({ preventScroll: true });
  }, [placement]);

  useEffect(() => {
    if (!point) return undefined;

    const moveFocus = (key) => {
      const items = Array.from(panelRef.current?.querySelectorAll(ITEM_SELECTOR) || []);
      if (items.length === 0) return;
      const current = items.indexOf(document.activeElement);
      const lastIndex = items.length - 1;
      const next = {
        ArrowDown: current >= lastIndex ? 0 : current + 1,
        ArrowUp: current <= 0 ? lastIndex : current - 1,
        Home: 0,
        End: lastIndex
      }[key];
      items[next].focus();
    };

    const closeUnlessInside = (event) => {
      if (!panelRef.current?.contains(event.target)) onClose();
    };
    const handleKeyDown = (event) => {
      // Nothing typed while the menu is open reaches the board's shortcuts.
      event.stopPropagation();
      if (event.key === 'Escape' || event.key === 'Tab') {
        event.preventDefault();
        onClose();
      } else if (NAVIGATION_KEYS.includes(event.key)) {
        event.preventDefault();
        moveFocus(event.key);
      }
    };

    document.addEventListener('pointerdown', closeUnlessInside, true);
    document.addEventListener('keydown', handleKeyDown, true);
    window.addEventListener('blur', onClose);
    window.addEventListener('resize', onClose);
    window.addEventListener('wheel', closeUnlessInside, { passive: true });
    return () => {
      document.removeEventListener('pointerdown', closeUnlessInside, true);
      document.removeEventListener('keydown', handleKeyDown, true);
      window.removeEventListener('blur', onClose);
      window.removeEventListener('resize', onClose);
      window.removeEventListener('wheel', closeUnlessInside);
    };
  }, [point, onClose]);

  if (!point) return null;

  return createPortal(
    <div
      ref={panelRef}
      className={`popover context-menu ${placement ? 'is-placed' : ''}`}
      role="menu"
      aria-label={label}
      tabIndex={-1}
      style={placement
        ? { top: placement.top, left: placement.left, maxHeight: `calc(100vh - ${VIEWPORT_MARGIN * 2}px)` }
        : { top: 0, left: 0, visibility: 'hidden' }}
      // The browser's own menu must not open on top of this one.
      onContextMenu={(event) => event.preventDefault()}
    >
      {children}
    </div>,
    document.body
  );
};

export default ContextMenu;
