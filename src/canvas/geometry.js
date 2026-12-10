// src/canvas/geometry.js
//
// Pure geometry for board elements: where they are, whether a point hits them,
// and how they move and resize. Nothing in here touches React or paints pixels,
// so every function can be reasoned about (and tested) on its own.
//
// Elements are immutable, which is what makes the caches below safe: a moved
// element is a new object, so a cached answer can never go stale.

export const SHAPE_TYPES = ['rectangle', 'circle', 'triangle', 'line', 'arrow'];

export const DEFAULT_STICKY_WIDTH = 180;
export const DEFAULT_STICKY_HEIGHT = 120;
const MIN_STICKY_SIZE = 80;
const MIN_SHAPE_SIZE = 4;
const MIN_IMAGE_SIZE = 24;

export const TEXT_FONT_FAMILY = '"Open Sans", Arial, sans-serif';
export const TEXT_LINE_HEIGHT = 1.2;
const DEFAULT_FONT_SIZE = 16;
const MIN_TEXT_WIDTH = 6;
// Used only where no canvas is available to measure with (unit tests).
const APPROX_CHAR_WIDTH_RATIO = 0.55;

// A stylus stroke can render wider than its nominal width at full pressure.
const MAX_PRESSURE_WIDTH_FACTOR = 1.65;
const ARROW_HEAD_REACH = 25;
// Legacy triangles are at least as tall as an equilateral one of the same base.
const EQUILATERAL_HEIGHT_RATIO = 0.866;

const DEGREES_TO_RADIANS = Math.PI / 180;
const HANDLE_DIRECTIONS = { nw: [-1, -1], ne: [1, -1], se: [1, 1], sw: [-1, 1] };
const BOX_RESIZABLE_TYPES = ['sticky', 'image', 'rectangle', 'circle', 'triangle'];

/* ------------------------------- primitives ------------------------------- */

/** A blank note centred on a board point. The caller gives it an id. */
export const buildStickyElement = (center, backgroundColor) => ({
  type: 'sticky',
  x: center.x - DEFAULT_STICKY_WIDTH / 2,
  y: center.y - DEFAULT_STICKY_HEIGHT / 2,
  width: DEFAULT_STICKY_WIDTH,
  height: DEFAULT_STICKY_HEIGHT,
  text: '',
  backgroundColor
});

/** Dimensions of a sticky note, tolerating notes saved before they resized. */
export const stickySize = (element) => ({
  width: element?.width || DEFAULT_STICKY_WIDTH,
  height: element?.height || DEFAULT_STICKY_HEIGHT
});

export const isFilled = (element) => Boolean(element.fillColor) && element.fillColor !== 'transparent';

export const rotatePoint = (point, center, degrees) => {
  if (!degrees) return point;
  const angle = degrees * DEGREES_TO_RADIANS;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const dx = point.x - center.x;
  const dy = point.y - center.y;
  return { x: center.x + dx * cos - dy * sin, y: center.y + dx * sin + dy * cos };
};

const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

const distanceToSegment = (point, start, end) => {
  const lengthSquared = (end.x - start.x) ** 2 + (end.y - start.y) ** 2;
  if (lengthSquared === 0) return distance(point, start);

  const raw = ((point.x - start.x) * (end.x - start.x) + (point.y - start.y) * (end.y - start.y)) / lengthSquared;
  const t = Math.max(0, Math.min(1, raw));
  return distance(point, { x: start.x + t * (end.x - start.x), y: start.y + t * (end.y - start.y) });
};

const boundsOfPoints = (points) => {
  let left = Infinity;
  let right = -Infinity;
  let top = Infinity;
  let bottom = -Infinity;
  for (let index = 0; index < points.length; index += 1) {
    const point = points[index];
    if (point.x < left) left = point.x;
    if (point.x > right) right = point.x;
    if (point.y < top) top = point.y;
    if (point.y > bottom) bottom = point.y;
  }
  return { left, top, right, bottom };
};

const expandBounds = (bounds, amount) => ({
  left: bounds.left - amount,
  top: bounds.top - amount,
  right: bounds.right + amount,
  bottom: bounds.bottom + amount
});

export const pointInBounds = (bounds, point, padding = 0) =>
  point.x >= bounds.left - padding &&
  point.x <= bounds.right + padding &&
  point.y >= bounds.top - padding &&
  point.y <= bounds.bottom + padding;

