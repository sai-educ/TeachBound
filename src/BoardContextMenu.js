// src/BoardContextMenu.js
//
// What right-clicking the board offers. Right-clicking something lists what can
// be done to it (or to the whole selection it is part of); right-clicking empty
// board lists what can be added there.

import React, { useMemo } from 'react';
import {
  Pencil, Scissors, Copy, ClipboardPaste, CopyPlus, Group, Ungroup, BringToFront, SendToBack, Trash2,
  Type, StickyNote, BoxSelect, Maximize
} from 'lucide-react';
import ContextMenu from './ui/ContextMenu';
import MenuItem from './ui/MenuItem';
import { MOD_KEY } from './ui/platform';
import { pickByIds, describeSelection } from './board/elementOps';
import { STROKE_COLORS, FILL_COLORS, STICKY_NOTE_COLORS } from './toolbar/toolConfig';

const ICON_SIZE = 16;

const KIND_LABELS = {
  stroke: 'Drawing',
  text: 'Text',
  sticky: 'Sticky note',
  image: 'Image',
  rectangle: 'Rectangle',
  circle: 'Circle',
  triangle: 'Triangle',
  line: 'Line',
  arrow: 'Arrow'
};

const isSameColor = (a, b) => String(a).toLowerCase() === String(b).toLowerCase();

const Keys = ({ keys }) => (
  <>
    {keys.map((key) => <kbd key={key}>{key}</kbd>)}
  </>
);

/** A name for what the menu is about to act on. */
const describeTarget = (picked) => {
  if (picked.length === 1) {
    const [element] = picked;
    if (element.type === 'stroke' && element.isHighlighter) return 'Highlight';
    return KIND_LABELS[element.type] || 'Item';
  }
  const groupIds = new Set(picked.map((element) => element.groupId));
  const isOneGroup = groupIds.size === 1 && !groupIds.has(undefined);
  return isOneGroup ? `Group of ${picked.length}` : `${picked.length} items`;
};

const SwatchRow = ({ label, colors, value, onSelect }) => (
  <div className="menu-swatches" role="group" aria-label={label}>
    <span className="menu-swatches-label">{label}</span>
    <div className="menu-swatches-row">
      {colors.map((color) => {
        const isSelected = value !== null && isSameColor(color.value, value);
        return (
          <button
            key={color.value}
            type="button"
            role="menuitemradio"
            aria-checked={isSelected}
            aria-label={`${label}: ${color.name}`}
            title={color.name}
            className={`swatch ${isSelected ? 'is-selected' : ''} ${color.value === 'transparent' ? 'is-none' : ''}`}
            style={color.value === 'transparent' ? undefined : { '--swatch': color.value }}
            onClick={() => onSelect(color.value)}
          />
        );
      })}
    </div>
  </div>
);

const SelectionItems = ({ picked, summary, hasClipboard, actions }) => {
  const single = picked.length === 1 ? picked[0] : null;
  const isEditable = Boolean(single) && (single.type === 'text' || single.type === 'sticky');
  const inkColor = single ? single.strokeColor || single.color || null : null;

  return (
    <>
      <p className="menu-heading">{describeTarget(picked)}</p>

      {isEditable && (
        <MenuItem
          role="menuitem"
          icon={<Pencil size={ICON_SIZE} />}
          label="Edit text"
          trailing="Double-click"
          onClick={() => actions.onEditText(single)}
        />
      )}

      {summary.hasSticky && (
        <SwatchRow
          label="Note colour"
          colors={STICKY_NOTE_COLORS}
          value={single ? single.backgroundColor || null : null}
          onSelect={actions.onNoteColor}
        />
      )}
      {summary.hasInk && (
        <SwatchRow label="Colour" colors={STROKE_COLORS} value={inkColor} onSelect={actions.onInkColor} />
      )}
      {summary.hasFillable && (
        <SwatchRow
          label="Fill"
          colors={FILL_COLORS}
          value={single ? single.fillColor || 'transparent' : null}
          onSelect={actions.onFillColor}
        />
      )}

      {(isEditable || summary.hasSticky || summary.hasInk || summary.hasFillable) && <hr className="menu-divider" />}

      <MenuItem role="menuitem" icon={<Scissors size={ICON_SIZE} />} label="Cut" trailing={<Keys keys={[MOD_KEY, 'X']} />} onClick={actions.onCut} />
      <MenuItem role="menuitem" icon={<Copy size={ICON_SIZE} />} label="Copy" trailing={<Keys keys={[MOD_KEY, 'C']} />} onClick={actions.onCopy} />
      {hasClipboard && (
        <MenuItem role="menuitem" icon={<ClipboardPaste size={ICON_SIZE} />} label="Paste here" trailing={<Keys keys={[MOD_KEY, 'V']} />} onClick={actions.onPaste} />
      )}
      <MenuItem role="menuitem" icon={<CopyPlus size={ICON_SIZE} />} label="Duplicate" trailing={<Keys keys={[MOD_KEY, 'D']} />} onClick={actions.onDuplicate} />

      <hr className="menu-divider" />

      {summary.canGroup && (
        <MenuItem role="menuitem" icon={<Group size={ICON_SIZE} />} label="Group" trailing={<Keys keys={[MOD_KEY, 'G']} />} onClick={actions.onGroup} />
      )}
      {summary.canUngroup && (
        <MenuItem role="menuitem" icon={<Ungroup size={ICON_SIZE} />} label="Ungroup" trailing={<Keys keys={[MOD_KEY, 'Shift', 'G']} />} onClick={actions.onUngroup} />
      )}
      <MenuItem role="menuitem" icon={<BringToFront size={ICON_SIZE} />} label="Bring to front" trailing={<Keys keys={[']']} />} onClick={actions.onBringToFront} />
      <MenuItem role="menuitem" icon={<SendToBack size={ICON_SIZE} />} label="Send to back" trailing={<Keys keys={['[']} />} onClick={actions.onSendToBack} />

      <hr className="menu-divider" />

      <MenuItem role="menuitem" icon={<Trash2 size={ICON_SIZE} />} label="Delete" isDanger trailing={<Keys keys={['Del']} />} onClick={actions.onDelete} />
    </>
  );
};

