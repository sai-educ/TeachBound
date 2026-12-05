// src/canvas/renderElements.js
//
// Painting. Every function here draws onto a 2D context it is handed and holds
// no board state of its own, so the same code paints the live board, the drag
// preview and the PNG/PDF export — which is what keeps them identical.

import {
  stickySize, trianglePoints, isFilled, measureTextBlock, textFont, getElementBounds,
  getPaintBounds, getHandlePoints, translateBounds, unionBounds, boundsIntersect, hasEndpoints,
  TEXT_FONT_FAMILY, TEXT_LINE_HEIGHT
} from './geometry';

export const STICKY_FONT_SIZE = 14;
export const STICKY_PADDING = 10;
export const STICKY_LINE_HEIGHT = 1.4;
const STICKY_RADIUS = 6;
export const STICKY_TEXT_COLOR = '#1f2937';
const STICKY_BORDER_COLOR = 'rgba(15, 23, 42, 0.16)';
const STICKY_SHADOW_COLOR = 'rgba(15, 23, 42, 0.10)';
const DEFAULT_STICKY_COLOR = '#FFFACD';

const HIGHLIGHTER_ALPHA = 0.3;
const DEFAULT_INK_COLOR = '#000000';

// A stylus reports 0..1 pressure. Mouse and finger report a constant, so they
// are drawn at nominal width.
const NOMINAL_PRESSURE = 0.5;
const MIN_PRESSURE_WIDTH_FACTOR = 0.35;
const MAX_PRESSURE_WIDTH_FACTOR = 1.65;

const ARROW_HEAD_ANGLE = Math.PI / 6;
const ARROW_HEAD_MIN = 15;
const ARROW_HEAD_MAX = 25;

export const SELECTION_COLOR = '#0f766e';
const SELECTION_FILL = 'rgba(15, 118, 110, 0.08)';
const HANDLE_RADIUS = 5;
const SELECTION_PADDING = 4;
export const ROTATE_HANDLE_OFFSET = 26;

const LASER_COLOR = '#ff2d55';
const LASER_GLOW_COLOR = 'rgba(255, 45, 85, 0.30)';
const LASER_TRAIL_WIDTH = 5;
const LASER_HEAD_RADIUS = 6;

const PLACEHOLDER_FILL = '#eef2f7';
const PLACEHOLDER_STROKE = '#cbd5e1';
const PLACEHOLDER_ERROR = '#b91c1c';

/* ---------------------------------- images -------------------------------- */

// Keyed by the image's data URL, so a pasted copy of an image shares one
// decoded bitmap with the original.
const imageCache = new Map();

/**
 * The decoded image for a data URL, starting the decode if this is the first
 * request. `onLoad` is called once when a pending image becomes drawable.
 */
const getImageEntry = (src, onLoad) => {
  let entry = imageCache.get(src);
  if (!entry) {
    const image = new window.Image();
    const created = { image, status: 'loading', listeners: new Set() };
    const settle = (status) => {
      created.status = status;
      created.listeners.forEach((listener) => listener());
      created.listeners.clear();
    };
    image.onload = () => settle('ready');
    image.onerror = () => settle('error');
    image.src = src;
    imageCache.set(src, created);
    entry = created;
  }
  if (entry.status === 'loading' && onLoad) entry.listeners.add(onLoad);
  return entry;
};

/** Resolve once every image used by these elements can be drawn (or failed). */
export const preloadImages = (elements) =>
  Promise.all(
    elements
      .filter((element) => element.type === 'image')
      .map((element) => new Promise((resolve) => {
        if (getImageEntry(element.imageData, resolve).status !== 'loading') resolve();
      }))
  );

/* --------------------------------- strokes -------------------------------- */

const midpoint = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });

/** Width multiplier for a sampled pressure value. */
const pressureToWidthFactor = (pressure) => {
  const clamped = Math.max(0, Math.min(1, pressure ?? NOMINAL_PRESSURE));
  return MIN_PRESSURE_WIDTH_FACTOR + clamped * (MAX_PRESSURE_WIDTH_FACTOR - MIN_PRESSURE_WIDTH_FACTOR);
};

/**
 * Trace a stroke as a smooth curve: each sampled point becomes the control
 * point of a quadratic between the midpoints either side of it. This rounds off
 * the corners a raw polyline shows wherever the pointer moved fast.
 * `target` is a context or a Path2D — both speak the same path commands.
 */