export const boundsIntersect = (a, b) =>
  a.left <= b.right && a.right >= b.left && a.top <= b.bottom && a.bottom >= b.top;

/** The three corners of a triangle: base-left, base-right, apex. */
export const trianglePoints = (element) => {
  const left = Math.min(element.x, element.endX);
  const right = Math.max(element.x, element.endX);
  const base = Math.max(element.y, element.endY);

  // `fit` triangles fill their box exactly. Triangles drawn before that existed
  // could stand taller than the box they were dragged out in, and keep doing so
  // so that saved boards look the same.
  const height = element.fit
    ? Math.abs(element.endY - element.y)
    : Math.max(Math.abs(element.endY - element.y), (right - left) * EQUILATERAL_HEIGHT_RATIO);

  return [
    { x: left, y: base },
    { x: right, y: base },
    { x: (left + right) / 2, y: base - height }
  ];
};

/* ----------------------------- text measurement --------------------------- */

let measureContext = null;
let textMetricsCache = new WeakMap();
let boundsCache = new WeakMap();

const getMeasureContext = () => {
  if (measureContext === null) {
    try {
      measureContext = document.createElement('canvas').getContext('2d') || false;
    } catch {
      measureContext = false;
    }
  }
  return measureContext;
};

export const textFont = (fontSize) => `${fontSize || DEFAULT_FONT_SIZE}px ${TEXT_FONT_FAMILY}`;

/**
 * How far down a DOM text box has to move for its glyphs to land exactly where
 * the canvas paints them. The canvas hangs text from the top of the em square;
 * the browser centres the font's full ascent and descent inside each line box.
 * Without this correction, text visibly jumps when an edit is committed.
 */
export const domTextOffset = (fontSize, lineHeightPx) => {
  const context = getMeasureContext();
  if (!context) return 0;

  context.font = textFont(fontSize);
  context.textBaseline = 'top';
  const metrics = context.measureText('Mg');
  const ascent = metrics?.fontBoundingBoxAscent;
  const descent = metrics?.fontBoundingBoxDescent;
  if (!Number.isFinite(ascent) || !Number.isFinite(descent)) return 0;
  return (descent - ascent - lineHeightPx) / 2;
};

/** Lines, width and height of a text element as it will be painted. */
export const measureTextBlock = (element) => {
  const cached = textMetricsCache.get(element);
  if (cached) return cached;

  const fontSize = element.fontSize || DEFAULT_FONT_SIZE;
  const lines = (element.text || '').split('\n');
  const context = getMeasureContext();

  let widest = 0;
  if (context) {
    context.font = textFont(fontSize);
    lines.forEach((line) => {
      widest = Math.max(widest, context.measureText(line).width || 0);
    });
  } else {
    lines.forEach((line) => {
      widest = Math.max(widest, line.length * fontSize * APPROX_CHAR_WIDTH_RATIO);
    });
  }

  const metrics = {
    lines,
    width: Math.max(MIN_TEXT_WIDTH, widest),
    height: fontSize * TEXT_LINE_HEIGHT * Math.max(1, lines.length)
  };
  textMetricsCache.set(element, metrics);
  return metrics;
};

/**
 * Forget every cached measurement. Called once the web font has loaded: text
 * measured before then was measured in the fallback font.
 */
export const resetMeasurements = () => {
  textMetricsCache = new WeakMap();
  boundsCache = new WeakMap();
};

/* --------------------------------- bounds --------------------------------- */

const imageCorners = (element) => {
  const center = { x: element.x + element.width / 2, y: element.y + element.height / 2 };
  return [
    { x: element.x, y: element.y },
    { x: element.x + element.width, y: element.y },
    { x: element.x + element.width, y: element.y + element.height },
    { x: element.x, y: element.y + element.height }
  ].map((corner) => rotatePoint(corner, center, element.rotation || 0));
};

