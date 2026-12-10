// src/App.js
//
// The app shell. It owns the document (pages + undo history), the current tool
// and its settings, and the piece of text being typed; everything else is
// delegated: Canvas paints and handles the pointer, Toolbar shows the controls.

import React, { useCallback, useEffect, useLayoutEffect, useMemo, useReducer, useRef, useState } from 'react';
import './App.css';
import Toolbar from './Toolbar';
import Canvas from './Canvas';
import PageBar from './PageBar';
import TextEditor from './TextEditor';
import ShortcutsDialog from './ShortcutsDialog';
import ShareDialog from './ShareDialog';
import BoardContextMenu from './BoardContextMenu';
import { ClassroomTimer, Spotlight } from './TeachingTools';
import { ToastStack, useToasts } from './ui/Toast';
import { useCollaboration } from './hooks/useCollaboration';
import { useCollabSync } from './hooks/useCollabSync';
import { useBoardPersistence } from './hooks/useBoardPersistence';
import { useKeyboardShortcuts } from './hooks/useKeyboardShortcuts';
import { useBoardClipboard } from './hooks/useBoardClipboard';
import { useReloadNotices } from './hooks/useReloadNotices';
import { ENABLE_COLLABORATION } from './features';
import { normalizeBackgroundId, DEFAULT_BOARD_BACKGROUND } from './boardBackgrounds';
import {
  boardReducer, createInitialBoard, getCurrentPage, getPageElements, canUndo, canRedo
} from './board/boardReducer';
import { loadBoard, serializeBoardFile, parseBoardFile, downloadBlob } from './board/storage';
import { IMAGE_ACCEPT, isImageFile, readImageFile } from './board/imageImport';
import { createElementId } from './board/elementId';
import {
  PASTE_OFFSET, removeByIds, bringToFront, sendToBack, nudgeElements, setInkColor,
  setFillColor as setElementFillColor, setNoteColor, setFontSize as setElementFontSize, describeSelection
} from './board/elementOps';
import { groupElements, ungroupElements } from './board/groups';
import { formatTextForList, hasMeaningfulText, listStarter } from './board/textLists';
import { stickySize, buildStickyElement } from './canvas/geometry';
import { exportPageAsPNG, exportPagesAsPDF } from './canvas/exportBoard';
import { loadPreferences, savePreferences } from './preferences';
import { FEEDBACK_URL, SOURCE_URL, AUTHOR_URL } from './toolbar/toolConfig';

const BACKGROUND_KEY = 'teachbound-board-background';
const DEFAULT_FONT_SIZE = 16;
const DEFAULT_STICKY_COLOR = '#FFFACD';
// Repeated small edits (holding an arrow key, dragging through the colour
// picker) made this close together count as one undo step.
const COALESCE_WINDOW_MS = 1000;
// How large a freshly added image appears on screen, whatever the zoom.
const MAX_IMAGE_SCREEN_SIZE = 480;
const MAX_PASTED_TEXT_LENGTH = 5000;
const BOARD_FILE_ACCEPT = '.json,application/json';
const LIGHT_CHROME_COLOR = '#ffffff';
const DARK_CHROME_COLOR = '#131c2e';

const loadInitialBoard = () => {
  const saved = loadBoard();
  return saved ? { pages: saved.pages, pageIndex: saved.pageIndex } : createInitialBoard();
};

const loadBackground = () => {
  try {
    return normalizeBackgroundId(localStorage.getItem(BACKGROUND_KEY));
  } catch (error) {
    console.error('Could not read the board background:', error);
    return DEFAULT_BOARD_BACKGROUND;
  }
};

const dateStamp = () => new Date().toISOString().slice(0, 10);

const isBoardFile = (file) => /\.json$/i.test(file.name || '') || file.type === 'application/json';

const hasDraggedFiles = (event) => Array.from(event.dataTransfer?.types || []).includes('Files');