const traceSmoothPath = (target, points) => {
  target.moveTo(points[0].x, points[0].y);
  for (let index = 1; index < points.length - 1; index += 1) {
    const mid = midpoint(points[index], points[index + 1]);
    target.quadraticCurveTo(points[index].x, points[index].y, mid.x, mid.y);
  }
  const last = points[points.length - 1];
  target.lineTo(last.x, last.y);
};

const strokePathCache = new WeakMap();
const canUsePath2D = typeof Path2D !== 'undefined';

const strokeSmoothPath = (context, element) => {
  if (!canUsePath2D) {
    context.beginPath();
    traceSmoothPath(context, element.path);
    context.stroke();
    return;
  }
  // Building the path is the expensive part of repainting a stroke, and a
  // committed stroke never changes, so it is built exactly once.
  let path = strokePathCache.get(element);
  if (!path) {
    path = new Path2D();
    traceSmoothPath(path, element.path);
    strokePathCache.set(element, path);
  }
  context.stroke(path);
};

/**
 * Paint the pieces of a pressure-sensitive stroke, each at its own width.
 *
 * Piece `k` is the curve bending around point `k`. Pieces `fromPiece` up to
 * `untilPiece` are painted; the piece ending at the final point is a straight
 * tail, and is only correct once the stroke is finished (`includeTail`).
 * Returns the index of the next piece still to paint.
 */
export const paintPressurePieces = (context, points, baseWidth, fromPiece = 1, includeTail = true) => {
  const lastPiece = points.length - 1;
  if (lastPiece < 1) return fromPiece;

  for (let piece = Math.max(1, fromPiece); piece < lastPiece; piece += 1) {
    const start = piece === 1 ? points[0] : midpoint(points[piece - 1], points[piece]);
    const end = midpoint(points[piece], points[piece + 1]);
    context.lineWidth = baseWidth * pressureToWidthFactor(points[piece].p);
    context.beginPath();
    context.moveTo(start.x, start.y);
    context.quadraticCurveTo(points[piece].x, points[piece].y, end.x, end.y);
    context.stroke();
  }

  if (includeTail) {
    const start = lastPiece === 1 ? points[0] : midpoint(points[lastPiece - 1], points[lastPiece]);
    const pressure = ((points[lastPiece - 1].p ?? NOMINAL_PRESSURE) + (points[lastPiece].p ?? NOMINAL_PRESSURE)) / 2;
    context.lineWidth = baseWidth * pressureToWidthFactor(pressure);
    context.beginPath();
    context.moveTo(start.x, start.y);
    context.lineTo(points[lastPiece].x, points[lastPiece].y);
    context.stroke();
  }

  return Math.max(fromPiece, lastPiece);
};

/** Set up compositing, colour and line style for a stroke element. */
export const applyStrokeStyle = (context, element) => {
  context.lineCap = 'round';
  context.lineJoin = 'round';
  context.lineWidth = element.lineWidth;
  context.globalAlpha = 1;

  if (element.isEraser) {
    // Erasing punches through the ink layer; the paper is a separate layer
    // underneath, so grid lines survive.
    context.globalCompositeOperation = 'destination-out';
    context.strokeStyle = DEFAULT_INK_COLOR;
    context.fillStyle = DEFAULT_INK_COLOR;
    return;
  }

  const color = element.color || DEFAULT_INK_COLOR;
  context.strokeStyle = color;
  context.fillStyle = color;
  if (element.isHighlighter) {
    context.globalCompositeOperation = 'multiply';
    context.globalAlpha = HIGHLIGHTER_ALPHA;
  } else {
    context.globalCompositeOperation = 'source-over';
  }
};

const drawStroke = (context, element) => {
  const points = element.path;
  if (!points || points.length === 0) return;

  context.save();
  applyStrokeStyle(context, element);

  if (points.length === 1) {
    // A tap: the dot on an "i", a full stop, a decimal point.
    context.beginPath();
    context.arc(points[0].x, points[0].y, element.lineWidth / 2, 0, Math.PI * 2);
    context.fill();
  } else if (element.hasPressure) {
    paintPressurePieces(context, points, element.lineWidth);
  } else {
    strokeSmoothPath(context, element);
  }
  context.restore();
};

/* --------------------------------- shapes --------------------------------- */

