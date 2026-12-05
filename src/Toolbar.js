// src/Toolbar.js
//
// The bar across the top: tools, history, classroom extras and board menus on
// the first row, and the selected tool's options on the second.

import React, { useCallback, useRef, useState } from 'react';
import './Toolbar.css';
import {
  MousePointer2, Hand, Pencil, Highlighter, Eraser, Type, StickyNote, Pointer, Shapes, ImagePlus,
  Square, Circle, Triangle, Slash, MoveUpRight, Undo2, Redo2, Trash2, Grid3x3, Timer, Spotlight,
  FolderOpen, Settings, CircleHelp, Share2
} from 'lucide-react';
import ToolButton from './toolbar/ToolButton';
import ToolOptions from './toolbar/ToolOptions';
import { ShapeMenu, PaperMenu, FileMenu, SettingsMenu } from './toolbar/Menus';
import {
  MAIN_TOOLS, SHAPE_TOOLS, IMAGE_SHORTCUT, HELP_URL, APP_NAME, APP_TAGLINE, isShapeTool
} from './toolbar/toolConfig';
import Popover from './ui/Popover';
import { keepFocusOnMouseDown } from './ui/keepFocus';

const ICON_SIZE = 18;

const TOOL_ICONS = {
  select: <MousePointer2 size={ICON_SIZE} />,
  pan: <Hand size={ICON_SIZE} />,
  pen: <Pencil size={ICON_SIZE} />,
  highlighter: <Highlighter size={ICON_SIZE} />,
  eraser: <Eraser size={ICON_SIZE} />,
  text: <Type size={ICON_SIZE} />,
  sticky: <StickyNote size={ICON_SIZE} />,
  laser: <Pointer size={ICON_SIZE} />
};

const SHAPE_ICONS = {
  rectangle: <Square size={ICON_SIZE} />,
  circle: <Circle size={ICON_SIZE} />,
  triangle: <Triangle size={ICON_SIZE} />,
  line: <Slash size={ICON_SIZE} />,
  arrow: <MoveUpRight size={ICON_SIZE} />
};