function App() {
  const [board, dispatch] = useReducer(boardReducer, undefined, loadInitialBoard);
  const page = getCurrentPage(board);
  const elements = getPageElements(page);

  const [selectedTool, setSelectedTool] = useState('pen');
  const [strokeColor, setStrokeColor] = useState('#000000');
  const [fillColor, setFillColor] = useState('transparent');
  const [lineWidth, setLineWidth] = useState(5);
  const [fontSize, setFontSize] = useState(DEFAULT_FONT_SIZE);
  const [textListType, setTextListType] = useState('none');
  const [stickyNoteColor, setStickyNoteColor] = useState(DEFAULT_STICKY_COLOR);
  const [boardBackground, setBoardBackground] = useState(loadBackground);
  const [preferences, setPreferences] = useState(loadPreferences);

  const [selectedIds, setSelectedIds] = useState([]);
  const [isTimerVisible, setIsTimerVisible] = useState(false);
  const [isSpotlightOn, setIsSpotlightOn] = useState(false);
  const [isShortcutsOpen, setIsShortcutsOpen] = useState(false);
  const [isShareDialogOpen, setIsShareDialogOpen] = useState(false);
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  // Where the right-click menu is open, or null. What it lists follows the selection.
  const [contextMenu, setContextMenu] = useState(null);
  // Bumped when the board pans or zooms mid-edit, to re-place the text box.
  const [, setViewTick] = useState(0);

  // The text being typed. It is a draft: it only becomes an element (and an
  // undo step) when it is committed, so abandoning it leaves no trace.
  const [draft, setDraftState] = useState(null);
  const draftRef = useRef(null);

  const canvasRef = useRef(null);
  const imageInputRef = useRef(null);
  const boardInputRef = useRef(null);
  const dragDepthRef = useRef(0);
  const lastActionRef = useRef(null);
  const latestRef = useRef({});

  const { toasts, showToast, dismissToast } = useToasts();

  // Handlers below are created once and read current values from here, so the
  // canvas and toolbar are not handed new callbacks on every render.
  useLayoutEffect(() => {
    latestRef.current = {
      board, page, elements, selectedTool, strokeColor, fontSize, textListType, boardBackground, stickyNoteColor
    };
  });

  /* --------------------------------- document ------------------------------- */

  /**
   * Change the current page's elements. `tag` names a kind of edit: a second
   * edit with the same tag shortly after the first replaces its undo step.
   */
  const applyElements = useCallback((updater, { replace = false, tag = null } = {}) => {
    const last = lastActionRef.current;
    const now = Date.now();
    const isContinuation = Boolean(tag) && last?.tag === tag && now - last.at < COALESCE_WINDOW_MS;
    lastActionRef.current = tag ? { tag, at: now } : null;
    dispatch({ type: 'apply', updater, replace: replace || isContinuation });
  }, []);

  const setDraft = useCallback((next) => {
    draftRef.current = typeof next === 'function' ? next(draftRef.current) : next;
    setDraftState(draftRef.current);
  }, []);

  const commitDraft = useCallback(() => {
    const current = draftRef.current;
    if (!current) return;
    setDraft(null);

    if (current.kind === 'sticky') {
      applyElements(
        (list) => list.map((element) => (
          element.id === current.id && element.text !== current.text ? { ...element, text: current.text } : element
        )),
        // A note that was just placed and its first text are one undo step.
        { replace: current.isNew }
      );
      return;
    }

    const text = formatTextForList(current.text, current.listType);
    const isExisting = latestRef.current.elements.some((element) => element.id === current.id);
    if (!hasMeaningfulText(text)) {
      if (isExisting) applyElements((list) => removeByIds(list, [current.id]));
      return;
    }

    const { color, listType } = current;
    if (isExisting) {
      applyElements((list) => list.map((element) => {
        if (element.id !== current.id) return element;
        const isUnchanged = element.text === text && element.color === color
          && element.fontSize === current.fontSize && (element.listType || 'none') === listType;
        return isUnchanged ? element : { ...element, text, color, fontSize: current.fontSize, listType };
      }));
      return;
    }
    applyElements((list) => [
      ...list,
      { type: 'text', id: current.id, x: current.x, y: current.y, text, color, fontSize: current.fontSize, listType }
    ]);
  }, [applyElements, setDraft]);

  const cancelDraft = useCallback(() => setDraft(null), [setDraft]);

  const updateDraftText = useCallback((text) => {
    setDraft((current) => (current ? { ...current, text } : current));
  }, [setDraft]);

  const getSelection = () => canvasRef.current?.getSelectedIds() ?? [];

  /** Apply an element operation to whatever is selected. */
  const applyToSelection = useCallback((operation, value, tag) => {
    const ids = getSelection();
    if (ids.length === 0) return false;
    applyElements((list) => operation(list, ids, value), tag ? { tag: `${tag}:${ids.join(',')}` } : undefined);
    return true;
  }, [applyElements]);

  const undo = useCallback(() => {
    commitDraft();
    lastActionRef.current = null;
    dispatch({ type: 'undo' });
  }, [commitDraft]);

  const redo = useCallback(() => {
    commitDraft();
    lastActionRef.current = null;
    dispatch({ type: 'redo' });
  }, [commitDraft]);

  /** Swap in a different document, offering a way back to the one replaced. */
  const replaceBoard = useCallback((action, message) => {
    commitDraft();
    const previous = latestRef.current.board;
    lastActionRef.current = null;
    dispatch(action);
    showToast(message, {
      action: { label: 'Undo', onAction: () => dispatch({ type: 'restore', board: previous }) }
    });
  }, [commitDraft, showToast]);

  const { saveStatus, saveNow } = useBoardPersistence(board, {
    onSaveFailed: (reason) => showToast(
      reason === 'quota'
        ? 'This browser\'s storage is full, so the board has stopped auto-saving. Use File → Save as a board file to keep your work.'
        : 'The board could not be saved in this browser. Use File → Save as a board file to keep your work.',
      { tone: 'error', duration: 12000 }
    )
  });

  useReloadNotices({ board, isTyping: Boolean(draft), saveStatus, showToast });

  /* ------------------------------ canvas callbacks -------------------------- */

  const handleAddElement = useCallback((element) => {
    applyElements((list) => [...list, element]);
  }, [applyElements]);

  const handleEditElement = useCallback((element, { isNew = false } = {}) => {
    canvasRef.current?.clearSelection();
    if (element.type === 'sticky') {
      setDraft({
        kind: 'sticky', id: element.id, isNew, x: element.x, y: element.y,
        text: element.text || '', ...stickySize(element)
      });
      return;
    }
    const listType = element.listType || 'none';
    setTextListType(listType);
    setDraft({
      kind: 'text', id: element.id, isNew: false, x: element.x, y: element.y, text: element.text || '',
      fontSize: element.fontSize || DEFAULT_FONT_SIZE, color: element.color || '#000000', listType
    });
  }, [setDraft]);

  const handleStartText = useCallback((point) => {
    const latest = latestRef.current;
    setDraft({
      kind: 'text', id: createElementId(), isNew: true, x: point.x, y: point.y,
      text: listStarter(latest.textListType), fontSize: latest.fontSize, color: latest.strokeColor,
      listType: latest.textListType
    });
  }, [setDraft]);

  // Clicking the board finishes whatever is being typed. With the text tool
  // the same click goes on to start the next piece of text.
  const handlePointerDownWhileEditing = useCallback(() => {
    commitDraft();
    return latestRef.current.selectedTool === 'text';
  }, [commitDraft]);

  const handleViewChange = useCallback(() => {
    if (draftRef.current) setViewTick((tick) => tick + 1);
  }, []);

  // Right-clicking something makes it the selection (the canvas works out what
  // `ids` should be), so the menu and the options row always agree.
  const handleContextMenu = useCallback(({ clientX, clientY, boardPoint, ids }) => {
    commitDraft();
    if (ids.length > 0) setSelectedTool('select');
    canvasRef.current?.setSelection(ids);
    setContextMenu({ point: { x: clientX, y: clientY }, boardPoint });
  }, [commitDraft]);

  const closeContextMenu = useCallback(() => setContextMenu(null), []);

  /* ----------------------------------- tools -------------------------------- */

  const selectTool = useCallback((tool) => {
    commitDraft();
    setSelectedTool(tool);
  }, [commitDraft]);

  /** Put new elements on the page and leave them selected, ready to move. */
  const addAndSelect = useCallback((added) => {
    if (added.length === 0) return;
    commitDraft();
    applyElements((list) => [...list, ...added]);
    setSelectedTool('select');
    canvasRef.current?.setSelection(added.map((element) => element.id));
  }, [applyElements, commitDraft]);

  const deleteSelection = useCallback(() => {
    const ids = getSelection();
    if (ids.length === 0) return;
    applyElements((list) => removeByIds(list, ids));
  }, [applyElements]);

  const clearPage = useCallback(() => {
    commitDraft();
    if (latestRef.current.elements.length === 0) return;
    applyElements(() => []);
    showToast('Page cleared', { action: { label: 'Undo', onAction: () => dispatch({ type: 'undo' }) } });
  }, [applyElements, commitDraft, showToast]);

  const selectAll = useCallback(() => {
    commitDraft();
    setSelectedTool('select');
    canvasRef.current?.selectAll();
  }, [commitDraft]);

  const groupSelection = useCallback(() => {
    // The id is made here, not inside the update, so the update stays pure.
    applyToSelection(groupElements, createElementId());
  }, [applyToSelection]);

  const ungroupSelection = useCallback(() => applyToSelection(ungroupElements), [applyToSelection]);

  const addStickyAt = useCallback((point) => {
    const sticky = { ...buildStickyElement(point, latestRef.current.stickyNoteColor), id: createElementId() };
    handleAddElement(sticky);
    handleEditElement(sticky, { isNew: true });
  }, [handleAddElement, handleEditElement]);

  const handleStrokeColorChange = useCallback((color) => {
    setStrokeColor(color);
    if (draftRef.current?.kind === 'text') setDraft((current) => ({ ...current, color }));
    else if (latestRef.current.selectedTool === 'select') applyToSelection(setInkColor, color, 'ink');
  }, [applyToSelection, setDraft]);

  const handleFillColorChange = useCallback((color) => {
    setFillColor(color);
    if (latestRef.current.selectedTool === 'select') applyToSelection(setElementFillColor, color, 'fill');
  }, [applyToSelection]);

  const handleStickyNoteColorChange = useCallback((color) => {
    setStickyNoteColor(color);
    const current = draftRef.current;
    if (current?.kind === 'sticky') applyElements((list) => setNoteColor(list, [current.id], color));
    else if (latestRef.current.selectedTool === 'select') applyToSelection(setNoteColor, color, 'note');
  }, [applyElements, applyToSelection]);

  const handleFontSizeChange = useCallback((size) => {
    setFontSize(size);
    if (draftRef.current?.kind === 'text') setDraft((current) => ({ ...current, fontSize: size }));
    else if (latestRef.current.selectedTool === 'select') applyToSelection(setElementFontSize, size);
  }, [applyToSelection, setDraft]);

  const handleTextListTypeChange = useCallback((listType) => {
    setTextListType(listType);
    setDraft((current) => (
      current?.kind === 'text'
        ? { ...current, listType, text: formatTextForList(current.text, listType) }
        : current
    ));
  }, [setDraft]);

  const handleBoardBackgroundChange = useCallback((next) => {
    const normalized = normalizeBackgroundId(next);
    setBoardBackground(normalized);
    try {
      localStorage.setItem(BACKGROUND_KEY, normalized);
    } catch (error) {
      console.error('Could not save the board background:', error);
    }
  }, []);

  const handlePreferencesChange = useCallback((patch) => {
    setPreferences((current) => {
      const next = { ...current, ...patch };
      savePreferences(next);
      return next;
    });
  }, []);

  /* ------------------------------ images and files -------------------------- */

  const insertImages = useCallback(async (files, boardPoint) => {
    const imageFiles = files.filter(isImageFile);
    if (imageFiles.length === 0) {
      showToast('That file is not an image. Try a PNG, JPEG, GIF, WebP or SVG.', { tone: 'error' });
      return;
    }

    const results = await Promise.allSettled(imageFiles.map(readImageFile));
    results
      .filter((result) => result.status === 'rejected')
      .forEach((result) => showToast(result.reason?.message || 'That image could not be added.', { tone: 'error' }));

    const center = boardPoint || canvasRef.current?.getViewCenter() || { x: 0, y: 0 };
    const maxSide = MAX_IMAGE_SCREEN_SIZE / (canvasRef.current?.getScale() || 1);
    const added = results
      .filter((result) => result.status === 'fulfilled')
      .map((result, index) => {
        const { dataUrl, width, height } = result.value;
        const fit = Math.min(1, maxSide / Math.max(width, height));
        const shift = index * PASTE_OFFSET;
        return {
          type: 'image',
          id: createElementId(),
          x: center.x - (width * fit) / 2 + shift,
          y: center.y - (height * fit) / 2 + shift,
          width: width * fit,
          height: height * fit,
          imageData: dataUrl,
          rotation: 0
        };
      });
    addAndSelect(added);
  }, [addAndSelect, showToast]);

  const addTextAtCenter = useCallback((rawText) => {
    const text = rawText.replace(/\r\n/g, '\n').slice(0, MAX_PASTED_TEXT_LENGTH).trim();
    if (!text) return;
    const latest = latestRef.current;
    const center = canvasRef.current?.getViewCenter() || { x: 0, y: 0 };
    addAndSelect([{
      type: 'text', id: createElementId(), x: center.x, y: center.y, text,
      color: latest.strokeColor, fontSize: latest.fontSize, listType: 'none'
    }]);
  }, [addAndSelect]);

  const openBoardFile = useCallback(async (file) => {
    try {
      const { pages, background } = parseBoardFile(await file.text());
      const wasBlank = latestRef.current.board.pages.every((entry) => getPageElements(entry).length === 0);
      commitDraft();
      lastActionRef.current = null;
      dispatch({ type: 'appendPages', pages });
      if (wasBlank && background) handleBoardBackgroundChange(background);
      showToast(`Opened ${pages.length} ${pages.length === 1 ? 'page' : 'pages'} from ${file.name}`, { tone: 'success' });
    } catch (error) {
      showToast(error.message || 'That board file could not be opened.', { tone: 'error' });
    }
  }, [commitDraft, handleBoardBackgroundChange, showToast]);

  const handleFilesChosen = useCallback((fileList, boardPoint) => {
    const files = Array.from(fileList || []);
    if (files.length === 0) return;
    const boardFile = files.find(isBoardFile);
    if (boardFile) openBoardFile(boardFile);
    else insertImages(files, boardPoint);
  }, [insertImages, openBoardFile]);

  const handleInputChange = useCallback((event) => {
    handleFilesChosen(event.target.files);
    // Reset so choosing the same file twice in a row still fires a change.
    event.target.value = '';
  }, [handleFilesChosen]);

  const pickImage = useCallback(() => imageInputRef.current?.click(), []);
  const pickBoardFile = useCallback(() => boardInputRef.current?.click(), []);

  const saveBoardFile = useCallback(() => {
    commitDraft();
    const { board: current, boardBackground: background } = latestRef.current;
    const blob = new Blob([serializeBoardFile(current, background)], { type: 'application/json' });
    downloadBlob(blob, `teach-bound-board-${dateStamp()}.json`);
    showToast('Board file saved to your downloads', { tone: 'success' });
  }, [commitDraft, showToast]);

  const exportPNG = useCallback(async (scale) => {
    commitDraft();
    const latest = latestRef.current;
    try {
      await exportPageAsPNG({
        elements: latest.elements,
        background: latest.boardBackground,
        scale,
        filename: `teach-bound-page-${latest.board.pageIndex + 1}-${dateStamp()}.png`
      });
      showToast('Image saved to your downloads', { tone: 'success' });
    } catch (error) {
      showToast(error.message || 'The image could not be exported.', { tone: 'error' });
    }
  }, [commitDraft, showToast]);

  const exportPDF = useCallback(async () => {
    commitDraft();
    const latest = latestRef.current;
    try {
      await exportPagesAsPDF({ pages: latest.board.pages.map(getPageElements), background: latest.boardBackground });
    } catch (error) {
      showToast(error.message || 'The print dialog could not be opened.', { tone: 'error' });
    }
  }, [commitDraft, showToast]);

  const saveToBrowser = useCallback(() => {
    commitDraft();
    // The commit above lands on the next render; save once it has.
    setTimeout(() => {
      if (saveNow()) showToast('Saved in this browser', { tone: 'success' });
    }, 0);
  }, [commitDraft, saveNow, showToast]);

  /* ---------------------------------- pages --------------------------------- */

  const goToPage = useCallback((index) => {
    commitDraft();
    lastActionRef.current = null;
    dispatch({ type: 'goToPage', index });
  }, [commitDraft]);

  const changePages = useCallback((action) => {
    commitDraft();
    lastActionRef.current = null;
    dispatch(action);
  }, [commitDraft]);

  const deletePage = useCallback(() => {
    const { board: current } = latestRef.current;
    if (current.pages.length <= 1) return;
    replaceBoard({ type: 'deletePage', index: current.pageIndex }, `Page ${current.pageIndex + 1} deleted`);
  }, [replaceBoard]);

  const newBoard = useCallback(() => {
    replaceBoard({ type: 'restore', board: createInitialBoard() }, 'Started a new board');
  }, [replaceBoard]);

  /* -------------------------------- clipboard ------------------------------- */

  const { hasClipboard, copySelection, cutSelection, pasteClipboard, duplicateSelection } = useBoardClipboard({
    canvasRef,
    latestRef,
    onAdd: addAndSelect,
    onDeleteSelection: deleteSelection,
    onPasteImages: insertImages,
    onPasteText: addTextAtCenter,
    showToast
  });

  /* ------------------------------- collaboration ---------------------------- */

  const collabRef = useRef({});
  const trackRemoteRef = useRef((updater) => updater);
  const applyRemoteElements = useCallback((updater) => {
    lastActionRef.current = null;
    dispatch({ type: 'apply', updater: trackRemoteRef.current(updater) });
  }, []);

  const collab = useCollaboration(applyRemoteElements, elements);
  const isInRoom = ENABLE_COLLABORATION && Boolean(collab.collabRoomId);
  const trackRemote = useCollabSync({
    elements, isActive: isInRoom, emitUpdate: collab.emitUpdate, emitDelete: collab.emitDelete
  });
  useLayoutEffect(() => {
    collabRef.current = collab;
    trackRemoteRef.current = trackRemote;
  });

  const handleJoinRoom = useCallback((code) => {
    if (collabRef.current.joinRoom(code)) setIsShareDialogOpen(true);
  }, []);

  const handleLeaveRoom = useCallback(() => {
    collabRef.current.leaveRoom();
    setIsShareDialogOpen(false);
  }, []);

  /* ----------------------------- keyboard and theme ------------------------- */

  useKeyboardShortcuts({
    onSelectTool: selectTool,
    onPickImage: pickImage,
    onUndo: undo,
    onRedo: redo,
    onDuplicate: duplicateSelection,
    onSelectAll: selectAll,
    onSave: saveToBrowser,
    onDelete: deleteSelection,
    onEscape: () => canvasRef.current?.clearSelection(),
    onNudge: (dx, dy) => applyToSelection((list, ids) => nudgeElements(list, ids, dx, dy), null, 'nudge'),
    onBringToFront: () => applyToSelection(bringToFront),
    onSendToBack: () => applyToSelection(sendToBack),
    onGroup: groupSelection,
    onUngroup: ungroupSelection,
    onZoomIn: () => canvasRef.current?.zoomIn(),
    onZoomOut: () => canvasRef.current?.zoomOut(),
    onZoomReset: () => canvasRef.current?.resetView(),
    onZoomFit: () => canvasRef.current?.fitToContent(),
    onPreviousPage: () => { if (!isInRoom) goToPage(board.pageIndex - 1); },
    onNextPage: () => { if (!isInRoom) goToPage(board.pageIndex + 1); },
    onShowShortcuts: () => setIsShortcutsOpen(true)
  }, { isDisabled: isShortcutsOpen || isShareDialogOpen });

  useEffect(() => {
    const media = window.matchMedia?.('(prefers-color-scheme: dark)');
    const applyTheme = () => {
      const isDark = preferences.theme === 'dark' || (preferences.theme === 'system' && Boolean(media?.matches));
      document.documentElement.dataset.theme = isDark ? 'dark' : 'light';
      // Keep the browser's own chrome (mobile address bar) matching the app.
      document.querySelectorAll('meta[name="theme-color"]').forEach((meta) => {
        meta.setAttribute('content', isDark ? DARK_CHROME_COLOR : LIGHT_CHROME_COLOR);
      });
    };

    applyTheme();
    if (preferences.theme !== 'system' || !media?.addEventListener) return undefined;
    media.addEventListener('change', applyTheme);
    return () => media.removeEventListener('change', applyTheme);
  }, [preferences.theme]);

  // The text box is placed from the board's pan and zoom, which only the
  // canvas knows; a window resize moves the board without changing either.
  useEffect(() => {
    if (!draft) return undefined;
    const handleResize = () => setViewTick((tick) => tick + 1);
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, [draft]);

  /* -------------------------------- drag and drop --------------------------- */

  const handleDragEnter = (event) => {
    if (!hasDraggedFiles(event)) return;
    event.preventDefault();
    // Enter and leave fire for every child element crossed; counting them is
    // what stops the drop hint from flickering.
    dragDepthRef.current += 1;
    setIsDraggingFile(true);
  };

  const handleDragOver = (event) => {
    if (!hasDraggedFiles(event)) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = 'copy';
  };

  const handleDragLeave = (event) => {
    if (!hasDraggedFiles(event)) return;
    dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
    if (dragDepthRef.current === 0) setIsDraggingFile(false);
  };

  const handleDrop = (event) => {
    if (!hasDraggedFiles(event)) return;
    event.preventDefault();
    dragDepthRef.current = 0;
    setIsDraggingFile(false);
    const boardPoint = canvasRef.current?.clientToBoard({ x: event.clientX, y: event.clientY });
    handleFilesChosen(event.dataTransfer.files, boardPoint);
  };

  /* ---------------------------------- render -------------------------------- */

  const selection = useMemo(() => describeSelection(elements, selectedIds), [elements, selectedIds]);
  const isTextDraft = draft?.kind === 'text';
  const optionsContext = draft ? draft.kind : selectedTool;

  // While text is being typed the options row shows that text's own settings.
  const shownStrokeColor = isTextDraft ? draft.color : strokeColor;
  const shownFontSize = isTextDraft ? draft.fontSize : fontSize;
  const shownListType = isTextDraft ? draft.listType : textListType;
  const optionValues = useMemo(() => ({
    strokeColor: shownStrokeColor,
    fillColor,
    lineWidth,
    fontSize: shownFontSize,
    textListType: shownListType,
    stickyNoteColor,
    selectionFontSize: selection.fontSize
  }), [shownStrokeColor, fillColor, lineWidth, shownFontSize, shownListType, stickyNoteColor, selection.fontSize]);

  const optionHandlers = useMemo(() => ({
    onStrokeColorChange: handleStrokeColorChange,
    onFillColorChange: handleFillColorChange,
    onStickyNoteColorChange: handleStickyNoteColorChange,
    onLineWidthChange: setLineWidth,
    onFontSizeChange: handleFontSizeChange,
    onTextListTypeChange: handleTextListTypeChange,
    onDuplicate: duplicateSelection,
    onCopy: copySelection,
    onPaste: pasteClipboard,
    onDelete: deleteSelection,
    onSelectAll: selectAll,
    onBringToFront: () => applyToSelection(bringToFront),
    onSendToBack: () => applyToSelection(sendToBack),
    onGroup: groupSelection,
    onUngroup: ungroupSelection
  }), [
    handleStrokeColorChange, handleFillColorChange, handleStickyNoteColorChange, handleFontSizeChange,
    handleTextListTypeChange, duplicateSelection, copySelection, pasteClipboard, deleteSelection,
    selectAll, applyToSelection, groupSelection, ungroupSelection
  ]);

  const menuBoardPoint = contextMenu?.boardPoint;
  const contextMenuActions = useMemo(() => ({
    onEditText: handleEditElement,
    onInkColor: handleStrokeColorChange,
    onFillColor: handleFillColorChange,
    onNoteColor: handleStickyNoteColorChange,
    onCut: cutSelection,
    onCopy: copySelection,
    onPaste: () => pasteClipboard({ at: menuBoardPoint }),
    onDuplicate: duplicateSelection,
    onGroup: groupSelection,
    onUngroup: ungroupSelection,
    onBringToFront: () => applyToSelection(bringToFront),
    onSendToBack: () => applyToSelection(sendToBack),
    onDelete: deleteSelection,
    onAddText: () => handleStartText(menuBoardPoint),
    onAddSticky: () => addStickyAt(menuBoardPoint),
    onSelectAll: selectAll,
    onFit: () => canvasRef.current?.fitToContent()
  }), [
    menuBoardPoint, handleEditElement, handleStrokeColorChange, handleFillColorChange,
    handleStickyNoteColorChange, cutSelection, copySelection, pasteClipboard, duplicateSelection,
    groupSelection, ungroupSelection, applyToSelection, deleteSelection, handleStartText, addStickyAt, selectAll
  ]);

  const toggleTimer = useCallback(() => setIsTimerVisible((visible) => !visible), []);
  const toggleSpotlight = useCallback(() => setIsSpotlightOn((on) => !on), []);
  const closeSpotlight = useCallback(() => setIsSpotlightOn(false), []);
  const closeTimer = useCallback(() => setIsTimerVisible(false), []);
  const showShortcuts = useCallback(() => setIsShortcutsOpen(true), []);
  const closeShortcuts = useCallback(() => setIsShortcutsOpen(false), []);
  const openShare = useCallback(() => setIsShareDialogOpen(true), []);

  const editorPlacement = draft && canvasRef.current
    ? { position: canvasRef.current.boardToLocal(draft), scale: canvasRef.current.getScale() }
    : null;

  return (
    <div className="app">
      <Toolbar
        selectedTool={selectedTool}
        onSelectTool={selectTool}
        displayMode={preferences.toolbarDisplayMode}
        canUndo={canUndo(board)}
        canRedo={canRedo(board)}
        canClear={elements.length > 0}
        onUndo={undo}
        onRedo={redo}
        onClear={clearPage}
        boardBackground={boardBackground}
        onBoardBackgroundChange={handleBoardBackgroundChange}
        isTimerVisible={isTimerVisible}
        onToggleTimer={toggleTimer}
        isSpotlightOn={isSpotlightOn}
        onToggleSpotlight={toggleSpotlight}
        onPickImage={pickImage}
        onNewBoard={newBoard}
        onOpenBoard={pickBoardFile}
        onSaveBoardFile={saveBoardFile}
        onExportPNG={exportPNG}
        onExportPDF={exportPDF}
        preferences={preferences}
        onPreferencesChange={handlePreferencesChange}
        onShowShortcuts={showShortcuts}
        isCollaborationEnabled={ENABLE_COLLABORATION}
        onShare={openShare}
        optionsContext={optionsContext}
        isEditingText={Boolean(draft)}
        optionValues={optionValues}
        selection={selection}
        hasClipboard={hasClipboard}
        saveStatus={saveStatus}
        optionHandlers={optionHandlers}
      />

      <main
        className="board-area"
        onDragEnter={handleDragEnter}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
      >
        <Canvas
          ref={canvasRef}
          selectedTool={selectedTool}
          strokeColor={strokeColor}
          fillColor={fillColor}
          lineWidth={lineWidth}
          stickyNoteColor={stickyNoteColor}
          elements={elements}
          boardBackground={boardBackground}
          pageId={page.id}
          editingElementId={draft ? draft.id : null}
          remoteCursors={collab.remoteCursors}
          isBoardSizeVisible={preferences.isBoardSizeVisible}
          isFpsVisible={preferences.isFpsVisible}
          onAddElement={handleAddElement}
          onUpdateElements={applyElements}
          onEditElement={handleEditElement}
          onStartText={handleStartText}
          onPointerDownWhileEditing={handlePointerDownWhileEditing}
          onSelectionChange={setSelectedIds}
          onContextMenu={handleContextMenu}
          onViewChange={handleViewChange}
          onCursorMove={isInRoom ? collab.emitCursorMove : undefined}
        />

        {draft && editorPlacement && (
          <TextEditor
            key={draft.id}
            draft={draft}
            position={editorPlacement.position}
            scale={editorPlacement.scale}
            onChange={updateDraftText}
            onCommit={commitDraft}
            onCancel={cancelDraft}
          />
        )}

        {isSpotlightOn && <Spotlight onClose={closeSpotlight} />}

        <PageBar
          pageIndex={board.pageIndex}
          pageCount={board.pages.length}
          isLocked={isInRoom}
          onPrevious={() => goToPage(board.pageIndex - 1)}
          onNext={() => goToPage(board.pageIndex + 1)}
          onAdd={() => changePages({ type: 'addPage' })}
          onDuplicate={() => changePages({ type: 'duplicatePage' })}
          onDelete={deletePage}
        />

        <p className="board-credit">
          <a href={SOURCE_URL} target="_blank" rel="noopener noreferrer">Open source</a>
          <span aria-hidden="true">·</span>
          <a href={FEEDBACK_URL} target="_blank" rel="noopener noreferrer">Send feedback</a>
          <span aria-hidden="true">·</span>
          <a href={AUTHOR_URL} target="_blank" rel="noopener noreferrer">by Sai Gattupalli, PhD</a>
        </p>

        {isInRoom && (
          <button type="button" className="room-indicator floating-pill" onClick={openShare} title="Show sharing options">
            <span className={`room-dot ${collab.isConnected ? 'is-connected' : ''}`} aria-hidden="true" />
            <span className="room-code">{collab.collabRoomId}</span>
            {collab.isConnected && (
              <span className="room-peers">{collab.peerCount === 0 ? 'just you' : `+${collab.peerCount}`}</span>
            )}
          </button>
        )}

        {isTimerVisible && <ClassroomTimer onClose={closeTimer} />}

        {isDraggingFile && (
          <div className="drop-hint" aria-hidden="true">
            <div className="drop-hint-card">Drop an image or a board file to add it</div>
          </div>
        )}
      </main>

      <input
        ref={imageInputRef}
        type="file"
        accept={IMAGE_ACCEPT}
        multiple
        hidden
        onChange={handleInputChange}
        aria-label="Choose images to add"
      />
      <input
        ref={boardInputRef}
        type="file"
        accept={BOARD_FILE_ACCEPT}
        hidden
        onChange={handleInputChange}
        aria-label="Choose a board file to open"
      />

      <BoardContextMenu
        menu={contextMenu}
        elements={elements}
        selectedIds={selectedIds}
        hasClipboard={hasClipboard}
        onClose={closeContextMenu}
        actions={contextMenuActions}
      />

      <ToastStack toasts={toasts} onDismiss={dismissToast} />
      <ShortcutsDialog isOpen={isShortcutsOpen} onClose={closeShortcuts} />

      {ENABLE_COLLABORATION && (
        <ShareDialog
          isOpen={isShareDialogOpen}
          onClose={() => setIsShareDialogOpen(false)}
          roomCode={collab.collabRoomId}
          isConnected={collab.isConnected}
          peerCount={collab.peerCount}
          onJoin={handleJoinRoom}
          onLeave={handleLeaveRoom}
        />
      )}
    </div>
  );
}

export default App;