const traceArrowHead = (context, element) => {
  const angle = Math.atan2(element.endY - element.y, element.endX - element.x);
  const length = Math.min(ARROW_HEAD_MAX, Math.max(ARROW_HEAD_MIN, (element.lineWidth || 1) * 3));
  [angle - ARROW_HEAD_ANGLE, angle + ARROW_HEAD_ANGLE].forEach((wing) => {
    context.moveTo(element.endX, element.endY);
    context.lineTo(element.endX - length * Math.cos(wing), element.endY - length * Math.sin(wing));
  });
};

const drawShape = (context, element) => {
  context.save();
  context.globalCompositeOperation = 'source-over';
  context.globalAlpha = 1;
  context.lineCap = 'round';
  context.lineJoin = 'round';
  context.strokeStyle = element.strokeColor || DEFAULT_INK_COLOR;
  context.lineWidth = element.lineWidth || 1;
  context.beginPath();

  let isClosed = true;
  if (element.type === 'rectangle') {
    context.rect(element.x, element.y, element.width, element.height);
  } else if (element.type === 'circle') {
    context.arc(element.x, element.y, Math.max(0, element.radius), 0, Math.PI * 2);
  } else if (element.type === 'triangle') {
    const [left, right, apex] = trianglePoints(element);
    context.moveTo(left.x, left.y);
    context.lineTo(right.x, right.y);
    context.lineTo(apex.x, apex.y);
    context.closePath();
  } else {
    isClosed = false;
    context.moveTo(element.x, element.y);
    context.lineTo(element.endX, element.endY);
    if (element.type === 'arrow') traceArrowHead(context, element);
  }

  if (isClosed && isFilled(element)) {
    context.fillStyle = element.fillColor;
    context.fill();
  }
  context.stroke();
  context.restore();
};

/* ---------------------------------- text ---------------------------------- */

const drawText = (context, element) => {
  if (!element.text) return;
  const { lines } = measureTextBlock(element);
  const lineHeight = (element.fontSize || 16) * TEXT_LINE_HEIGHT;

  context.save();
  context.globalCompositeOperation = 'source-over';
  context.globalAlpha = 1;
  context.fillStyle = element.color || DEFAULT_INK_COLOR;
  context.font = textFont(element.fontSize);
  context.textBaseline = 'top';
  context.textAlign = 'left';
  lines.forEach((line, index) => {
    context.fillText(line, element.x, element.y + index * lineHeight);
  });
  context.restore();
};

/* ------------------------------ sticky notes ------------------------------ */

const STICKY_FONT = `${STICKY_FONT_SIZE}px ${TEXT_FONT_FAMILY}`;
let stickyLinesCache = new WeakMap();

/** Forget wrapped sticky text; needed once the web font replaces the fallback. */
export const resetRenderCaches = () => {
  stickyLinesCache = new WeakMap();
};

/** Break one over-long word into pieces that each fit the note. */
const breakWord = (context, word, maxWidth) => {
  const pieces = [];
  let piece = '';
  Array.from(word).forEach((character) => {
    if (piece && context.measureText(piece + character).width > maxWidth) {
      pieces.push(piece);
      piece = character;
    } else {
      piece += character;
    }
  });
  if (piece) pieces.push(piece);
  return pieces;
};

/** Word-wrap a note's text to its width. Measured once per note, then cached. */
const wrapStickyText = (context, element) => {
  const cached = stickyLinesCache.get(element);
  if (cached) return cached;

  const maxWidth = Math.max(1, stickySize(element).width - STICKY_PADDING * 2);
  context.font = STICKY_FONT;

  const lines = [];
  (element.text || '').split('\n').forEach((paragraph) => {
    let line = '';
    paragraph.split(/(\s+)/).filter(Boolean).forEach((token) => {
      if (context.measureText(line + token).width <= maxWidth) {
        line += token;
        return;
      }
      if (line.trim()) lines.push(line.trimEnd());
      const word = token.trim();
      if (!word) {
        line = '';
        return;
      }
      const pieces = context.measureText(word).width > maxWidth
        ? breakWord(context, word, maxWidth)
        : [word];
      pieces.slice(0, -1).forEach((piece) => lines.push(piece));
      line = pieces[pieces.length - 1];
    });
    lines.push(line.trimEnd());
  });

  stickyLinesCache.set(element, lines);
  return lines;
};

const traceRoundedRect = (context, x, y, width, height, radius) => {
  context.beginPath();
  if (typeof context.roundRect === 'function') {
    context.roundRect(x, y, width, height, radius);
  } else {
    context.rect(x, y, width, height);
  }
};

