// src/toolbar/ToolButton.js
import React, { forwardRef } from 'react';

/**
 * One toolbar button. It always renders both its icon and its label; the
 * toolbar's display mode (icons, icons + labels, labels) decides in CSS which
 * of the two is visible. That is what lets the setting apply to every button
 * instantly, without each one having to know about it.
 */
const ToolButton = forwardRef(({
  icon, label, short, shortcut, isActive = false, isMenu = false, isExpanded,
  href, className = '', onClick, disabled = false, ...rest
}, ref) => {
  const tip = shortcut ? `${label} (${shortcut})` : label;
  const classes = `tool-button ${isActive ? 'is-active' : ''} ${className}`;
  const content = (
    <>
      <span className="tool-button-icon" aria-hidden="true">{icon}</span>
      <span className="tool-button-label">{short || label}</span>
    </>
  );

  if (href) {
    return (
      <a
        ref={ref}
        className={classes}
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={label}
        data-tip={tip}
        {...rest}
      >
        {content}
      </a>
    );
  }

  return (
    <button
      ref={ref}
      type="button"
      className={classes}
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      aria-pressed={isMenu ? undefined : isActive}
      aria-haspopup={isMenu ? 'dialog' : undefined}
      aria-expanded={isMenu ? Boolean(isExpanded) : undefined}
      aria-keyshortcuts={shortcut && shortcut.length === 1 ? shortcut : undefined}
      data-tip={tip}
      {...rest}
    >
      {content}
    </button>
  );
});

ToolButton.displayName = 'ToolButton';

export default React.memo(ToolButton);
