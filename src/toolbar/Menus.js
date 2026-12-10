// src/toolbar/Menus.js
//
// The contents of the toolbar's drop-down panels. Each is a plain list of
// choices; opening, placing and closing the panel is Popover's job.

import React from 'react';
import {
  Check, FilePlus2, FolderOpen, Save, Printer, Keyboard, ExternalLink, Monitor, Sun, Moon, Scaling, Gauge
} from 'lucide-react';
import { BOARD_BACKGROUNDS } from '../boardBackgrounds';
import { TOOLBAR_DISPLAY_MODES, THEMES } from '../preferences';
import { SHAPE_TOOLS, PNG_QUALITIES, HELP_URL } from './toolConfig';
import MenuItem from '../ui/MenuItem';

const THEME_ICONS = {
  system: <Monitor size={14} />,
  light: <Sun size={14} />,
  dark: <Moon size={14} />
};

/** A row of mutually exclusive choices that take effect the moment you pick one. */
const Segmented = ({ label, options, value, onChange, icons }) => (
  <div className="segmented" role="radiogroup" aria-label={label}>
    {options.map((option) => (
      <button
        key={option.id}
        type="button"
        role="radio"
        aria-checked={value === option.id}
        className={`segmented-option ${value === option.id ? 'is-selected' : ''}`}
        onClick={() => onChange(option.id)}
      >
        {icons?.[option.id]}
        {option.label}
      </button>
    ))}
  </div>
);

/** A menu row that switches one of the board's readouts on or off. */
const ReadoutToggle = ({ icon, label, hint, isOn, onChange }) => (
  <MenuItem
    icon={icon}
    label={label}
    hint={hint}
    isSelected={isOn}
    trailing={isOn ? <Check size={15} /> : null}
    onClick={() => onChange(!isOn)}
    aria-pressed={isOn}
  />
);

export const ShapeMenu = ({ selectedTool, shapeIcons, onSelect }) => (
  <>
    {SHAPE_TOOLS.map((shape) => (
      <MenuItem
        key={shape.id}
        icon={shapeIcons[shape.id]}
        label={shape.label}
        isSelected={selectedTool === shape.id}
        trailing={<kbd>{shape.shortcut}</kbd>}
        onClick={() => onSelect(shape.id)}
        aria-pressed={selectedTool === shape.id}
      />
    ))}
  </>
);

export const PaperMenu = ({ value, onSelect }) => (
  <>
    <p className="menu-heading">Paper</p>
    {BOARD_BACKGROUNDS.map((background) => (
      <MenuItem
        key={background.id}
        label={background.label}
        hint={background.hint}
        isSelected={value === background.id}
        trailing={value === background.id ? <Check size={15} /> : null}
        onClick={() => onSelect(background.id)}
        aria-pressed={value === background.id}
      />
    ))}
  </>
);

export const FileMenu = ({ onNewBoard, onOpenBoard, onSaveBoardFile, onExportPNG, onExportPDF }) => (
  <>
    <MenuItem icon={<FilePlus2 size={16} />} label="New board" hint="Start again with one blank page" onClick={onNewBoard} />
    <MenuItem icon={<FolderOpen size={16} />} label="Open a board file…" hint="Adds its pages to this board" onClick={onOpenBoard} />
    <MenuItem icon={<Save size={16} />} label="Save as a board file" hint="Every page, to reopen or share later" onClick={onSaveBoardFile} />
    <hr className="menu-divider" />
    <p className="menu-heading">Export this page as an image</p>
    <div className="segmented" role="group" aria-label="Image quality">
      {PNG_QUALITIES.map((quality) => (
        <button
          key={quality.scale}
          type="button"
          className="segmented-option"
          onClick={() => onExportPNG(quality.scale)}
          title={quality.hint}
          aria-label={`Export PNG, ${quality.label} quality`}
        >
          {quality.label}
        </button>
      ))}
    </div>
    <MenuItem icon={<Printer size={16} />} label="Print or save as PDF" hint="Every page, one per sheet" onClick={onExportPDF} />
  </>
);

export const SettingsMenu = ({ preferences, onPreferencesChange, onShowShortcuts }) => {
  const mode = TOOLBAR_DISPLAY_MODES.find((option) => option.id === preferences.toolbarDisplayMode);
  return (
    <>
      <p className="menu-heading">Toolbar buttons</p>
      <Segmented
        label="Toolbar buttons"
        options={TOOLBAR_DISPLAY_MODES}
        value={preferences.toolbarDisplayMode}
        onChange={(toolbarDisplayMode) => onPreferencesChange({ toolbarDisplayMode })}
      />
      <p className="menu-note">{mode?.hint}</p>

      <p className="menu-heading">Appearance</p>
      <Segmented
        label="Appearance"
        options={THEMES}
        value={preferences.theme}
        icons={THEME_ICONS}
        onChange={(theme) => onPreferencesChange({ theme })}
      />
      <p className="menu-note">The board itself always stays white, like paper.</p>

      <p className="menu-heading">Show on the board</p>
      <ReadoutToggle
        icon={<Scaling size={16} />}
        label="Board size"
        hint="Width × height of the area on screen"
        isOn={preferences.isBoardSizeVisible}
        onChange={(isBoardSizeVisible) => onPreferencesChange({ isBoardSizeVisible })}
      />
      <ReadoutToggle
        icon={<Gauge size={16} />}
        label="Frames per second"
        hint="How smoothly the page is drawing"
        isOn={preferences.isFpsVisible}
        onChange={(isFpsVisible) => onPreferencesChange({ isFpsVisible })}
      />

      <hr className="menu-divider" />
      <MenuItem
        icon={<Keyboard size={16} />}
        label="Keyboard shortcuts"
        trailing={<kbd>?</kbd>}
        onClick={onShowShortcuts}
      />
      <a className="menu-item" href={HELP_URL} target="_blank" rel="noopener noreferrer">
        <span className="menu-item-icon" aria-hidden="true"><ExternalLink size={16} /></span>
        <span className="menu-item-body">
          <span>Help guide</span>
          <span className="menu-item-hint">Opens on GitHub</span>
        </span>
      </a>
    </>
  );
};
