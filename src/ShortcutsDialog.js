// src/ShortcutsDialog.js
import React, { useEffect, useRef } from 'react';
import { X, ExternalLink } from 'lucide-react';
import { MAIN_TOOLS, SHAPE_TOOLS, IMAGE_SHORTCUT, HELP_URL } from './toolbar/toolConfig';
import './ui/ui.css';
import './ShortcutsDialog.css';

const MOD = 'Ctrl/⌘';

const SECTIONS = [
  {
    title: 'Tools',
    rows: [
      ...MAIN_TOOLS.map((tool) => ({ keys: [tool.shortcut], label: tool.label })),
      ...SHAPE_TOOLS.map((tool) => ({ keys: [tool.shortcut], label: tool.label })),
      { keys: [IMAGE_SHORTCUT], label: 'Add image' }
    ]
  },
  {
    title: 'Editing',
    rows: [
      { keys: [MOD, 'Z'], label: 'Undo' },
      { keys: [MOD, 'Shift', 'Z'], label: 'Redo' },
      { keys: [MOD, 'C'], label: 'Copy' },
      { keys: [MOD, 'X'], label: 'Cut' },
      { keys: [MOD, 'V'], label: 'Paste (also images and text from other apps)' },
      { keys: [MOD, 'D'], label: 'Duplicate' },
      { keys: [MOD, 'A'], label: 'Select everything' },
      { keys: [MOD, 'G'], label: 'Group the selection' },
      { keys: [MOD, 'Shift', 'G'], label: 'Ungroup' },
      { keys: ['Right-click'], label: 'Menu for whatever is under the pointer' },
      { keys: ['Del'], label: 'Delete selection' },
      { keys: ['←', '↑', '↓', '→'], label: 'Nudge selection (Shift for bigger steps)' },
      { keys: [']'], label: 'Bring to front' },
      { keys: ['['], label: 'Send to back' },
      { keys: ['Shift'], label: 'Hold while drawing or resizing to keep proportions' },
      { keys: ['Alt'], label: 'Hold while dragging to ignore the grid' },
      { keys: ['Esc'], label: 'Deselect, or cancel what you are typing' }
    ]
  },
  {
    title: 'View and pages',
    rows: [
      { keys: ['Space'], label: 'Hold and drag to move around the board' },
      { keys: ['+'], label: 'Zoom in' },
      { keys: ['−'], label: 'Zoom out' },
      { keys: ['0'], label: 'Back to 100%' },
      { keys: ['1'], label: 'Fit everything on screen' },
      { keys: ['Page Up'], label: 'Previous page' },
      { keys: ['Page Down'], label: 'Next page' },
      { keys: [MOD, 'S'], label: 'Save now' },
      { keys: ['?'], label: 'Show this sheet' }
    ]
  }
];

const ShortcutsDialog = ({ isOpen, onClose }) => {
  const closeButtonRef = useRef(null);

  useEffect(() => {
    if (!isOpen) return undefined;
    const previouslyFocused = document.activeElement;
    closeButtonRef.current?.focus();

    const handleKeyDown = (event) => {
      if (event.key !== 'Escape') return;
      event.stopPropagation();
      onClose();
    };
    document.addEventListener('keydown', handleKeyDown, true);
    return () => {
      document.removeEventListener('keydown', handleKeyDown, true);
      previouslyFocused?.focus?.();
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div className="dialog-backdrop" onPointerDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <div className="dialog" role="dialog" aria-modal="true" aria-labelledby="shortcuts-title">
        <div className="dialog-header">
          <h2 className="dialog-title" id="shortcuts-title">Keyboard shortcuts</h2>
          <button ref={closeButtonRef} type="button" className="dialog-close" onClick={onClose} aria-label="Close">
            <X size={18} />
          </button>
        </div>
        <div className="dialog-body shortcuts-grid">
          {SECTIONS.map((section) => (
            <section key={section.title} className="shortcuts-section">
              <h3>{section.title}</h3>
              <dl>
                {section.rows.map((row) => (
                  <div key={row.label} className="shortcut-row">
                    <dt>{row.keys.map((key) => <kbd key={key}>{key}</kbd>)}</dt>
                    <dd>{row.label}</dd>
                  </div>
                ))}
              </dl>
            </section>
          ))}
        </div>
        <div className="dialog-footer">
          <span>Step-by-step guides live in the project README.</span>
          <a href={HELP_URL} target="_blank" rel="noopener noreferrer" className="dialog-link">
            Open the help guide <ExternalLink size={14} />
          </a>
        </div>
      </div>
    </div>
  );
};

export default ShortcutsDialog;
