// src/toolbar/ToolOptions.js
//
// The second toolbar row. It is always present and always the same height, so
// picking a tool never resizes the board underneath. What it shows depends on
// what you are doing: the selected tool's settings, actions for whatever is
// selected, or a one-line hint.

import React from 'react';
import {
  List, ListOrdered, AlignLeft, CopyPlus, Copy, ClipboardPaste, Trash2, BringToFront, SendToBack,
  BoxSelect, CloudCheck, CloudOff, LoaderCircle, Group, Ungroup
} from 'lucide-react';
import {
  STROKE_COLORS, FILL_COLORS, STICKY_NOTE_COLORS, LINE_WIDTHS, FONT_SIZES, TEXT_LIST_TYPES,
  TOOL_OPTIONS, TOOL_HINTS
} from './toolConfig';
import { IS_TOUCH_FIRST } from '../ui/platform';

const LIST_ICONS = {
  none: <AlignLeft size={15} />,
  bullet: <List size={15} />,
  numbered: <ListOrdered size={15} />
};

const MAX_WIDTH_DOT = 18;
const MIN_WIDTH_DOT = 4;
const DEFAULT_CUSTOM_COLOR = '#0f766e';
const HEX_COLOR = /^#[0-9a-f]{6}$/i;

const isSameColor = (a, b) => String(a).toLowerCase() === String(b).toLowerCase();

const Swatch = ({ color, isSelected, groupLabel, onSelect }) => (
  <button
    type="button"
    className={`swatch ${isSelected ? 'is-selected' : ''} ${color.value === 'transparent' ? 'is-none' : ''}`}
    style={color.value === 'transparent' ? undefined : { '--swatch': color.value }}
    onClick={() => onSelect(color.value)}
    aria-label={`${groupLabel}: ${color.name}`}
    aria-pressed={isSelected}
    title={color.name}
  />
);

/** A colour picker for anything the fixed palette does not cover. */
const CustomSwatch = ({ value, isSelected, groupLabel, onSelect }) => (
  <label
    className={`swatch swatch-custom ${isSelected ? 'is-selected' : ''}`}
    style={isSelected ? { '--swatch': value } : undefined}
    title="Custom colour"
  >
    <span className="visually-hidden">{`${groupLabel}: custom colour`}</span>
    <input
      type="color"
      value={HEX_COLOR.test(value) ? value : DEFAULT_CUSTOM_COLOR}
      onChange={(event) => onSelect(event.target.value)}
    />
  </label>
);

const SwatchGroup = ({ label, colors, value, onSelect, allowCustom = false }) => {
  const isPreset = colors.some((color) => isSameColor(color.value, value));
  return (
    <div className="option-group" role="group" aria-label={label}>
      <span className="option-label">{label}</span>
      <div className="swatch-row">
        {colors.map((color) => (
          <Swatch
            key={color.value}
            color={color}
            groupLabel={label}
            isSelected={value !== null && isSameColor(color.value, value)}
            onSelect={onSelect}
          />
        ))}
        {allowCustom && (
          <CustomSwatch
            value={value || DEFAULT_CUSTOM_COLOR}
            groupLabel={label}
            isSelected={value !== null && !isPreset}
            onSelect={onSelect}
          />
        )}
      </div>
    </div>
  );
};

const WidthGroup = ({ label, value, onSelect }) => (
  <div className="option-group" role="group" aria-label={label}>
    <span className="option-label">{label}</span>
    <div className="chip-row">
      {LINE_WIDTHS.map((width) => {
        const dot = Math.max(MIN_WIDTH_DOT, Math.min(MAX_WIDTH_DOT, width.value));
        return (
          <button
            key={width.value}
            type="button"
            className={`chip chip-dot ${value === width.value ? 'is-selected' : ''}`}
            onClick={() => onSelect(width.value)}
            aria-label={`${label}: ${width.label}`}
            aria-pressed={value === width.value}
            title={width.label}
          >
            <span className="width-dot" style={{ width: dot, height: dot }} />
          </button>
        );
      })}
    </div>
  </div>
);

const FontSizeGroup = ({ value, onSelect }) => (
  <div className="option-group" role="group" aria-label="Text size">
    <span className="option-label">Size</span>
    <div className="chip-row">
      {FONT_SIZES.map((size) => (
        <button
          key={size.value}
          type="button"
          className={`chip ${value === size.value ? 'is-selected' : ''}`}
          onClick={() => onSelect(size.value)}
          aria-label={`Text size: ${size.label}`}
          aria-pressed={value === size.value}
          title={`${size.label} (${size.value}px)`}
        >
          {size.short}
        </button>
      ))}
    </div>
  </div>
);

const ListGroup = ({ value, onSelect }) => (
  <div className="option-group" role="group" aria-label="List style">
    <span className="option-label">List</span>
    <div className="chip-row">
      {TEXT_LIST_TYPES.map((type) => (
        <button
          key={type.id}
          type="button"
          className={`chip ${value === type.id ? 'is-selected' : ''}`}
          onClick={() => onSelect(type.id)}
          aria-label={type.label}
          aria-pressed={value === type.id}
          title={type.label}
        >
          {LIST_ICONS[type.id]}
        </button>
      ))}
    </div>
  </div>
);

const ActionChip = ({ icon, label, onClick, isDanger = false, title }) => (
  <button
    type="button"
    className={`chip chip-action ${isDanger ? 'is-danger' : ''}`}
    onClick={onClick}
    title={title || label}
  >
    {icon}
    <span>{label}</span>
  </button>
);

