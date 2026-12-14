// src/Canvas.js
//
// The drawing surface: three stacked canvases and the pointer handling that
// drives them.
//
//   paper  the board background (grid, ruled lines, ...). Repainted only when
//          the paper or the view changes.
//   ink    every committed element. The eraser cuts through this layer alone,
//          so it can never remove the paper underneath.
//   live   whatever is in flight: the stroke under the pointer, a shape being
//          dragged out, the selection outline, the laser. It also receives all
//          pointer input.
//
// Painting is imperative and driven by refs. Routing a stroke through React
// state would re-render the component — and repaint every element — on every
// frame, which is exactly what makes a whiteboard feel sluggish as it fills up.

import React, {
  useRef, useEffect, useLayoutEffect, useState, useImperativeHandle, forwardRef, useCallback
} from 'react';
import './Canvas.css';
import { drawBoardBackground, BOARD_BACKGROUND_COLOR, getSnapSpacing, snapToGrid } from './boardBackgrounds';
import { createElementId } from './board/elementId';
import { expandToGroups } from './board/groups';
import {
  SHAPE_TYPES, buildStickyElement, getElementBounds, getContentBounds,
  unionBounds, pointInBounds, findElementAt, getElementsInRect, translateElement, hitTestHandle,
  resizeElement, moveEndpoint, angleFromCenter, snapToAngle, buildShapeElement, resetMeasurements
} from './canvas/geometry';
import {
  drawElement, drawElements, drawSelectionChrome, drawMarquee, drawLaserTrail, drawRemoteCursors,
  paintPressurePieces, applyStrokeStyle, resetRenderCaches, ROTATE_HANDLE_OFFSET
} from './canvas/renderElements';
import ZoomControls from './ZoomControls';
import BoardReadouts from './BoardReadouts';
import BoardHint from './BoardHint';
import useListeners from './hooks/useListeners';

const MIN_ZOOM = 0.2;
const MAX_ZOOM = 5;
const ZOOM_BUTTON_STEP = 1.25;
const WHEEL_ZOOM_SENSITIVITY = 0.006;
const MAX_WHEEL_ZOOM_DELTA = 60;
const WHEEL_LINE_HEIGHT = 16;
const FIT_PADDING = 72;
const MAX_FIT_ZOOM = 2;
const DEFAULT_VIEW = { scale: 1, x: 0, y: 0 };

// Distances below are in screen pixels and are divided by the zoom level
// before being compared with board coordinates.
const HIT_TOLERANCE = 6;
const MOUSE_HANDLE_RADIUS = 10;
const TOUCH_HANDLE_RADIUS = 18;
const DRAG_THRESHOLD = 3;
// A fingertip is less exact than a mouse pointer and shifts a little between
// touching the glass and lifting off it, so a tap gets more room on both counts.
const TOUCH_HIT_TOLERANCE = 14;
const TOUCH_DRAG_THRESHOLD = 8;
// A finger or stylus held still this long asks for the menu, as a right-click
// does. iOS never sends `contextmenu` for it, so the board times it itself.
const LONG_PRESS_MS = 500;
const MIN_SHAPE_SIZE = 5;
// Stylus input arrives at up to 240Hz; samples closer than this add repaint
// cost without adding visible detail.
const MIN_POINT_DISTANCE = 0.7;

const DOUBLE_CLICK_MS = 350;
// A second finger this soon after the first means "pinch", not "resting palm".
const PINCH_TAKEOVER_MS = 350;
const CURSOR_EMIT_INTERVAL_MS = 50;
const ROTATION_SNAP_DEGREES = 15;
const COORDINATE_PRECISION = 100;

const DRAW_TOOLS = ['pen', 'highlighter', 'eraser'];
const STROKE_WIDTH_FACTOR = { pen: 1, highlighter: 3, eraser: 1.5 };
// Bit set in `buttons` while the eraser end of a stylus is in contact.
const PEN_ERASER_BUTTON = 32;

// Laser pointer: an ephemeral trail for pointing during instruction. It never
// becomes an element and never enters undo history.
const LASER_TRAIL_MS = 900;

const MAX_CURSOR_SIZE = 96;
const MIN_ERASER_CURSOR = 8;
const PRECISE_LINE_CURSOR = `url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='24' height='24' viewBox='0 0 24 24'><path d='M12 0v24M0 12h24' stroke='black' stroke-width='1'/><circle cx='12' cy='12' r='1.5' fill='black'/></svg>") 12 12, crosshair`;
const LASER_CURSOR = `url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='12' height='12' viewBox='0 0 12 12'><circle cx='6' cy='6' r='2' fill='rgba(255,45,85,0.9)'/></svg>") 6 6, crosshair`;
const RESIZE_CURSORS = { nw: 'nwse-resize', se: 'nwse-resize', ne: 'nesw-resize', sw: 'nesw-resize' };

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const hitToleranceFor = (event) => (event.pointerType === 'touch' ? TOUCH_HIT_TOLERANCE : HIT_TOLERANCE);
const dragThresholdFor = (event) => (event.pointerType === 'touch' ? TOUCH_DRAG_THRESHOLD : DRAG_THRESHOLD);
const roundCoordinate =(value) => Math.round(value * COORDINATE_PRECISION) / COORDINATE_PRECISION;

/** A circle the size of the eraser, so you can see what a stroke will remove. */
const eraserCursor = (diameter) => {
  const size = Math.round(clamp(diameter, MIN_ERASER_CURSOR, MAX_CURSOR_SIZE)) + 2;
  const half = size / 2;
  return `url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='${size}' height='${size}' viewBox='0 0 ${size} ${size}'><circle cx='${half}' cy='${half}' r='${half - 1}' fill='rgba(255,255,255,0.7)' stroke='black' stroke-width='1'/></svg>") ${half} ${half}, crosshair`;
};

const isTypingTarget = (node) =>
  Boolean(node) && (node.tagName === 'TEXTAREA' || node.tagName === 'INPUT' || node.isContentEditable);

const isControlTarget = (node) =>
  Boolean(node) && ['BUTTON', 'A', 'SELECT', 'SUMMARY'].includes(node.tagName);

