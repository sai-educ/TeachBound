// src/PageBar.js
import React from 'react';
import { ChevronLeft, ChevronRight, Plus, CopyPlus, Trash2 } from 'lucide-react';
import './PageBar.css';

/**
 * Page navigation, floating at the bottom-left of the board. A board is a
 * stack of pages, each with its own contents and its own undo history — one
 * per problem, per group, or per part of a lesson.
 */
const PageBar = ({ pageIndex, pageCount, isLocked = false, onPrevious, onNext, onAdd, onDuplicate, onDelete }) => (
  <nav className="page-bar floating-pill" aria-label="Pages">
    <button
      type="button"
      className="pill-button"
      onClick={onPrevious}
      disabled={isLocked || pageIndex === 0}
      aria-label="Previous page"
      title="Previous page (Page Up)"
    >
      <ChevronLeft size={16} />
    </button>
    <span className="page-readout" aria-live="polite">
      Page {pageIndex + 1} <span className="page-readout-total">of {pageCount}</span>
    </span>
    <button
      type="button"
      className="pill-button"
      onClick={onNext}
      disabled={isLocked || pageIndex >= pageCount - 1}
      aria-label="Next page"
      title="Next page (Page Down)"
    >
      <ChevronRight size={16} />
    </button>
    <span className="pill-divider" aria-hidden="true" />
    <button type="button" className="pill-button" onClick={onAdd} disabled={isLocked} aria-label="Add a page" title="Add a page">
      <Plus size={16} />
    </button>
    <button type="button" className="pill-button" onClick={onDuplicate} disabled={isLocked} aria-label="Duplicate this page" title="Duplicate this page">
      <CopyPlus size={15} />
    </button>
    <button
      type="button"
      className="pill-button"
      onClick={onDelete}
      disabled={isLocked || pageCount <= 1}
      aria-label="Delete this page"
      title="Delete this page"
    >
      <Trash2 size={15} />
    </button>
  </nav>
);

export default React.memo(PageBar);