const computeBounds = (element) => {
  switch (element.type) {
    case 'stroke':
      return element.path?.length ? boundsOfPoints(element.path) : null;
    case 'sticky': {
      const { width, height } = stickySize(element);
      return { left: element.x, top: element.y, right: element.x + width, bottom: element.y + height };
    }
    case 'text': {
      const { width, height } = measureTextBlock(element);
      return { left: element.x, top: element.y, right: element.x + width, bottom: element.y + height };
    }
    case 'rectangle':
      return boundsOfPoints([
        { x: element.x, y: element.y },
        { x: element.x + element.width, y: element.y + element.height }
      ]);
    case 'circle':
      return {
        left: element.x - element.radius,
        top: element.y - element.radius,
        right: element.x + element.radius,
        bottom: element.y + element.radius
      };
    case 'triangle':
      return boundsOfPoints(trianglePoints(element));
    case 'line':
    case 'arrow':
      return boundsOfPoints([{ x: element.x, y: element.y }, { x: element.endX, y: element.endY }]);
    case 'image':
      return boundsOfPoints(imageCorners(element));
    default:
      return null;
  }
};

/** The element's own extent, ignoring how thick its outline is painted. */
export const getElementBounds = (element) => {
  if (boundsCache.has(element)) return boundsCache.get(element);
  const bounds = computeBounds(element);
  boundsCache.set(element, bounds);
  return bounds;
};

const paintPadding = (element) => {
  const lineWidth = element.lineWidth || 0;
  switch (element.type) {
    case 'stroke':
      return (lineWidth * MAX_PRESSURE_WIDTH_FACTOR) / 2 + 2;
    case 'arrow':
      return lineWidth / 2 + ARROW_HEAD_REACH;
    case 'sticky':
      return 6;
    default:
      return lineWidth / 2 + 2;
  }
};

/** Everything the element can paint, for culling and for sizing an export. */
export const getPaintBounds = (element) => {
  const bounds = getElementBounds(element);
  return bounds ? expandBounds(bounds, paintPadding(element)) : null;
};

export const unionBounds = (boundsList) => {
  const valid = boundsList.filter(Boolean);
  if (valid.length === 0) return null;
  return valid.reduce((union, bounds) => ({
    left: Math.min(union.left, bounds.left),
    top: Math.min(union.top, bounds.top),
    right: Math.max(union.right, bounds.right),
    bottom: Math.max(union.bottom, bounds.bottom)
  }));
};

export const getContentBounds = (elements) => unionBounds(elements.map(getPaintBounds));

export const translateBounds = (bounds, dx, dy) => ({
  left: bounds.left + dx,
  top: bounds.top + dy,
  right: bounds.right + dx,
  bottom: bounds.bottom + dy
});

/* ------------------------------- hit testing ------------------------------ */

const isNearPath = (point, path, threshold) => {
  if (path.length === 1) return distance(point, path[0]) <= threshold;
  for (let index = 1; index < path.length; index += 1) {
    if (distanceToSegment(point, path[index - 1], path[index]) <= threshold) return true;
  }
  return false;
};

const isNearPolygonEdge = (point, corners, threshold) =>
  corners.some((corner, index) =>
    distanceToSegment(point, corner, corners[(index + 1) % corners.length]) <= threshold
  );

const isInsideTriangle = (point, [a, b, c]) => {
  const side = (p, q, r) => (p.x - r.x) * (q.y - r.y) - (q.x - r.x) * (p.y - r.y);
  const d1 = side(point, a, b);
  const d2 = side(point, b, c);
  const d3 = side(point, c, a);
  const hasNegative = d1 < 0 || d2 < 0 || d3 < 0;
  const hasPositive = d1 > 0 || d2 > 0 || d3 > 0;
  return !(hasNegative && hasPositive);
};

const rectangleCorners = (bounds) => [
  { x: bounds.left, y: bounds.top },
  { x: bounds.right, y: bounds.top },
  { x: bounds.right, y: bounds.bottom },
  { x: bounds.left, y: bounds.bottom }
];

/**
 * Whether `point` lands on the element. An unfilled shape is only "there" along
 * its outline — otherwise a large empty frame would swallow every click meant
 * for the things inside it.
 */