const drawStickyNote = (context, element, hideText) => {
  const { width, height } = stickySize(element);
  const { x, y } = element;

  context.save();
  context.globalCompositeOperation = 'source-over';
  context.globalAlpha = 1;

  // A second offset rectangle is a far cheaper shadow than shadowBlur, which
  // re-rasterises a blur for every note on every repaint.
  context.fillStyle = STICKY_SHADOW_COLOR;
  traceRoundedRect(context, x + 1, y + 3, width, height, STICKY_RADIUS);
  context.fill();

  context.fillStyle = element.backgroundColor || DEFAULT_STICKY_COLOR;
  traceRoundedRect(context, x, y, width, height, STICKY_RADIUS);
  context.fill();
  context.strokeStyle = STICKY_BORDER_COLOR;
  context.lineWidth = 1;
  context.stroke();

  if (!hideText && element.text) {
    const lineHeight = STICKY_FONT_SIZE * STICKY_LINE_HEIGHT;
    const visibleLines = Math.max(0, Math.floor((height - STICKY_PADDING * 2) / lineHeight));
    // Centre each line of glyphs in its line box, the way the browser lays out
    // the editing textarea, so text does not jump when editing ends.
    const leading = (lineHeight - STICKY_FONT_SIZE) / 2;

    context.fillStyle = STICKY_TEXT_COLOR;
    context.font = STICKY_FONT;
    context.textBaseline = 'top';
    context.textAlign = 'left';
    wrapStickyText(context, element).slice(0, visibleLines).forEach((line, index) => {
      context.fillText(line, x + STICKY_PADDING, y + STICKY_PADDING + leading + index * lineHeight);
    });
  }
  context.restore();
};

/* ---------------------------------- image --------------------------------- */

const drawImagePlaceholder = (context, element, hasFailed) => {
  context.fillStyle = PLACEHOLDER_FILL;
  context.fillRect(element.x, element.y, element.width, element.height);
  context.strokeStyle = hasFailed ? PLACEHOLDER_ERROR : PLACEHOLDER_STROKE;
  context.lineWidth = 1.5;
  context.strokeRect(element.x, element.y, element.width, element.height);
  if (!hasFailed) return;

  context.fillStyle = PLACEHOLDER_ERROR;
  context.font = `12px ${TEXT_FONT_FAMILY}`;
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.fillText('Image unavailable', element.x + element.width / 2, element.y + element.height / 2);
};

const drawImageElement = (context, element, onImageLoad) => {
  const entry = getImageEntry(element.imageData, onImageLoad);

  context.save();
  context.globalCompositeOperation = 'source-over';
  context.globalAlpha = 1;
  if (element.rotation) {
    const centerX = element.x + element.width / 2;
    const centerY = element.y + element.height / 2;
    context.translate(centerX, centerY);
    context.rotate((element.rotation * Math.PI) / 180);
    context.translate(-centerX, -centerY);
  }

  if (entry.status === 'ready') {
    context.imageSmoothingEnabled = true;
    context.imageSmoothingQuality = 'high';
    context.drawImage(entry.image, element.x, element.y, element.width, element.height);
  } else {
    drawImagePlaceholder(context, element, entry.status === 'error');
  }
  context.restore();
};

/* ------------------------------ element dispatch -------------------------- */

/**
 * Paint one element. The context must already be in board coordinates.
 * `hideText` leaves out text that is currently open in the editing overlay.
 */
export const drawElement = (context, element, { onImageLoad, hideText = false } = {}) => {
  switch (element.type) {
    case 'stroke':
      drawStroke(context, element);
      break;
    case 'sticky':
      drawStickyNote(context, element, hideText);
      break;
    case 'text':
      if (!hideText) drawText(context, element);
      break;
    case 'image':
      drawImageElement(context, element, onImageLoad);
      break;
    default:
      drawShape(context, element);
  }
};

/**
 * Paint a list of elements in order.
 *
 * `preview` maps element ids to an in-flight edit: `{ dx, dy }` for something
 * being dragged (painted by shifting the context, so cached stroke paths are
 * reused), or `{ element }` for something being resized or rotated.
 * `visibleBounds` skips anything entirely off-screen.
 */
