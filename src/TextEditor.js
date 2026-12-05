// src/TextEditor.js
//
// The box you type into when adding text or writing on a sticky note. It is an
// ordinary <textarea> laid exactly over the spot on the board where the text
// will be painted — same font, same size, same line height, scaled with the
// zoom — so nothing shifts when you finish typing.

import React, { useEffect, useRef } from 'react';
import { TEXT_LINE_HEIGHT, domTextOffset, measureTextBlock } from './canvas/geometry';
import {
  STICKY_FONT_SIZE, STICKY_LINE_HEIGHT, STICKY_PADDING, STICKY_TEXT_COLOR
} from './canvas/renderElements';
import { listStarter, nextListMarker } from './board/textLists';
import './TextEditor.css';

const MIN_TEXT_EDITOR_WIDTH = 140;

const textBoxStyle = (draft) => {
  const lineHeight = draft.fontSize * TEXT_LINE_HEIGHT;
  const { width, height } = measureTextBlock({ text: draft.text, fontSize: draft.fontSize });
  return {
    offset: domTextOffset(draft.fontSize, lineHeight),
    style: {
      // Room for the caret and the next character before the box grows.
      width: Math.max(MIN_TEXT_EDITOR_WIDTH, width + draft.fontSize * 2),
      height: height + lineHeight * 0.25,
      color: draft.color,
      fontSize: draft.fontSize,
      lineHeight: `${lineHeight}px`
    }
  };
};

const stickyBoxStyle = (draft) => {
  const lineHeight = STICKY_FONT_SIZE * STICKY_LINE_HEIGHT;
  const leading = (lineHeight - STICKY_FONT_SIZE) / 2;
  const firstLine = STICKY_PADDING + leading + domTextOffset(STICKY_FONT_SIZE, lineHeight);
  return {
    offset: 0,
    style: {
      width: draft.width,
      height: draft.height,
      padding: `${Math.max(0, firstLine)}px ${STICKY_PADDING}px ${STICKY_PADDING}px`,
      color: STICKY_TEXT_COLOR,
      fontSize: STICKY_FONT_SIZE,
      lineHeight: `${lineHeight}px`
    }
  };
};

const TextEditor = ({ draft, position, scale, onChange, onCommit, onCancel }) => {
  const textareaRef = useRef(null);
  const isSticky = draft.kind === 'sticky';

  // Focus once per piece of text. Existing text is selected so typing replaces
  // it; new text (and a fresh list marker) gets the caret at the end.
  useEffect(() => {
    const textarea = textareaRef.current;
    if (!textarea) return;
    textarea.focus({ preventScroll: true });

    const isFresh = draft.isNew || draft.text === listStarter(draft.listType);
    if (isFresh) textarea.setSelectionRange(draft.text.length, draft.text.length);
    else textarea.select();
    // Deliberately keyed on the draft's identity only: re-running on every
    // keystroke would keep moving the caret.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draft.id]);

  const insertListLine = (textarea) => {
    const start = textarea.selectionStart;
    const marker = nextListMarker(draft.text, start, draft.listType);
    const nextText = `${draft.text.slice(0, start)}\n${marker}${draft.text.slice(textarea.selectionEnd)}`;
    const caret = start + 1 + marker.length;
    onChange(nextText);
    requestAnimationFrame(() => textareaRef.current?.setSelectionRange(caret, caret));
  };

  const handleKeyDown = (event) => {
    // Never let typing reach the board's own keyboard shortcuts.
    event.stopPropagation();
    // Enter during IME composition picks a candidate; it is not "finish".
    if (event.nativeEvent.isComposing) return;

    if (event.key === 'Escape') {
      event.preventDefault();
      onCancel();
      return;
    }
    if (event.key !== 'Enter') return;

    if (!event.shiftKey || event.metaKey || event.ctrlKey) {
      event.preventDefault();
      onCommit();
      return;
    }
    if (!isSticky && draft.listType && draft.listType !== 'none') {
      event.preventDefault();
      insertListLine(event.target);
    }
  };

  const { offset, style } = isSticky ? stickyBoxStyle(draft) : textBoxStyle(draft);

  return (
    <textarea
      ref={textareaRef}
      className={`board-text-editor ${isSticky ? 'is-sticky' : 'is-text'}`}
      style={{
        ...style,
        left: position.x,
        top: position.y,
        transform: `scale(${scale}) translateY(${offset}px)`
      }}
      value={draft.text}
      onChange={(event) => onChange(event.target.value)}
      onKeyDown={handleKeyDown}
      onBlur={onCommit}
      onPointerDown={(event) => event.stopPropagation()}
      placeholder={isSticky ? 'Type a note' : 'Type here'}
      aria-label={isSticky ? 'Sticky note text' : 'Text'}
      spellCheck={false}
      autoCapitalize="sentences"
      autoComplete="off"
    />
  );
};

export default TextEditor;