export const hitTestElement = (element, point, tolerance) => {
  const bounds = getElementBounds(element);
  if (!bounds) return false;

  const edgeThreshold = (element.lineWidth || 0) / 2 + tolerance;

  switch (element.type) {
    case 'sticky':
      return pointInBounds(bounds, point);
    case 'text':
      return pointInBounds(bounds, point, tolerance);
    case 'stroke':
      return pointInBounds(bounds, point, edgeThreshold) && isNearPath(point, element.path, edgeThreshold);
    case 'rectangle':
      if (isFilled(element)) return pointInBounds(bounds, point, edgeThreshold);
      return isNearPolygonEdge(point, rectangleCorners(bounds), edgeThreshold);
    case 'circle': {
      const fromCenter = distance(point, element);
      if (isFilled(element)) return fromCenter <= element.radius + edgeThreshold;
      return Math.abs(fromCenter - element.radius) <= edgeThreshold;
    }
    case 'triangle': {
      const corners = trianglePoints(element);
      if (isNearPolygonEdge(point, corners, edgeThreshold)) return true;
      return isFilled(element) && isInsideTriangle(point, corners);
    }
    case 'line':
    case 'arrow':
      return distanceToSegment(point, element, { x: element.endX, y: element.endY }) <= edgeThreshold;
    case 'image': {
      const center = { x: element.x + element.width / 2, y: element.y + element.height / 2 };
      const local = rotatePoint(point, center, -(element.rotation || 0));
      return (
        local.x >= element.x && local.x <= element.x + element.width &&
        local.y >= element.y && local.y <= element.y + element.height
      );
    }
    default:
      return false;
  }
};

/**
 * Topmost element under the point. Eraser strokes are invisible, so a click
 * passes straight through them to whatever can actually be seen.
 */
export const findElementAt = (elements, point, tolerance) => {
  for (let index = elements.length - 1; index >= 0; index -= 1) {
    const element = elements[index];
    if (element.type === 'stroke' && element.isEraser) continue;
    if (hitTestElement(element, point, tolerance)) return element;
  }
  return null;
};

/* ------------------------------ area selection ---------------------------- */

const boundsContain = (outer, inner) =>
  inner.left >= outer.left && inner.right <= outer.right &&
  inner.top >= outer.top && inner.bottom <= outer.bottom;

/** Whether any part of the segment lies inside the bounds (Liang-Barsky clipping). */
const segmentTouchesBounds = (start, end, bounds) => {
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  // For each side: how fast the segment heads out through it, and the room it starts with.
  const sides = [
    [-dx, start.x - bounds.left],
    [dx, bounds.right - start.x],
    [-dy, start.y - bounds.top],
    [dy, bounds.bottom - start.y]
  ];

  let enter = 0;
  let exit = 1;
  for (let index = 0; index < sides.length; index += 1) {
    const [speed, room] = sides[index];
    if (speed === 0) {
      if (room < 0) return false;
    } else if (speed < 0) {
      enter = Math.max(enter, room / speed);
    } else {
      exit = Math.min(exit, room / speed);
    }
    if (enter > exit) return false;
  }
  return true;
};

const pathTouchesBounds = (points, bounds, isClosed = false) => {
  if (points.length === 1) return pointInBounds(bounds, points[0]);
  const segmentCount = isClosed ? points.length : points.length - 1;
  for (let index = 0; index < segmentCount; index += 1) {
    if (segmentTouchesBounds(points[index], points[(index + 1) % points.length], bounds)) return true;
  }
  return false;
};

const circleTouchesBounds = (element, area) => {
  const nearest = {
    x: Math.max(area.left, Math.min(area.right, element.x)),
    y: Math.max(area.top, Math.min(area.bottom, element.y))
  };
  if (distance(element, nearest) > element.radius) return false;
  if (isFilled(element)) return true;
  // The outline is missed only when the whole area sits inside the ring.
  return rectangleCorners(area).some((corner) => distance(element, corner) >= element.radius);
};

/**
 * Whether any of the element shows inside `area`. This follows the same rule
 * as a click: an unfilled shape is only "there" along its outline, so a box
 * dragged out inside an empty frame does not pick the frame up.
 */