const BoardItems = ({ hasClipboard, hasElements, actions }) => (
  <>
    <MenuItem
      role="menuitem"
      icon={<ClipboardPaste size={ICON_SIZE} />}
      label="Paste here"
      hint={hasClipboard ? undefined : `Copy something on the board first, or press ${MOD_KEY}+V`}
      trailing={hasClipboard ? <Keys keys={[MOD_KEY, 'V']} /> : null}
      disabled={!hasClipboard}
      onClick={actions.onPaste}
    />
    <hr className="menu-divider" />
    <MenuItem role="menuitem" icon={<Type size={ICON_SIZE} />} label="Add text here" onClick={actions.onAddText} />
    <MenuItem role="menuitem" icon={<StickyNote size={ICON_SIZE} />} label="Add a sticky note here" onClick={actions.onAddSticky} />
    <hr className="menu-divider" />
    <MenuItem
      role="menuitem"
      icon={<BoxSelect size={ICON_SIZE} />}
      label="Select everything"
      trailing={<Keys keys={[MOD_KEY, 'A']} />}
      disabled={!hasElements}
      onClick={actions.onSelectAll}
    />
    <MenuItem
      role="menuitem"
      icon={<Maximize size={ICON_SIZE} />}
      label="Fit everything on screen"
      trailing={<Keys keys={['1']} />}
      disabled={!hasElements}
      onClick={actions.onFit}
    />
  </>
);

/**
 * `menu` is `{ point }` while open and `null` while closed. Every action closes
 * the menu, except picking a colour: trying a few in a row is the normal way to
 * choose one.
 */
const BoardContextMenu = ({ menu, elements, selectedIds, hasClipboard, onClose, actions }) => {
  const picked = useMemo(
    () => (menu ? pickByIds(elements, selectedIds) : []),
    [menu, elements, selectedIds]
  );
  const summary = useMemo(
    () => (menu ? describeSelection(elements, selectedIds) : null),
    [menu, elements, selectedIds]
  );

  const closingActions = useMemo(() => {
    const closing = (action) => (...args) => {
      onClose();
      action?.(...args);
    };
    const keepOpen = ['onInkColor', 'onFillColor', 'onNoteColor'];
    return Object.fromEntries(
      Object.entries(actions).map(([name, action]) => [name, keepOpen.includes(name) ? action : closing(action)])
    );
  }, [actions, onClose]);

  return (
    <ContextMenu point={menu ? menu.point : null} onClose={onClose} label="Board menu">
      {menu && picked.length > 0 && (
        <SelectionItems picked={picked} summary={summary} hasClipboard={hasClipboard} actions={closingActions} />
      )}
      {menu && picked.length === 0 && (
        <BoardItems hasClipboard={hasClipboard} hasElements={elements.length > 0} actions={closingActions} />
      )}
    </ContextMenu>
  );
};

export default BoardContextMenu;