const BrandMark = () => (
  <svg className="brand-mark" viewBox="0 0 28 28" width="28" height="28" aria-hidden="true">
    <rect width="28" height="28" rx="8" fill="var(--tb-accent)" />
    <path
      d="M7 18.5c2.6-6.2 4.6-8.4 6-6.6 1.3 1.7-.9 5.9 1 6.4 1.6.4 3.2-2.3 7-6.8"
      fill="none"
      stroke="var(--tb-on-accent)"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

const Toolbar = ({
  selectedTool, onSelectTool, displayMode,
  canUndo, canRedo, canClear, onUndo, onRedo, onClear,
  boardBackground, onBoardBackgroundChange,
  isTimerVisible, onToggleTimer, isSpotlightOn, onToggleSpotlight,
  onPickImage, onNewBoard, onOpenBoard, onSaveBoardFile, onExportPNG, onExportPDF,
  preferences, onPreferencesChange, onShowShortcuts,
  isCollaborationEnabled = false, onShare,
  optionsContext, isEditingText = false, optionValues, selection, hasClipboard, saveStatus, optionHandlers
}) => {
  const [openMenu, setOpenMenu] = useState(null);
  const shapesButtonRef = useRef(null);
  const paperButtonRef = useRef(null);
  const fileButtonRef = useRef(null);
  const settingsButtonRef = useRef(null);

  const closeMenu = useCallback(() => setOpenMenu(null), []);
  const toggleMenu = (menu) => setOpenMenu((current) => (current === menu ? null : menu));

  /** Run a menu action, then close the menu it came from. */
  const closing = (action) => (...args) => {
    closeMenu();
    action?.(...args);
  };

  const activeShape = SHAPE_TOOLS.find((shape) => shape.id === selectedTool);

  return (
    <header className="top-bar" data-display={displayMode} onMouseDown={keepFocusOnMouseDown}>
      <div className="top-bar-main" role="toolbar" aria-label="Whiteboard tools">
        <div className="brand">
          <BrandMark />
          <div className="brand-text">
            <h1 className="brand-name">{APP_NAME}</h1>
            <p className="brand-tagline">{APP_TAGLINE}</p>
          </div>
        </div>

        <div className="tool-group" role="group" aria-label="Drawing tools">
          {MAIN_TOOLS.map((tool) => (
            <ToolButton
              key={tool.id}
              icon={TOOL_ICONS[tool.id]}
              label={tool.label}
              short={tool.short}
              shortcut={tool.shortcut}
              isActive={selectedTool === tool.id}
              onClick={() => onSelectTool(tool.id)}
            />
          ))}
          <ToolButton
            ref={shapesButtonRef}
            icon={activeShape ? SHAPE_ICONS[activeShape.id] : <Shapes size={ICON_SIZE} />}
            label={activeShape ? `Shapes: ${activeShape.label}` : 'Shapes'}
            short={activeShape ? activeShape.label : 'Shapes'}
            isActive={isShapeTool(selectedTool)}
            isMenu
            isExpanded={openMenu === 'shapes'}
            className="has-caret"
            onClick={() => toggleMenu('shapes')}
          />
          <ToolButton
            icon={<ImagePlus size={ICON_SIZE} />}
            label="Add image"
            short="Image"
            shortcut={IMAGE_SHORTCUT}
            onClick={onPickImage}
            aria-pressed={undefined}
          />
        </div>

        <div className="tool-group" role="group" aria-label="History">
          <ToolButton icon={<Undo2 size={ICON_SIZE} />} label="Undo" shortcut="Ctrl/⌘ Z" onClick={onUndo} disabled={!canUndo} aria-pressed={undefined} />
          <ToolButton icon={<Redo2 size={ICON_SIZE} />} label="Redo" shortcut="Ctrl/⌘ Shift Z" onClick={onRedo} disabled={!canRedo} aria-pressed={undefined} />
          <ToolButton icon={<Trash2 size={ICON_SIZE} />} label="Clear page" short="Clear" onClick={onClear} disabled={!canClear} aria-pressed={undefined} />
        </div>

        <div className="tool-group tool-group-push" role="group" aria-label="Classroom tools">
          <ToolButton
            ref={paperButtonRef}
            icon={<Grid3x3 size={ICON_SIZE} />}
            label="Paper"
            isMenu
            isExpanded={openMenu === 'paper'}
            className="has-caret"
            onClick={() => toggleMenu('paper')}
          />
          <ToolButton icon={<Timer size={ICON_SIZE} />} label="Timer" isActive={isTimerVisible} onClick={onToggleTimer} />
          <ToolButton icon={<Spotlight size={ICON_SIZE} />} label="Spotlight" isActive={isSpotlightOn} onClick={onToggleSpotlight} />
        </div>

        <div className="tool-group tool-group-end" role="group" aria-label="Board">
          {isCollaborationEnabled && (
            <ToolButton icon={<Share2 size={ICON_SIZE} />} label="Share" onClick={onShare} aria-pressed={undefined} />
          )}
          <ToolButton
            ref={fileButtonRef}
            icon={<FolderOpen size={ICON_SIZE} />}
            label="File and export"
            short="File"
            isMenu
            isExpanded={openMenu === 'file'}
            onClick={() => toggleMenu('file')}
          />
          <ToolButton
            ref={settingsButtonRef}
            icon={<Settings size={ICON_SIZE} />}
            label="Settings"
            isMenu
            isExpanded={openMenu === 'settings'}
            onClick={() => toggleMenu('settings')}
          />
          <ToolButton icon={<CircleHelp size={ICON_SIZE} />} label="Help" href={HELP_URL} />
        </div>
      </div>

      <ToolOptions
        context={optionsContext}
        isEditing={isEditingText}
        values={optionValues}
        selection={selection}
        hasClipboard={hasClipboard}
        saveStatus={saveStatus}
        handlers={optionHandlers}
      />

      <Popover isOpen={openMenu === 'shapes'} onClose={closeMenu} anchorRef={shapesButtonRef} label="Shapes">
        <ShapeMenu selectedTool={selectedTool} shapeIcons={SHAPE_ICONS} onSelect={closing(onSelectTool)} />
      </Popover>

      <Popover isOpen={openMenu === 'paper'} onClose={closeMenu} anchorRef={paperButtonRef} label="Paper" className="popover-wide">
        <PaperMenu value={boardBackground} onSelect={closing(onBoardBackgroundChange)} />
      </Popover>

      <Popover isOpen={openMenu === 'file'} onClose={closeMenu} anchorRef={fileButtonRef} align="end" label="File and export" className="popover-wide">
        <FileMenu
          onNewBoard={closing(onNewBoard)}
          onOpenBoard={closing(onOpenBoard)}
          onSaveBoardFile={closing(onSaveBoardFile)}
          onExportPNG={closing(onExportPNG)}
          onExportPDF={closing(onExportPDF)}
        />
      </Popover>

      {/* Settings stay open while you change them, so each choice can be seen
          taking effect on the toolbar right above. */}
      <Popover isOpen={openMenu === 'settings'} onClose={closeMenu} anchorRef={settingsButtonRef} align="end" label="Settings" className="popover-wide">
        <SettingsMenu
          preferences={preferences}
          onPreferencesChange={onPreferencesChange}
          onShowShortcuts={closing(onShowShortcuts)}
        />
      </Popover>
    </header>
  );
};

export default React.memo(Toolbar);