const elementTouchesArea = (element, area) => {
  const bounds = getElementBounds(element);
  if (!bounds || !boundsIntersect(bounds, area)) return false;
  if (boundsContain(area, bounds)) return true;

  const areaCorner = { x: area.left, y: area.top };
  const inkArea = expandBounds(area, (element.lineWidth || 0) / 2);

  switch (element.type) {
    case 'stroke':
      return pathTouchesBounds(element.path, inkArea);
    case 'line':
    case 'arrow':
      return segmentTouchesBounds(element, { x: element.endX, y: element.endY }, inkArea);
    case 'rectangle':
      return isFilled(element) || pathTouchesBounds(rectangleCorners(bounds), inkArea, true);
    case 'circle':
      return circleTouchesBounds(element, area);
    case 'triangle': {
      const corners = trianglePoints(element);
      if (pathTouchesBounds(corners, inkArea, true)) return true;
      // No edge is touched, so the area is either wholly inside or wholly outside.
      return isFilled(element) && isInsideTriangle(areaCorner, corners);
    }
    case 'image':
      // A turned picture fills less than its upright bounds.
      return pathTouchesBounds(imageCorners(element), area, true) || hitTestElement(element, areaCorner, 0);
    default:
      // Notes and text are solid boxes.
      return true;
  }
};

/**
 * Elements the rectangle between two corners touches, however slightly. Eraser
 * strokes are left out for the same reason a click passes through them.
 */
export const getElementsInRect = (elements, cornerA, cornerB) => {
  const area = boundsOfPoints([cornerA, cornerB]);
  return elements.filter((element) =>
    !(element.type === 'stroke' && element.isEraser) && elementTouchesArea(element, area));
};

/* -------------------------------- transforms ------------------------------ */

export const translateElement = (element, dx, dy) => {
  if (dx === 0 && dy === 0) return element;

  if (element.type === 'stroke') {
    // Spread each point so stylus pressure survives the move.
    return { ...element, path: element.path.map((point) => ({ ...point, x: point.x + dx, y: point.y + dy })) };
  }
  if (element.type === 'line' || element.type === 'arrow' || element.type === 'triangle') {
    return {
      ...element,
      x: element.x + dx,
      y: element.y + dy,
      endX: element.endX + dx,
      endY: element.endY + dy
    };
  }
  return { ...element, x: element.x + dx, y: element.y + dy };
};

export const isBoxResizable = (element) => BOX_RESIZABLE_TYPES.includes(element.type);
export const hasEndpoints = (element) => element.type === 'line' || element.type === 'arrow';

/** The box a resize acts on, plus the rotation it is drawn with. */
const getResizeBox = (element) => {
  const bounds = element.type === 'image'
    ? { left: element.x, top: element.y, right: element.x + element.width, bottom: element.y + element.height }
    : getElementBounds(element);
  return {
    x: bounds.left,
    y: bounds.top,
    width: bounds.right - bounds.left,
    height: bounds.bottom - bounds.top,
    rotation: element.type === 'image' ? element.rotation || 0 : 0
  };
};

/**
 * Handles shown on a selected element, in board coordinates.
 * `handleOffset` is how far the rotate handle floats above an image.
 */
export const getHandlePoints = (element, handleOffset = 0) => {
  if (hasEndpoints(element)) {
    return [
      { name: 'start', x: element.x, y: element.y },
      { name: 'end', x: element.endX, y: element.endY }
    ];
  }
  if (!isBoxResizable(element)) return [];

  const box = getResizeBox(element);
  const center = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  const corners = Object.entries(HANDLE_DIRECTIONS).map(([name, [dirX, dirY]]) => ({
    name,
    x: center.x + (dirX * box.width) / 2,
    y: center.y + (dirY * box.height) / 2
  }));
  const handles = element.type === 'image'
    ? [...corners, { name: 'rotate', x: center.x, y: box.y - handleOffset }]
    : corners;

  return handles.map((handle) => ({ name: handle.name, ...rotatePoint(handle, center, box.rotation) }));
};

export const hitTestHandle = (element, point, radius, handleOffset = 0) => {
  const hit = getHandlePoints(element, handleOffset).find((handle) => distance(handle, point) <= radius);
  return hit ? hit.name : null;
};

const minimumSize = (element) => {
  if (element.type === 'sticky') return MIN_STICKY_SIZE;
  if (element.type === 'image') return MIN_IMAGE_SIZE;
  return MIN_SHAPE_SIZE;
};

/**
 * Resize a box by dragging one corner, keeping the opposite corner pinned in
 * place — including for a rotated image, where "opposite corner" has to be
 * worked out in the image's own rotated frame.
 */