const Canvas = forwardRef((props, ref) => {
  const {
    selectedTool, lineWidth, elements, boardBackground, pageId, editingElementId, remoteCursors,
    isBoardSizeVisible, isFpsVisible
  } = props;

  const wrapperRef = useRef(null);
  const paperCanvasRef = useRef(null);
  const inkCanvasRef = useRef(null);
  const liveCanvasRef = useRef(null);
  const contextsRef = useRef({ paper: null, ink: null, live: null });
  const sizeRef = useRef({ width: 0, height: 0, dpr: 1 });

  // getBoundingClientRect() forces layout, so it is measured once per gesture
  // rather than once per pointer move (120-240 times a second on a tablet).
  const rectRef = useRef(null);

  // Pointer handlers and animation frames outlive the render that created
  // them, so they read props and gesture state from refs. Reading state inside
  // a handler would silently use stale values and drop fast input.
  const latestRef = useRef(props);
  const viewRef = useRef(DEFAULT_VIEW);
  const viewsByPageRef = useRef(new Map());
  const currentPageRef = useRef(pageId);
  const interactionRef = useRef(null);
  const previewRef = useRef(null);
  const selectionRef = useRef([]);
  const hoverCursorRef = useRef(null);
  const isSpaceHeldRef = useRef(false);
  const laserTrailRef = useRef([]);
  const lastClickRef = useRef(null);
  const lastCursorEmitRef = useRef(0);

  // Only one pointer may drive the board at a time. Tracking the active one is
  // what gives palm rejection (a resting hand lands as a second `touch`
  // pointer) and stops a two-finger gesture from drawing two strokes.
  const activePointerRef = useRef(null);
  const touchPointsRef = useRef(new Map());
  // The press being timed for a long press: where it started and its timer.
  const longPressRef = useRef(null);

  const dirtyRef = useRef({ paper: false, ink: false, live: false });
  const frameRef = useRef(null);

  const [zoomPercent, setZoomPercent] = useState(100);
  const [isGestureActive, setIsGestureActive] = useState(false);

  // The readouts follow the view without the board re-rendering: they are told
  // when it changes and read the refs for themselves.
  const [subscribeToView, notifyViewListeners] = useListeners();
  const getViewport = useCallback(() => ({
    width: sizeRef.current.width,
    height: sizeRef.current.height,
    scale: viewRef.current.scale
  }), []);

  useLayoutEffect(() => {
    latestRef.current = props;
  });

  /* -------------------------------- painting ------------------------------- */

  const setScreenTransform = (context) => {
    const { dpr } = sizeRef.current;
    context.setTransform(dpr, 0, 0, dpr, 0, 0);
  };

  const setBoardTransform = (context) => {
    const { dpr } = sizeRef.current;
    const view = viewRef.current;
    context.setTransform(dpr * view.scale, 0, 0, dpr * view.scale, dpr * view.x, dpr * view.y);
  };

  const clearLayer = (context) => {
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.clearRect(0, 0, context.canvas.width, context.canvas.height);
  };

  /** The part of the board currently on screen, in board coordinates. */
  const getVisibleBounds = () => {
    const { width, height } = sizeRef.current;
    const view = viewRef.current;
    return {
      left: -view.x / view.scale,
      top: -view.y / view.scale,
      right: (width - view.x) / view.scale,
      bottom: (height - view.y) / view.scale
    };
  };

  const flushRef = useRef(null);

  /** Mark layers as needing a repaint; they are painted together next frame. */
  const invalidate = useCallback((...layers) => {
    dirtyRef.current = layers.reduce((dirty, layer) => ({ ...dirty, [layer]: true }), dirtyRef.current);
    if (frameRef.current === null) {
      frameRef.current = requestAnimationFrame(() => flushRef.current?.());
    }
  }, []);

  const repaintInk = useCallback(() => invalidate('ink'), [invalidate]);

  const paintPaper = () => {
    const context = contextsRef.current.paper;
    const { width, height } = sizeRef.current;
    if (!context || width === 0 || height === 0) return;

    const view = viewRef.current;
    clearLayer(context);
    setScreenTransform(context);
    context.fillStyle = BOARD_BACKGROUND_COLOR;
    context.fillRect(0, 0, width, height);
    drawBoardBackground(context, latestRef.current.boardBackground, {
      width, height, scale: view.scale, offsetX: view.x, offsetY: view.y
    });
  };

  const paintInk = () => {
    const context = contextsRef.current.ink;
    if (!context || sizeRef.current.width === 0) return;

    const latest = latestRef.current;
    clearLayer(context);
    setBoardTransform(context);
    drawElements(context, latest.elements, {
      visibleBounds: getVisibleBounds(),
      preview: previewRef.current,
      editingId: latest.editingElementId,
      onImageLoad: repaintInk
    });

    // An eraser stroke in progress is applied straight to this layer, so what
    // you see while erasing is exactly what you get when you lift the pointer.
    const interaction = interactionRef.current;
    if (interaction?.type === 'stroke' && interaction.draft.isEraser) {
      drawElement(context, { ...interaction.draft, path: interaction.points });
    }
  };

  /**
   * What a box being dragged out selects: everything it touches, added to the
   * selection it began with when Shift is held.
   */
  const getMarqueeSelection = (marquee) => {
    const { elements } = latestRef.current;
    const touched = expandToGroups(
      elements,
      getElementsInRect(elements, marquee.start, marquee.current).map((element) => element.id)
    );
    return marquee.isAdditive ? Array.from(new Set([...selectionRef.current, ...touched])) : touched;
  };

  /** Selected elements paired with any in-flight drag, for the outline. */
  const getSelectionItems = (selected = selectionRef.current) => {
    if (selected.length === 0) return [];
    const selectedSet = new Set(selected);
    const preview = previewRef.current;
    return latestRef.current.elements
      .filter((element) => selectedSet.has(element.id))
      .map((element) => {
        const edit = preview?.get(element.id);
        if (edit?.element) return { element: edit.element };
        return edit ? { element, shift: edit } : { element };
      });
  };

  const paintLive = () => {
    const context = contextsRef.current.live;
    if (!context || sizeRef.current.width === 0) return;

    const view = viewRef.current;
    const interaction = interactionRef.current;
    const isStroke = interaction?.type === 'stroke' && !interaction.draft.isEraser;

    // A stylus stroke is painted piece by piece as samples arrive and owns the
    // layer until it ends; repainting it whole every frame at 240Hz would cost
    // more than the drawing itself.
    if (isStroke && interaction.isIncremental && !interaction.needsFullRepaint) return;

    clearLayer(context);

    if (isStroke) {
      setBoardTransform(context);
      if (interaction.isIncremental) {
        context.save();
        applyStrokeStyle(context, interaction.draft);
        interaction.nextPiece = paintPressurePieces(
          context, interaction.points, interaction.draft.lineWidth, 1, false
        );
        context.restore();
        interaction.needsFullRepaint = false;
        return;
      }
      drawElement(context, { ...interaction.draft, path: interaction.points });
    } else if (interaction?.type === 'shape' && interaction.element) {
      setBoardTransform(context);
      drawElement(context, interaction.element);
    }

    setScreenTransform(context);
    if (interaction?.type === 'marquee') {
      // Outline what the box would select as it is dragged, so letting go
      // never comes as a surprise.
      drawSelectionChrome(context, getSelectionItems(getMarqueeSelection(interaction)), view, { showHandles: false });
      drawMarquee(context, interaction.start, interaction.current, view);
    } else {
      drawSelectionChrome(context, getSelectionItems(), view);
    }
    drawRemoteCursors(context, latestRef.current.remoteCursors, view);

    const now = performance.now();
    const trail = laserTrailRef.current.filter((sample) => now - sample.t < LASER_TRAIL_MS);
    laserTrailRef.current = trail;
    if (trail.length > 0) {
      drawLaserTrail(context, trail, now, LASER_TRAIL_MS, view);
      // Keep animating until the trail has faded out completely.
      invalidate('live');
    }
  };

  flushRef.current = () => {
    frameRef.current = null;
    const dirty = dirtyRef.current;
    dirtyRef.current = { paper: false, ink: false, live: false };
    if (dirty.paper) paintPaper();
    if (dirty.ink) paintInk();
    if (dirty.live) paintLive();
  };

  /* ---------------------------------- view --------------------------------- */

  const setView = useCallback((next) => {
    const scale = clamp(next.scale, MIN_ZOOM, MAX_ZOOM);
    viewRef.current = { scale, x: next.x, y: next.y };

    const interaction = interactionRef.current;
    if (interaction?.type === 'stroke' && interaction.isIncremental) {
      interaction.needsFullRepaint = true;
    }

    invalidate('paper', 'ink', 'live');
    const percent = Math.round(scale * 100);
    setZoomPercent((previous) => (previous === percent ? previous : percent));
    notifyViewListeners();
    latestRef.current.onViewChange?.();
  }, [invalidate, notifyViewListeners]);

  /** Zoom while keeping the board point under `canvasPoint` where it is. */
  const zoomAt = useCallback((canvasPoint, nextScale) => {
    const view = viewRef.current;
    const scale = clamp(nextScale, MIN_ZOOM, MAX_ZOOM);
    const boardX = (canvasPoint.x - view.x) / view.scale;
    const boardY = (canvasPoint.y - view.y) / view.scale;
    setView({ scale, x: canvasPoint.x - boardX * scale, y: canvasPoint.y - boardY * scale });
  }, [setView]);

  const zoomByStep = useCallback((factor) => {
    const { width, height } = sizeRef.current;
    zoomAt({ x: width / 2, y: height / 2 }, viewRef.current.scale * factor);
  }, [zoomAt]);

  const zoomIn = useCallback(() => zoomByStep(ZOOM_BUTTON_STEP), [zoomByStep]);
  const zoomOut = useCallback(() => zoomByStep(1 / ZOOM_BUTTON_STEP), [zoomByStep]);
  const resetView = useCallback(() => setView(DEFAULT_VIEW), [setView]);

  const fitToContent = useCallback(() => {
    const bounds = getContentBounds(latestRef.current.elements);
    const { width, height } = sizeRef.current;
    if (!bounds || width === 0 || height === 0) {
      setView(DEFAULT_VIEW);
      return;
    }

    const contentWidth = Math.max(1, bounds.right - bounds.left);
    const contentHeight = Math.max(1, bounds.bottom - bounds.top);
    const scale = clamp(
      Math.min((width - FIT_PADDING * 2) / contentWidth, (height - FIT_PADDING * 2) / contentHeight),
      MIN_ZOOM,
      MAX_FIT_ZOOM
    );
    setView({
      scale,
      x: (width - contentWidth * scale) / 2 - bounds.left * scale,
      y: (height - contentHeight * scale) / 2 - bounds.top * scale
    });
  }, [setView]);

  /* ------------------------------ coordinates ------------------------------ */

  const getRect = () => {
    if (!rectRef.current && liveCanvasRef.current) {
      rectRef.current = liveCanvasRef.current.getBoundingClientRect();
    }
    return rectRef.current || { left: 0, top: 0 };
  };

  const toCanvasPoint = (clientX, clientY) => {
    const rect = getRect();
    return { x: clientX - rect.left, y: clientY - rect.top };
  };

  const toBoardPoint = (clientX, clientY) => {
    const point = toCanvasPoint(clientX, clientY);
    const view = viewRef.current;
    return { x: (point.x - view.x) / view.scale, y: (point.y - view.y) / view.scale };
  };

  /** Convert a screen distance into board units at the current zoom. */
  const toBoardDistance = (pixels) => pixels / viewRef.current.scale;

  /* --------------------------------- cursor -------------------------------- */

  const applyCursor = useCallback(() => {
    const canvas = liveCanvasRef.current;
    if (!canvas) return;

    const latest = latestRef.current;
    const interaction = interactionRef.current;
    const tool = latest.selectedTool;
    let cursor = 'default';

    if (interaction?.type === 'pan') cursor = 'grabbing';
    else if (isSpaceHeldRef.current || tool === 'pan') cursor = 'grab';
    else if (interaction?.type === 'move' && interaction.hasMoved) cursor = 'grabbing';
    else if (interaction?.type === 'rotate') cursor = 'grabbing';
    else if (interaction?.type === 'resize') cursor = RESIZE_CURSORS[interaction.handle];
    else if (tool === 'select') cursor = hoverCursorRef.current || 'default';
    else if (tool === 'eraser') {
      cursor = eraserCursor(latest.lineWidth * STROKE_WIDTH_FACTOR.eraser * viewRef.current.scale);
    } else if (tool === 'laser') cursor = LASER_CURSOR;
    else if (tool === 'sticky') cursor = 'cell';
    else if (tool === 'line') cursor = PRECISE_LINE_CURSOR;
    else if (tool === 'text') cursor = 'text';
    else cursor = 'crosshair';

    if (canvas.style.cursor !== cursor) canvas.style.cursor = cursor;
  }, []);

  /* -------------------------------- selection ------------------------------ */

  const setSelection = useCallback((ids) => {
    const current = selectionRef.current;
    const isSame = ids.length === current.length && ids.every((id, index) => id === current[index]);
    if (isSame) return;
    selectionRef.current = ids;
    latestRef.current.onSelectionChange?.(ids);
    invalidate('live');
  }, [invalidate]);

  const cancelInteraction = useCallback(() => {
    interactionRef.current = null;
    previewRef.current = null;
    // Ink is repainted too: an abandoned eraser stroke has already cut into it,
    // and an abandoned drag has left elements painted out of place.
    invalidate('ink', 'live');
    setIsGestureActive(false);
    applyCursor();
  }, [invalidate, applyCursor]);

  /* ------------------------------- interactions ---------------------------- */

  const makePoint = (boardPoint, sample, withPressure) => {
    const point = { x: roundCoordinate(boardPoint.x), y: roundCoordinate(boardPoint.y) };
    if (!withPressure) return point;
    // Some styluses report 0 for the first sample after hovering.
    return { ...point, p: sample.pressure > 0 ? roundCoordinate(sample.pressure) : 0.5 };
  };

  /** Erase straight onto the ink layer, from point `fromIndex` to the end. */
  const paintEraserSegment = (interaction, fromIndex) => {
    const context = contextsRef.current.ink;
    if (!context) return;
    const { points, draft } = interaction;

    context.save();
    setBoardTransform(context);
    applyStrokeStyle(context, draft);
    context.beginPath();
    if (points.length === 1) {
      context.arc(points[0].x, points[0].y, draft.lineWidth / 2, 0, Math.PI * 2);
      context.fill();
    } else {
      context.moveTo(points[fromIndex].x, points[fromIndex].y);
      for (let index = fromIndex + 1; index < points.length; index += 1) {
        context.lineTo(points[index].x, points[index].y);
      }
      context.stroke();
    }
    context.restore();
  };

  const paintIncrementalStroke = (interaction) => {
    const context = contextsRef.current.live;
    if (!context) return;
    context.save();
    setBoardTransform(context);
    applyStrokeStyle(context, interaction.draft);
    interaction.nextPiece = paintPressurePieces(
      context, interaction.points, interaction.draft.lineWidth, interaction.nextPiece, false
    );
    context.restore();
  };

  const beginStroke = (event, boardPoint, tool) => {
    const latest = latestRef.current;
    const isStylus = event.pointerType === 'pen';
    const draft = {
      type: 'stroke',
      id: createElementId(),
      color: tool === 'eraser' ? 'rgba(0,0,0,0)' : latest.strokeColor,
      lineWidth: latest.lineWidth * STROKE_WIDTH_FACTOR[tool],
      isEraser: tool === 'eraser',
      isHighlighter: tool === 'highlighter',
      hasPressure: isStylus && tool === 'pen'
    };

    // `points` is this gesture's private buffer and grows in place: copying it
    // on every sample would make a long stroke quadratic. It is handed over to
    // the committed element exactly once, on pointer-up, and never touched again.
    const interaction = {
      type: 'stroke',
      draft,
      points: [makePoint(boardPoint, event, draft.hasPressure)],
      isIncremental: draft.hasPressure,
      nextPiece: 1,
      needsFullRepaint: false
    };
    interactionRef.current = interaction;
    setSelection([]);

    if (draft.isEraser) {
      paintEraserSegment(interaction, 0);
      invalidate('live');
    } else if (interaction.isIncremental) {
      const context = contextsRef.current.live;
      if (context) clearLayer(context);
    } else {
      invalidate('live');
    }
  };

  const extendStroke = (event) => {
    const interaction = interactionRef.current;
    const { points, draft } = interaction;
    const before = points.length;
    const minDistance = toBoardDistance(MIN_POINT_DISTANCE);

    // A stylus samples far faster than the browser fires pointermove. Coalesced
    // events recover the points in between — the difference between a smooth
    // curve and a visibly faceted one on a tablet.
    const coalesced = event.nativeEvent?.getCoalescedEvents?.() ?? [];
    const samples = coalesced.length > 0 ? coalesced : [event];

    samples.forEach((sample) => {
      const boardPoint = toBoardPoint(sample.clientX, sample.clientY);
      const previous = points[points.length - 1];
      if (Math.hypot(boardPoint.x - previous.x, boardPoint.y - previous.y) < minDistance) return;
      points.push(makePoint(boardPoint, sample, draft.hasPressure));
    });

    if (points.length === before) return;

    if (draft.isEraser) paintEraserSegment(interaction, before - 1);
    else if (interaction.isIncremental && !interaction.needsFullRepaint) paintIncrementalStroke(interaction);
    else invalidate('live');
  };

  const beginMove = (ids, boardPoint) => {
    const idSet = new Set(ids);
    const bounds = unionBounds(
      latestRef.current.elements.filter((element) => idSet.has(element.id)).map(getElementBounds)
    );
    interactionRef.current = {
      type: 'move',
      ids,
      idSet,
      start: boardPoint,
      // Snapping moves the selection's top-left corner onto the grid, so a
      // multi-element selection keeps its internal layout.
      anchor: bounds ? { x: bounds.left, y: bounds.top } : boardPoint,
      dx: 0,
      dy: 0,
      hasMoved: false
    };
  };

  const isDoubleClick = (element) => {
    const last = lastClickRef.current;
    return Boolean(last) && last.id === element.id && performance.now() - last.time < DOUBLE_CLICK_MS;
  };

  const beginSelect = (event, boardPoint) => {
    const latest = latestRef.current;
    const selection = selectionRef.current;
    const handleRadius = toBoardDistance(event.pointerType === 'mouse' ? MOUSE_HANDLE_RADIUS : TOUCH_HANDLE_RADIUS);

    if (selection.length === 1) {
      const element = latest.elements.find((candidate) => candidate.id === selection[0]);
      const handle = element
        ? hitTestHandle(element, boardPoint, handleRadius, toBoardDistance(ROTATE_HANDLE_OFFSET))
        : null;

      if (handle === 'rotate') {
        interactionRef.current = {
          type: 'rotate',
          element,
          startAngle: angleFromCenter(element, boardPoint),
          startRotation: element.rotation || 0
        };
        return;
      }
      if (handle === 'start' || handle === 'end') {
        interactionRef.current = { type: 'endpoint', element, handle };
        return;
      }
      if (handle) {
        interactionRef.current = { type: 'resize', element, handle };
        return;
      }
    }

    const hit = findElementAt(latest.elements, boardPoint, toBoardDistance(hitToleranceFor(event)));
    if (hit) {
      const isEditable = hit.type === 'sticky' || hit.type === 'text';
      if (isEditable && isDoubleClick(hit)) {
        lastClickRef.current = null;
        latest.onEditElement?.(hit, { isNew: false });
        return;
      }
      lastClickRef.current = { id: hit.id, time: performance.now() };

      // Clicking any member of a group picks up the whole group.
      const unit = expandToGroups(latest.elements, [hit.id]);
      let ids = selection;
      if (event.shiftKey) {
        const unitSet = new Set(unit);
        ids = selection.includes(hit.id)
          ? selection.filter((id) => !unitSet.has(id))
          : [...selection, ...unit.filter((id) => !selection.includes(id))];
        setSelection(ids);
        if (!ids.includes(hit.id)) return;
      } else if (!selection.includes(hit.id)) {
        ids = unit;
        setSelection(ids);
      }
      beginMove(ids, boardPoint);
      return;
    }

    lastClickRef.current = null;

    // Dragging from the empty middle of a selected frame still moves it.
    if (selection.length > 0 && !event.shiftKey) {
      const selectedSet = new Set(selection);
      const bounds = unionBounds(
        latest.elements.filter((element) => selectedSet.has(element.id)).map(getElementBounds)
      );
      if (bounds && pointInBounds(bounds, boardPoint)) {
        beginMove(selection, boardPoint);
        return;
      }
    }

    if (!event.shiftKey) setSelection([]);
    interactionRef.current = {
      type: 'marquee',
      start: boardPoint,
      current: boardPoint,
      isAdditive: event.shiftKey
    };
  };

  const beginSticky = (boardPoint) => {
    const latest = latestRef.current;
    const hit = findElementAt(latest.elements, boardPoint, toBoardDistance(HIT_TOLERANCE));
    if (hit?.type === 'sticky') {
      latest.onEditElement?.(hit, { isNew: false });
      return;
    }
    const sticky = { ...buildStickyElement(boardPoint, latest.stickyNoteColor), id: createElementId() };
    latest.onAddElement(sticky);
    latest.onEditElement?.(sticky, { isNew: true });
  };

  const beginText = (boardPoint) => {
    const latest = latestRef.current;
    const hit = findElementAt(latest.elements, boardPoint, toBoardDistance(HIT_TOLERANCE));
    if (hit?.type === 'text') latest.onEditElement?.(hit, { isNew: false });
    else latest.onStartText?.(boardPoint);
  };

  const addLaserPoint = (boardPoint) => {
    laserTrailRef.current = [...laserTrailRef.current, { ...boardPoint, t: performance.now() }];
    invalidate('live');
  };

  const beginToolInteraction = (event, boardPoint) => {
    const latest = latestRef.current;
    const isPenEraser = event.pointerType === 'pen' && (event.buttons & PEN_ERASER_BUTTON) !== 0;
    const tool = isPenEraser ? 'eraser' : latest.selectedTool;

    if (DRAW_TOOLS.includes(tool)) beginStroke(event, boardPoint, tool);
    else if (tool === 'select') beginSelect(event, boardPoint);
    else if (SHAPE_TYPES.includes(tool)) {
      setSelection([]);
      interactionRef.current = { type: 'shape', shape: tool, start: boardPoint, element: null };
    } else if (tool === 'text') beginText(boardPoint);
    else if (tool === 'sticky') beginSticky(boardPoint);
    else if (tool === 'laser') addLaserPoint(boardPoint);
  };

  const beginPan = (event) => {
    interactionRef.current = {
      type: 'pan',
      startClient: { x: event.clientX, y: event.clientY },
      startView: viewRef.current
    };
  };

  const getPinchGeometry = () => {
    const [first, second] = Array.from(touchPointsRef.current.values());
    return {
      distance: Math.hypot(second.x - first.x, second.y - first.y) || 1,
      center: toCanvasPoint((first.x + second.x) / 2, (first.y + second.y) / 2)
    };
  };

  /** Two fingers down: take over from whatever the first finger had started. */
  const tryBeginPinch = () => {
    const active = activePointerRef.current;
    if (active?.type === 'pen') return false;

    const interaction = interactionRef.current;
    const isYieldingInteraction = !interaction || interaction.type === 'pan' || interaction.type === 'released';
    const isYoung = Boolean(active) && performance.now() - active.downAt < PINCH_TAKEOVER_MS;
    // A stroke that has been going for a while keeps going: the second contact
    // is far more likely a resting hand than a deliberate pinch.
    if (!isYieldingInteraction && !isYoung) return false;

    cancelInteraction();
    const { distance, center } = getPinchGeometry();
    const view = viewRef.current;
    interactionRef.current = {
      type: 'pinch',
      startDistance: distance,
      startScale: view.scale,
      // The board point under the fingers stays under them for the whole pinch.
      boardAnchor: { x: (center.x - view.x) / view.scale, y: (center.y - view.y) / view.scale }
    };
    activePointerRef.current = { id: null, type: 'touch', downAt: performance.now() };
    return true;
  };

  const updatePinch = (interaction) => {
    if (touchPointsRef.current.size < 2) return;
    const { distance, center } = getPinchGeometry();
    const scale = clamp(interaction.startScale * (distance / interaction.startDistance), MIN_ZOOM, MAX_ZOOM);
    setView({
      scale,
      x: center.x - interaction.boardAnchor.x * scale,
      y: center.y - interaction.boardAnchor.y * scale
    });
  };

  /**
   * Decide whether a new pointer should take control of the board. A stylus
   * always wins over a finger already down (the classic palm-rest case);
   * otherwise the first pointer down keeps control until it lifts.
   */
  const shouldAcceptPointer = (event) => {
    const active = activePointerRef.current;
    if (!active) return true;
    if (active.id === event.pointerId) return true;
    return event.pointerType === 'pen' && active.type !== 'pen';
  };

  const handlePointerDown = (event) => {
    // A new press, or a second finger, ends any long press being timed.
    cancelLongPress();

    // Right-click is not a drawing gesture.
    if (event.pointerType === 'mouse' && event.button === 2) return;

    // Re-measure at the start of every gesture: the board can move without a
    // resize or scroll event (the toolbar wrapping onto a second row).
    rectRef.current = null;

    // Capture every pointer so its move/up still arrives after it slides off
    // the canvas — including a rejected palm, whose lift must be seen to keep
    // the touch count right.
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      // Capture is best-effort; drawing still works without it.
    }

    if (event.pointerType === 'touch') {
      touchPointsRef.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
      if (touchPointsRef.current.size === 2 && tryBeginPinch()) {
        event.preventDefault();
        applyCursor();
        return;
      }
    }

    if (!shouldAcceptPointer(event)) return;
    event.preventDefault();

    // A stylus arriving while a finger was driving takes the board over.
    if (activePointerRef.current && activePointerRef.current.id !== event.pointerId) cancelInteraction();
    activePointerRef.current = { id: event.pointerId, type: event.pointerType, downAt: performance.now() };

    const latest = latestRef.current;
    const boardPoint = toBoardPoint(event.clientX, event.clientY);
    const isPanGesture =
      latest.selectedTool === 'pan' || isSpaceHeldRef.current || (event.pointerType === 'mouse' && event.button === 1);

    if (isPanGesture) {
      beginPan(event);
    } else if (latest.editingElementId) {
      // Clicking the board while typing finishes the text first. With the text
      // tool that click also starts the next piece of text.
      const willContinue = latest.onPointerDownWhileEditing?.(boardPoint);
      if (willContinue) beginToolInteraction(event, boardPoint);
    } else {
      beginToolInteraction(event, boardPoint);
    }

    // Only a press that has not started anything else can become a long press.
    const begun = interactionRef.current?.type;
    if (event.pointerType !== 'mouse' && (begun === 'move' || begun === 'marquee')) beginLongPress(event);

    if (latest.elements.length === 0) setIsGestureActive(true);
    applyCursor();
  };

  const emitCursor = (boardPoint) => {
    const latest = latestRef.current;
    if (!latest.onCursorMove) return;
    const now = Date.now();
    if (now - lastCursorEmitRef.current < CURSOR_EMIT_INTERVAL_MS) return;
    lastCursorEmitRef.current = now;
    latest.onCursorMove(Math.round(boardPoint.x), Math.round(boardPoint.y), latest.strokeColor);
  };

  /** Show what a click would do before it happens (mouse only). */
  const updateHoverCursor = (boardPoint) => {
    const latest = latestRef.current;
    if (latest.selectedTool !== 'select') return;

    const selection = selectionRef.current;
    let cursor = null;
    if (selection.length === 1) {
      const element = latest.elements.find((candidate) => candidate.id === selection[0]);
      const handle = element
        ? hitTestHandle(element, boardPoint, toBoardDistance(MOUSE_HANDLE_RADIUS), toBoardDistance(ROTATE_HANDLE_OFFSET))
        : null;
      if (handle === 'rotate') cursor = 'grab';
      else if (handle === 'start' || handle === 'end') cursor = 'crosshair';
      else if (handle) cursor = RESIZE_CURSORS[handle];
    }
    if (!cursor && findElementAt(latest.elements, boardPoint, toBoardDistance(HIT_TOLERANCE))) cursor = 'move';

    if (cursor !== hoverCursorRef.current) {
      hoverCursorRef.current = cursor;
      applyCursor();
    }
  };

  const updateMove = (interaction, boardPoint, event) => {
    let dx = boardPoint.x - interaction.start.x;
    let dy = boardPoint.y - interaction.start.y;

    // Ignore the jitter of an ordinary click so selecting something never
    // nudges it by a pixel.
    if (!interaction.hasMoved && Math.hypot(dx, dy) < toBoardDistance(dragThresholdFor(event))) return;

    const spacing = event.altKey ? 0 : getSnapSpacing(latestRef.current.boardBackground);
    if (spacing > 0) {
      dx = snapToGrid(interaction.anchor.x + dx, spacing) - interaction.anchor.x;
      dy = snapToGrid(interaction.anchor.y + dy, spacing) - interaction.anchor.y;
    }

    interaction.dx = dx;
    interaction.dy = dy;
    if (!interaction.hasMoved) {
      interaction.hasMoved = true;
      applyCursor();
    }
    previewRef.current = new Map(interaction.ids.map((id) => [id, { dx, dy }]));
    invalidate('ink', 'live');
  };

  const previewReplacement = (element) => {
    previewRef.current = new Map([[element.id, { element }]]);
    invalidate('ink', 'live');
  };

  const handlePointerMove = (event) => {
    if (event.pointerType === 'touch' && touchPointsRef.current.has(event.pointerId)) {
      touchPointsRef.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    }

    const interaction = interactionRef.current;
    if (interaction?.type === 'pinch') {
      updatePinch(interaction);
      return;
    }

    // Ignore stray pointers (resting palm, second finger) while one is driving.
    const active = activePointerRef.current;
    if (active && active.id !== event.pointerId) return;

    const press = longPressRef.current;
    if (press && Math.hypot(event.clientX - press.x, event.clientY - press.y) >= TOUCH_DRAG_THRESHOLD) {
      cancelLongPress();
    }

    const boardPoint = toBoardPoint(event.clientX, event.clientY);
    emitCursor(boardPoint);

    if (!interaction) {
      // The laser follows the pointer whether or not a button is held.
      if (latestRef.current.selectedTool === 'laser') addLaserPoint(boardPoint);
      else if (event.pointerType === 'mouse') updateHoverCursor(boardPoint);
      return;
    }

    switch (interaction.type) {
      case 'pan':
        setView({
          scale: interaction.startView.scale,
          x: interaction.startView.x + event.clientX - interaction.startClient.x,
          y: interaction.startView.y + event.clientY - interaction.startClient.y
        });
        break;
      case 'stroke':
        extendStroke(event);
        break;
      case 'shape': {
        const latest = latestRef.current;
        interaction.element = buildShapeElement(
          interaction.shape,
          interaction.start,
          boardPoint,
          { strokeColor: latest.strokeColor, fillColor: latest.fillColor, lineWidth: latest.lineWidth },
          event.shiftKey
        );
        invalidate('live');
        break;
      }
      case 'marquee':
        interaction.current = boardPoint;
        invalidate('live');
        break;
      case 'move':
        updateMove(interaction, boardPoint, event);
        break;
      case 'resize':
        previewReplacement(
          resizeElement(interaction.element, interaction.handle, boardPoint, { keepAspect: event.shiftKey })
        );
        break;
      case 'endpoint': {
        const { element, handle } = interaction;
        const fixedEnd = handle === 'start' ? { x: element.endX, y: element.endY } : { x: element.x, y: element.y };
        const target = event.shiftKey ? snapToAngle(fixedEnd, boardPoint) : boardPoint;
        previewReplacement(moveEndpoint(element, handle, target));
        break;
      }
      case 'rotate': {
        const raw = interaction.startRotation + angleFromCenter(interaction.element, boardPoint) - interaction.startAngle;
        const snapped = event.shiftKey ? Math.round(raw / ROTATION_SNAP_DEGREES) * ROTATION_SNAP_DEGREES : raw;
        previewReplacement({ ...interaction.element, rotation: ((snapped % 360) + 360) % 360 });
        break;
      }
      default:
        break;
    }
  };

  const isShapeLargeEnough = (element) => {
    const minimum = toBoardDistance(MIN_SHAPE_SIZE);
    if (element.type === 'circle') return element.radius >= minimum;
    const bounds = getElementBounds(element);
    return Math.hypot(bounds.right - bounds.left, bounds.bottom - bounds.top) >= minimum;
  };

  const finishInteraction = (interaction) => {
    const latest = latestRef.current;

    switch (interaction.type) {
      case 'stroke':
        latest.onAddElement({ ...interaction.draft, path: interaction.points });
        break;
      case 'shape':
        if (interaction.element && isShapeLargeEnough(interaction.element)) {
          latest.onAddElement({ ...interaction.element, id: createElementId() });
        }
        break;
      case 'marquee':
        setSelection(getMarqueeSelection(interaction));
        break;
      case 'move':
        if (interaction.hasMoved && (interaction.dx !== 0 || interaction.dy !== 0)) {
          const { idSet, dx, dy } = interaction;
          latest.onUpdateElements((current) =>
            current.map((element) => (idSet.has(element.id) ? translateElement(element, dx, dy) : element))
          );
        }
        break;
      case 'resize':
      case 'endpoint':
      case 'rotate': {
        const replacement = previewRef.current?.get(interaction.element.id)?.element;
        if (replacement) {
          latest.onUpdateElements((current) =>
            current.map((element) => (element.id === replacement.id ? replacement : element))
          );
        }
        break;
      }
      default:
        break;
    }
  };

  const handlePointerUp = (event) => {
    touchPointsRef.current.delete(event.pointerId);
    cancelLongPress();

    try {
      if (event.currentTarget.hasPointerCapture?.(event.pointerId)) {
        event.currentTarget.releasePointerCapture(event.pointerId);
      }
    } catch {
      // Releasing capture is best-effort.
    }

    const interaction = interactionRef.current;

    // After a pinch, the remaining finger must not start drawing as it lifts.
    if (interaction?.type === 'pinch' || interaction?.type === 'released') {
      const hasTouches = touchPointsRef.current.size > 0;
      interactionRef.current = hasTouches ? { type: 'released' } : null;
      if (!hasTouches) activePointerRef.current = null;
      applyCursor();
      return;
    }

    const active = activePointerRef.current;
    if (!active || active.id !== event.pointerId) return;
    activePointerRef.current = null;

    if (!interaction) {
      setIsGestureActive(false);
      return;
    }
    if (event.type === 'pointercancel') {
      cancelInteraction();
      return;
    }

    finishInteraction(interaction);
    interactionRef.current = null;
    previewRef.current = null;
    // React applies the committed change before this frame is painted, so the
    // stroke moves from the live layer to the ink layer without a flicker.
    invalidate('ink', 'live');
    setIsGestureActive(false);
    applyCursor();
  };

  /**
   * Right-click (or a long press on a touch screen). The menu acts on what is
   * under the pointer: an element that is not already selected becomes the
   * selection first, while one that is part of the selection leaves it alone,
   * so several things can be right-clicked together.
   */
  const handleContextMenu = (event) => {
    event.preventDefault();
    if (!latestRef.current.onContextMenu) return;

    // Android sends this for a long press as well. It is the press already
    // being timed, so it opens the menu now, or has opened it already.
    const press = longPressRef.current;
    if (press) {
      if (!press.hasFired) finishLongPress();
      return;
    }

    // A long press arrives part-way through a gesture. If that gesture has
    // already done something — a stroke, a drag — it wins and no menu opens.
    const interaction = interactionRef.current;
    const isResting = interaction?.type === 'move' && !interaction.hasMoved;
    const isEmptyMarquee = interaction?.type === 'marquee' && interaction.current === interaction.start;
    if (interaction && !isResting && !isEmptyMarquee) return;
    if (interaction) {
      activePointerRef.current = null;
      cancelInteraction();
    }

    openContextMenu(event.clientX, event.clientY, HIT_TOLERANCE);
  };

  const openContextMenu = (clientX, clientY, tolerance) => {
    const latest = latestRef.current;
    rectRef.current = null;
    const boardPoint = toBoardPoint(clientX, clientY);
    const hit = findElementAt(latest.elements, boardPoint, toBoardDistance(tolerance));
    const selection = selectionRef.current;

    let ids = selection;
    if (hit) {
      if (!selection.includes(hit.id)) ids = expandToGroups(latest.elements, [hit.id]);
    } else {
      const selectedSet = new Set(selection);
      const bounds = unionBounds(
        latest.elements.filter((element) => selectedSet.has(element.id)).map(getElementBounds)
      );
      // Empty space inside a multiple selection still belongs to it.
      if (!bounds || selection.length < 2 || !pointInBounds(bounds, boardPoint)) ids = [];
    }

    latest.onContextMenu?.({ clientX, clientY, boardPoint, element: hit, ids });
  };

  const cancelLongPress = () => {
    if (!longPressRef.current) return;
    clearTimeout(longPressRef.current.timer);
    longPressRef.current = null;
  };

  /** The press being timed was held still for long enough: open the menu. */
  const finishLongPress = () => {
    const press = longPressRef.current;
    if (!press || press.hasFired) return;
    clearTimeout(press.timer);

    const interaction = interactionRef.current;
    const isHeldStill = interaction?.type === 'marquee' || (interaction?.type === 'move' && !interaction.hasMoved);
    if (!isHeldStill) {
      longPressRef.current = null;
      return;
    }

    // Kept until the finger lifts, so the browser's own long-press event, where
    // it has one, is recognised as this same press and not a second request.
    longPressRef.current = { ...press, hasFired: true };
    activePointerRef.current = null;
    cancelInteraction();
    openContextMenu(press.x, press.y, press.tolerance);
  };

  const beginLongPress = (event) => {
    longPressRef.current = {
      x: event.clientX,
      y: event.clientY,
      tolerance: hitToleranceFor(event),
      hasFired: false,
      timer: setTimeout(finishLongPress, LONG_PRESS_MS)
    };
  };

  /* --------------------------------- effects ------------------------------- */

  // Canvas setup, sizing, wheel and keyboard input.
  useEffect(() => {
    const wrapper = wrapperRef.current;
    const live = liveCanvasRef.current;
    if (!wrapper || !live) return undefined;

    contextsRef.current = {
      paper: paperCanvasRef.current?.getContext('2d') ?? null,
      ink: inkCanvasRef.current?.getContext('2d') ?? null,
      live: live.getContext('2d')
    };

    const resize = () => {
      const width = wrapper.clientWidth;
      const height = wrapper.clientHeight;
      const dpr = window.devicePixelRatio || 1;
      rectRef.current = null;

      const size = sizeRef.current;
      if (size.width === width && size.height === height && size.dpr === dpr) return;
      sizeRef.current = { width, height, dpr };

      // All three layers must stay exactly the same size, or pointer
      // coordinates and painted output drift apart.
      [paperCanvasRef.current, inkCanvasRef.current, live].forEach((canvas) => {
        if (!canvas) return;
        canvas.width = Math.round(width * dpr);
        canvas.height = Math.round(height * dpr);
        canvas.style.width = `${width}px`;
        canvas.style.height = `${height}px`;
      });

      const interaction = interactionRef.current;
      if (interaction?.type === 'stroke' && interaction.isIncremental) interaction.needsFullRepaint = true;

      // Resizing a canvas wipes it. Repainting now, before the browser paints,
      // avoids a blank flash.
      paintPaper();
      paintInk();
      paintLive();
      notifyViewListeners();
    };

    const invalidateRect = () => { rectRef.current = null; };

    const handleWheel = (event) => {
      event.preventDefault();
      const unit = event.deltaMode === 1 ? WHEEL_LINE_HEIGHT : 1;
      const view = viewRef.current;

      // Ctrl/Cmd + wheel zooms; a trackpad pinch arrives as the same event.
      if (event.ctrlKey || event.metaKey) {
        const delta = clamp(event.deltaY * unit, -MAX_WHEEL_ZOOM_DELTA, MAX_WHEEL_ZOOM_DELTA);
        zoomAt(toCanvasPoint(event.clientX, event.clientY), view.scale * Math.exp(-delta * WHEEL_ZOOM_SENSITIVITY));
        return;
      }

      const isHorizontal = event.shiftKey && event.deltaX === 0;
      const dx = (isHorizontal ? event.deltaY : event.deltaX) * unit;
      const dy = (isHorizontal ? 0 : event.deltaY) * unit;
      setView({ scale: view.scale, x: view.x - dx, y: view.y - dy });
    };

    // Safari reports a trackpad pinch as gesture events rather than ctrl+wheel.
    let gestureStartScale = 1;
    const handleGestureStart = (event) => {
      event.preventDefault();
      gestureStartScale = viewRef.current.scale;
    };
    const handleGestureChange = (event) => {
      event.preventDefault();
      zoomAt(toCanvasPoint(event.clientX, event.clientY), gestureStartScale * event.scale);
    };

    // Hold Space to pan with any tool, as in most drawing software.
    const handleKeyDown = (event) => {
      if (event.code !== 'Space') return;
      if (isTypingTarget(event.target) || isControlTarget(document.activeElement)) return;
      event.preventDefault();
      if (isSpaceHeldRef.current) return;
      isSpaceHeldRef.current = true;
      applyCursor();
    };
    const releaseSpace = () => {
      if (!isSpaceHeldRef.current) return;
      isSpaceHeldRef.current = false;
      applyCursor();
    };
    const handleKeyUp = (event) => {
      if (event.code === 'Space') releaseSpace();
    };

    resize();

    // The board changes size without the window doing so — the toolbar wraps
    // onto a second row — so a window listener alone is not enough.
    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(resize) : null;
    observer?.observe(wrapper);

    window.addEventListener('resize', resize);
    window.addEventListener('scroll', invalidateRect, true);
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    window.addEventListener('blur', releaseSpace);
    live.addEventListener('wheel', handleWheel, { passive: false });
    live.addEventListener('gesturestart', handleGestureStart);
    live.addEventListener('gesturechange', handleGestureChange);

    // Text measured before the web font arrived was measured in the fallback.
    let isMounted = true;
    document.fonts?.ready?.then(() => {
      if (!isMounted) return;
      resetMeasurements();
      resetRenderCaches();
      invalidate('ink', 'live');
    });

    return () => {
      isMounted = false;
      observer?.disconnect();
      window.removeEventListener('resize', resize);
      window.removeEventListener('scroll', invalidateRect, true);
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('blur', releaseSpace);
      live.removeEventListener('wheel', handleWheel);
      live.removeEventListener('gesturestart', handleGestureStart);
      live.removeEventListener('gesturechange', handleGestureChange);
      clearTimeout(longPressRef.current?.timer);
      if (frameRef.current !== null) {
        cancelAnimationFrame(frameRef.current);
        frameRef.current = null;
      }
    };
    // The paint functions read everything from refs, so this effect never needs
    // to re-run for them.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [invalidate, setView, zoomAt, applyCursor]);

  // Each page remembers where you were looking at it.
  useLayoutEffect(() => {
    const previousPage = currentPageRef.current;
    if (previousPage === pageId) return;

    viewsByPageRef.current.set(previousPage, viewRef.current);
    currentPageRef.current = pageId;
    cancelInteraction();
    setSelection([]);
    laserTrailRef.current = [];
    setView(viewsByPageRef.current.get(pageId) || DEFAULT_VIEW);
  }, [pageId, cancelInteraction, setSelection, setView]);

  useLayoutEffect(() => {
    // Drop selected ids whose elements are gone (undo, delete, page change).
    const selection = selectionRef.current;
    if (selection.length > 0) {
      const present = new Set(elements.map((element) => element.id));
      const remaining = selection.filter((id) => present.has(id));
      if (remaining.length !== selection.length) setSelection(remaining);
    }
    invalidate('ink', 'live');
  }, [elements, editingElementId, invalidate, setSelection]);

  useLayoutEffect(() => {
    invalidate('paper');
  }, [boardBackground, invalidate]);

  useLayoutEffect(() => {
    invalidate('live');
  }, [remoteCursors, invalidate]);

  useEffect(() => {
    // A selection only means something to the select tool.
    if (selectedTool !== 'select') setSelection([]);
    if (interactionRef.current) cancelInteraction();
    hoverCursorRef.current = null;
    // Switching away from the laser clears its trail immediately rather than
    // leaving it to fade over the next tool's first stroke.
    if (selectedTool !== 'laser' && laserTrailRef.current.length > 0) {
      laserTrailRef.current = [];
      invalidate('live');
    }
    applyCursor();
  }, [selectedTool, setSelection, cancelInteraction, invalidate, applyCursor]);

  useEffect(() => {
    applyCursor();
  }, [lineWidth, zoomPercent, applyCursor]);

  useImperativeHandle(ref, () => ({
    getSelectedIds: () => selectionRef.current,
    setSelection,
    clearSelection: () => setSelection([]),
    // Eraser strokes are invisible, so there is nothing of them to select.
    selectAll: () => setSelection(
      latestRef.current.elements.filter((element) => !element.isEraser).map((element) => element.id)
    ),
    /** Board coordinates of the middle of the visible area. */
    getViewCenter: () => {
      const { width, height } = sizeRef.current;
      const view = viewRef.current;
      return { x: (width / 2 - view.x) / view.scale, y: (height / 2 - view.y) / view.scale };
    },
    /** Where a board point currently sits in the browser window. */
    boardToClient: (point) => {
      rectRef.current = null;
      const rect = getRect();
      const view = viewRef.current;
      return { x: rect.left + point.x * view.scale + view.x, y: rect.top + point.y * view.scale + view.y };
    },
    /** Where a board point sits relative to the board's own top-left corner. */
    boardToLocal: (point) => {
      const view = viewRef.current;
      return { x: point.x * view.scale + view.x, y: point.y * view.scale + view.y };
    },
    /** The board point under a position in the browser window. */
    clientToBoard: (point) => {
      rectRef.current = null;
      return toBoardPoint(point.x, point.y);
    },
    getScale: () => viewRef.current.scale,
    zoomIn,
    zoomOut,
    resetView,
    fitToContent
    // The coordinate helpers only read refs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [setSelection, zoomIn, zoomOut, resetView, fitToContent]);

  const isHintVisible = elements.length === 0 && !isGestureActive && !editingElementId;

  return (
    <div className="canvas-wrapper" ref={wrapperRef}>
      <canvas ref={paperCanvasRef} className="board-layer" aria-hidden="true" />
      <canvas ref={inkCanvasRef} className="board-layer" aria-hidden="true" />
      {/* Sits above the board and receives all pointer input, so the layers
          below are never touched directly during a gesture. */}
      <canvas
        ref={liveCanvasRef}
        className="board-layer board-layer-live"
        aria-label="Whiteboard drawing area"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        // Keeps keyboard focus where it is (the text box being typed in) and
        // stops the middle button starting the browser's own autoscroll.
        onMouseDown={(event) => event.preventDefault()}
        onContextMenu={handleContextMenu}
      />
      {isHintVisible && <BoardHint />}
      <div className="board-corner">
        <BoardReadouts
          isSizeVisible={isBoardSizeVisible}
          isFpsVisible={isFpsVisible}
          subscribeToView={subscribeToView}
          getViewport={getViewport}
        />
        <ZoomControls
          zoomPercent={zoomPercent}
          canZoomIn={zoomPercent < MAX_ZOOM * 100}
          canZoomOut={zoomPercent > MIN_ZOOM * 100}
          onZoomIn={zoomIn}
          onZoomOut={zoomOut}
          onReset={resetView}
          onFit={fitToContent}
        />
      </div>
    </div>
  );
});

export default React.memo(Canvas);
