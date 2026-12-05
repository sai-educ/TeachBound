// src/ui/MenuItem.js
import React from 'react';

/** One row of a menu: an optional icon, a label with an optional hint, and something trailing. */
const MenuItem = ({ icon, label, hint, trailing, isSelected = false, isDanger = false, onClick, ...rest }) => (
  <button
    type="button"
    className={`menu-item ${isSelected ? 'is-selected' : ''} ${isDanger ? 'is-danger' : ''}`}
    onClick={onClick}
    {...rest}
  >
    {icon && <span className="menu-item-icon" aria-hidden="true">{icon}</span>}
    <span className="menu-item-body">
      <span>{label}</span>
      {hint && <span className="menu-item-hint">{hint}</span>}
    </span>
    {trailing && <span className="menu-item-trailing">{trailing}</span>}
  </button>
);

export default MenuItem;