const resizeBox = (box, handle, pointer, { keepAspect, minSize }) => {
  const [dirX, dirY] = HANDLE_DIRECTIONS[handle];
  const center = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  const local = rotatePoint(pointer, center, -box.rotation);

  // The pinned corner, relative to the centre, in the unrotated frame.
  const anchorX = (-dirX * box.width) / 2;
  const anchorY = (-dirY * box.height) / 2;

  let width = Math.max(minSize, (local.x - center.x - anchorX) * dirX);
  let height = Math.max(minSize, (local.y - center.y - anchorY) * dirY);

  if (keepAspect) {
    const scale = Math.max(width / Math.max(box.width, 1), height / Math.max(box.height, 1));
    width = Math.max(minSize, box.width * scale);
    height = Math.max(minSize, box.height * scale);
  }

  const nextCenter = rotatePoint(
    { x: center.x + anchorX + (dirX * width) / 2, y: center.y + anchorY + (dirY * height) / 2 },
    center,
    box.rotation
  );
  return { x: nextCenter.x - width / 2, y: nextCenter.y - height / 2, width, height };
};

const applyResizeBox = (element, box) => {
  switch (element.type) {
    case 'circle':
      return { ...element, x: box.x + box.width / 2, y: box.y + box.height / 2, radius: box.width / 2 };
    case 'triangle':
      return {
        ...element,
        x: box.x,
        y: box.y,
        endX: box.x + box.width,
        endY: box.y + box.height,
        fit: true
      };
    default:
      return { ...element, x: box.x, y: box.y, width: box.width, height: box.height };
  }
};

/** A new element resized by dragging `handle` to `pointer`. */
export const resizeElement = (element, handle, pointer, { keepAspect = false } = {}) => {
  if (!isBoxResizable(element) || !HANDLE_DIRECTIONS[handle]) return element;

  // Images and circles have one true proportion; everything else is free-form
  // unless the caller asks otherwise (Shift held).
  const lockAspect = keepAspect || element.type === 'image' || element.type === 'circle';
  const box = resizeBox(getResizeBox(element), handle, pointer, {
    keepAspect: lockAspect,
    minSize: minimumSize(element)
  });
  return applyResizeBox(element, box);
};

/** A new line or arrow with one end moved to `pointer`. */
export const moveEndpoint = (element, handle, pointer) => {
  if (!hasEndpoints(element)) return element;
  return handle === 'start'
    ? { ...element, x: pointer.x, y: pointer.y }
    : { ...element, endX: pointer.x, endY: pointer.y };
};

/** Angle from an image's centre to a point, in degrees. */
export const angleFromCenter = (element, point) => {
  const center = { x: element.x + element.width / 2, y: element.y + element.height / 2 };
  return Math.atan2(point.y - center.y, point.x - center.x) / DEGREES_TO_RADIANS;
};

/** Pull `point` onto the nearest multiple of `stepDegrees` around `origin`. */
export const snapToAngle = (origin, point, stepDegrees = 45) => {
  const length = distance(origin, point);
  if (length === 0) return point;
  const step = stepDegrees * DEGREES_TO_RADIANS;
  const angle = Math.round(Math.atan2(point.y - origin.y, point.x - origin.x) / step) * step;
  return { x: origin.x + Math.cos(angle) * length, y: origin.y + Math.sin(angle) * length };
};

/**
 * Build the element for a shape dragged from `start` to `end`.
 * `constrain` (Shift) makes squares and snaps lines to 45 degree steps.
 */
export const buildShapeElement = (shape, start, end, style, constrain = false) => {
  const base = { type: shape, ...style };

  if (shape === 'circle') {
    return { ...base, x: start.x, y: start.y, radius: distance(start, end) };
  }

  if (shape === 'line' || shape === 'arrow') {
    const tip = constrain ? snapToAngle(start, end) : end;
    return { ...base, x: start.x, y: start.y, endX: tip.x, endY: tip.y };
  }

  let width = Math.abs(end.x - start.x);
  let height = Math.abs(end.y - start.y);
  if (constrain) {
    width = Math.max(width, height);
    height = width;
  }
  const left = end.x < start.x ? start.x - width : start.x;
  const top = end.y < start.y ? start.y - height : start.y;

  if (shape === 'triangle') {
    return { ...base, x: left, y: top, endX: left + width, endY: top + height, fit: true };
  }
  return { ...base, x: left, y: top, width, height };
};