const SAVE_STATES = {
  saved: { icon: <CloudCheck size={15} />, text: 'Saved in this browser' },
  saving: { icon: <LoaderCircle size={15} className="spin" />, text: 'Saving…' },
  failed: { icon: <CloudOff size={15} />, text: 'Not saved — save a board file' }
};

const SaveStatus = ({ status }) => {
  const state = SAVE_STATES[status] || SAVE_STATES.saved;
  return (
    <div className={`save-status is-${status}`} role="status" aria-live="polite">
      {state.icon}
      <span>{state.text}</span>
    </div>
  );
};

const SelectionOptions = ({ selection, values, handlers }) => (
  <>
    <span className="option-count">
      {selection.canUngroup && !selection.canGroup ? `Group of ${selection.count}` : `${selection.count} selected`}
    </span>
    <div className="chip-row">
      <ActionChip icon={<CopyPlus size={15} />} label="Duplicate" onClick={handlers.onDuplicate} title="Duplicate (Ctrl/⌘ D)" />
      <ActionChip icon={<Copy size={15} />} label="Copy" onClick={handlers.onCopy} title="Copy (Ctrl/⌘ C)" />
      {selection.canGroup && (
        <ActionChip icon={<Group size={15} />} label="Group" onClick={handlers.onGroup} title="Group (Ctrl/⌘ G)" />
      )}
      {selection.canUngroup && (
        <ActionChip icon={<Ungroup size={15} />} label="Ungroup" onClick={handlers.onUngroup} title="Ungroup (Ctrl/⌘ Shift G)" />
      )}
      <ActionChip icon={<BringToFront size={15} />} label="To front" onClick={handlers.onBringToFront} title="Bring to front ( ] )" />
      <ActionChip icon={<SendToBack size={15} />} label="To back" onClick={handlers.onSendToBack} title="Send to back ( [ )" />
      <ActionChip icon={<Trash2 size={15} />} label="Delete" onClick={handlers.onDelete} isDanger title="Delete (Del)" />
    </div>
    {selection.hasInk && (
      <SwatchGroup label="Colour" colors={STROKE_COLORS} value={null} onSelect={handlers.onStrokeColorChange} allowCustom />
    )}
    {selection.hasFillable && (
      <SwatchGroup label="Fill" colors={FILL_COLORS} value={null} onSelect={handlers.onFillColorChange} />
    )}
    {selection.hasSticky && (
      <SwatchGroup label="Note" colors={STICKY_NOTE_COLORS} value={null} onSelect={handlers.onStickyNoteColorChange} />
    )}
    {selection.hasText && <FontSizeGroup value={values.selectionFontSize} onSelect={handlers.onFontSizeChange} />}
  </>
);

const EDITING_HINT = IS_TOUCH_FIRST
  ? 'Return starts a new line. Tap the board to finish.'
  : 'Enter finishes, Shift+Enter starts a new line, Esc cancels.';

const ToolOptions = ({ context, isEditing = false, values, selection, hasClipboard, saveStatus, handlers }) => {
  const options = TOOL_OPTIONS[context] || [];
  const hint = isEditing ? EDITING_HINT : TOOL_HINTS[context];
  const hasSelection = context === 'select' && selection.count > 0;
  const widthLabel = context === 'eraser' ? 'Size' : 'Width';

  return (
    <div className="options-row">
      <div className="options-scroll">
        {hasSelection && <SelectionOptions selection={selection} values={values} handlers={handlers} />}

        {!hasSelection && options.includes('stroke') && (
          <SwatchGroup
            label="Colour"
            colors={STROKE_COLORS}
            value={values.strokeColor}
            onSelect={handlers.onStrokeColorChange}
            allowCustom
          />
        )}
        {!hasSelection && options.includes('fill') && (
          <SwatchGroup label="Fill" colors={FILL_COLORS} value={values.fillColor} onSelect={handlers.onFillColorChange} />
        )}
        {!hasSelection && options.includes('noteColor') && (
          <SwatchGroup
            label="Note colour"
            colors={STICKY_NOTE_COLORS}
            value={values.stickyNoteColor}
            onSelect={handlers.onStickyNoteColorChange}
          />
        )}
        {!hasSelection && options.includes('width') && (
          <WidthGroup label={widthLabel} value={values.lineWidth} onSelect={handlers.onLineWidthChange} />
        )}
        {!hasSelection && options.includes('fontSize') && (
          <FontSizeGroup value={values.fontSize} onSelect={handlers.onFontSizeChange} />
        )}
        {!hasSelection && options.includes('list') && (
          <ListGroup value={values.textListType} onSelect={handlers.onTextListTypeChange} />
        )}

        {context === 'select' && !hasSelection && (
          <div className="chip-row">
            <ActionChip icon={<BoxSelect size={15} />} label="Select all" onClick={handlers.onSelectAll} title="Select all (Ctrl/⌘ A)" />
            {hasClipboard && (
              <ActionChip icon={<ClipboardPaste size={15} />} label="Paste" onClick={handlers.onPaste} title="Paste (Ctrl/⌘ V)" />
            )}
          </div>
        )}

        {!hasSelection && hint && <p className="option-hint">{hint}</p>}
      </div>
      <SaveStatus status={saveStatus} />
    </div>
  );
};

export default React.memo(ToolOptions);