export const drawElements = (context, elements, { visibleBounds, preview, editingId, onImageLoad } = {}) => {
  elements.forEach((element) => {
    const edit = preview?.get(element.id);
    const target = edit?.element || element;
    const isShifted = Boolean(edit) && !edit.element;

    const bounds = getPaintBounds(target);
    if (!bounds) return;
    if (visibleBounds) {
      const placed = isShifted ? translateBounds(bounds, edit.dx, edit.dy) : bounds;
      if (!boundsIntersect(placed, visibleBounds)) return;
    }

    const options = { onImageLoad, hideText: editingId === element.id };
    if (isShifted) {
      context.save();
      context.translate(edit.dx, edit.dy);
      drawElement(context, target, options);
      context.restore();
    } else {
      drawElement(context, target, options);
    }
  });
};

/* -------------------------- overlays (screen space) ------------------------ */

const toScreen = (point, view) => ({ x: point.x * view.scale + view.x, y: point.y * view.scale + view.y });

const drawHandle = (context, point, isSolid) => {
  context.beginPath();
  context.arc(point.x, point.y, isSolid ? HANDLE_RADIUS + 1 : HANDLE_RADIUS, 0, Math.PI * 2);
  context.fillStyle = isSolid ? SELECTION_COLOR : '#ffffff';
  context.fill();
  context.lineWidth = 1.5;
  context.strokeStyle = SELECTION_COLOR;
  context.stroke();
};

const traceSelectionOutline = (context, element, shift, view) => {
  const offset = { x: shift?.dx || 0, y: shift?.dy || 0 };
  const place = (point) => toScreen({ x: point.x + offset.x, y: point.y + offset.y }, view);

  context.beginPath();
  if (element.type === 'image') {
    // Follow the rotated outline rather than its upright bounding box.
    getHandlePoints(element)
      .filter((handle) => handle.name !== 'rotate')
      .map(place)
      .forEach((corner, index) => {
        if (index === 0) context.moveTo(corner.x, corner.y);
        else context.lineTo(corner.x, corner.y);
      });
    context.closePath();
    return;
  }

  const bounds = getElementBounds(element);
  const padding = SELECTION_PADDING + ((element.lineWidth || 0) / 2) * view.scale;
  const topLeft = place({ x: bounds.left, y: bounds.top });
  const bottomRight = place({ x: bounds.right, y: bounds.bottom });
  context.rect(
    Math.round(topLeft.x - padding) + 0.5,
    Math.round(topLeft.y - padding) + 0.5,
    Math.round(bottomRight.x - topLeft.x + padding * 2),
    Math.round(bottomRight.y - topLeft.y + padding * 2)
  );
};

/** One box around everything in a group, so it reads as a single object. */
const traceGroupOutline = (context, members, view) => {
  const bounds = unionBounds(members.map(({ element, shift }) => {
    const own = getPaintBounds(element);
    return own && shift ? translateBounds(own, shift.dx || 0, shift.dy || 0) : own;
  }));
  if (!bounds) return;

  const topLeft = toScreen({ x: bounds.left, y: bounds.top }, view);
  const bottomRight = toScreen({ x: bounds.right, y: bounds.bottom }, view);
  context.beginPath();
  context.rect(
    Math.round(topLeft.x - SELECTION_PADDING) + 0.5,
    Math.round(topLeft.y - SELECTION_PADDING) + 0.5,
    Math.round(bottomRight.x - topLeft.x + SELECTION_PADDING * 2),
    Math.round(bottomRight.y - topLeft.y + SELECTION_PADDING * 2)
  );
};

/**
 * Outline the selection and, for a single element, draw its handles. Grouped
 * elements share one outline; everything else gets its own.
 * The context must be in screen space so outlines and handles stay the same
 * size on screen however far the board is zoomed.
 * `items` is `[{ element, shift }]`, where `shift` is an in-flight drag offset.
 */
export const drawSelectionChrome = (context, items, view, { showHandles = true } = {}) => {
  if (items.length === 0) return;

  context.save();
  context.globalCompositeOperation = 'source-over';
  context.globalAlpha = 1;
  context.setLineDash([]);
  context.strokeStyle = SELECTION_COLOR;
  context.lineWidth = 1.5;

  const groupIds = Array.from(new Set(items.map((item) => item.element.groupId).filter(Boolean)));
  const groups = groupIds
    .map((groupId) => items.filter((item) => item.element.groupId === groupId))
    .filter((members) => members.length > 1);
  const grouped = new Set(groups.flat());

  items.forEach((item) => {
    const { element, shift } = item;
    if (grouped.has(item) || !getElementBounds(element)) return;
    // A line is its own outline; boxing it in just adds clutter.
    if (hasEndpoints(element) && items.length === 1) return;
    traceSelectionOutline(context, element, shift, view);
    context.stroke();
  });

  groups.forEach((members) => {
    traceGroupOutline(context, members, view);
    context.stroke();
  });

  const single = items.length === 1 ? items[0] : null;
  if (showHandles && single && !single.shift) {
    const handles = getHandlePoints(single.element, ROTATE_HANDLE_OFFSET / view.scale);
    const rotate = handles.find((handle) => handle.name === 'rotate');
    if (rotate) {
      const corners = handles.filter((handle) => handle.name !== 'rotate').map((handle) => toScreen(handle, view));
      const topCenter = { x: (corners[0].x + corners[1].x) / 2, y: (corners[0].y + corners[1].y) / 2 };
      const knob = toScreen(rotate, view);
      context.beginPath();
      context.moveTo(topCenter.x, topCenter.y);
      context.lineTo(knob.x, knob.y);
      context.lineWidth = 1;
      context.stroke();
    }
    handles.forEach((handle) => drawHandle(context, toScreen(handle, view), handle.name === 'rotate'));
  }
  context.restore();
};

/** The rubber-band rectangle dragged out to select several elements. */
export const drawMarquee = (context, cornerA, cornerB, view) => {
  const a = toScreen(cornerA, view);
  const b = toScreen(cornerB, view);
  const x = Math.round(Math.min(a.x, b.x)) + 0.5;
  const y = Math.round(Math.min(a.y, b.y)) + 0.5;
  const width = Math.round(Math.abs(b.x - a.x));
  const height = Math.round(Math.abs(b.y - a.y));

  context.save();
  context.setLineDash([]);
  context.fillStyle = SELECTION_FILL;
  context.fillRect(x, y, width, height);
  context.strokeStyle = SELECTION_COLOR;
  context.lineWidth = 1;
  context.strokeRect(x, y, width, height);
  context.restore();
};

/**
 * The laser pointer's fading trail. `trail` is `[{ x, y, t }]` in board
 * coordinates; each segment fades with the age of its newer end.
 */
export const drawLaserTrail = (context, trail, now, lifetime, view) => {
  if (trail.length === 0) return;
  const points = trail.map((sample) => ({ ...toScreen(sample, view), t: sample.t }));

  context.save();
  context.globalCompositeOperation = 'source-over';
  context.lineCap = 'round';
  context.lineJoin = 'round';
  context.strokeStyle = LASER_COLOR;

  for (let index = 1; index < points.length; index += 1) {
    const opacity = Math.max(0, 1 - (now - points[index].t) / lifetime);
    context.globalAlpha = opacity * 0.85;
    context.lineWidth = LASER_TRAIL_WIDTH * (0.4 + 0.6 * opacity);
    context.beginPath();
    context.moveTo(points[index - 1].x, points[index - 1].y);
    context.lineTo(points[index].x, points[index].y);
    context.stroke();
  }

  // Head: a soft glow plus a bright core at the current position.
  const head = points[points.length - 1];
  context.globalAlpha = 1;
  context.fillStyle = LASER_GLOW_COLOR;
  context.beginPath();
  context.arc(head.x, head.y, LASER_HEAD_RADIUS * 2.4, 0, Math.PI * 2);
  context.fill();
  context.fillStyle = LASER_COLOR;
  context.beginPath();
  context.arc(head.x, head.y, LASER_HEAD_RADIUS, 0, Math.PI * 2);
  context.fill();
  context.restore();
};

/** Other people's pointers during a shared session. */
export const drawRemoteCursors = (context, cursors, view) => {
  if (!cursors) return;
  Object.values(cursors).forEach((cursor) => {
    if (!cursor) return;
    const { x, y } = toScreen(cursor, view);
    context.save();
    context.globalCompositeOperation = 'source-over';
    context.globalAlpha = 1;
    context.beginPath();
    context.moveTo(x, y);
    context.lineTo(x + 15, y + 15);
    context.lineTo(x + 5, y + 15);
    context.lineTo(x, y + 22);
    context.closePath();
    context.fillStyle = cursor.color || LASER_COLOR;
    context.fill();
    context.strokeStyle = '#ffffff';
    context.lineWidth = 1;
    context.stroke();
    context.restore();
  });
};
