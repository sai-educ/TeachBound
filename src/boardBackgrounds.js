// src/boardBackgrounds.js
//
// Board backgrounds are painted onto their own layer beneath every element, and
// again onto the offscreen canvas during PNG/PDF export so what you see is what
// you get. They are pure drawing functions with no React involvement.

export const BOARD_BACKGROUND_COLOR = '#ffffff';

const GRID_SPACING = 40;
const GRAPH_MINOR_SPACING = 20;
const GRAPH_MAJOR_EVERY = 5;
const RULED_LINE_SPACING = 36;
const RULED_MARGIN_X = 72;
const DOT_SPACING = 28;
const DOT_RADIUS = 1.4;

// Handwriting practice: a tall body between baselines, with a dashed midline.
const HANDWRITING_BAND_HEIGHT = 64;
const HANDWRITING_MID_RATIO = 0.5;

// Music staff: five lines per stave, then a gap before the next stave.
const STAFF_LINE_SPACING = 12;
const STAFF_LINES = 5;
const STAFF_GAP = 46;

const LINE_COLOR = '#d6e0ee';
const STRONG_LINE_COLOR = '#b8c9de';
const MARGIN_COLOR = '#f0b8b8';
const DOT_COLOR = '#c3cfdd';
const STAFF_COLOR = '#b0b8c4';

/**
 * The set offered in the toolbar. `id` is what gets persisted, so treat these
 * values as stable.
 */
export const BOARD_BACKGROUNDS = [
  { id: 'blank', label: 'Blank', hint: 'Plain white board' },
  { id: 'grid', label: 'Grid', hint: 'Even squares for layout and diagrams' },
  { id: 'graph', label: 'Graph', hint: 'Fine squares with bold every 5th line' },
  { id: 'ruled', label: 'Ruled', hint: 'Notebook lines with a margin' },
  { id: 'handwriting', label: 'Handwriting', hint: 'Baselines with a dashed midline' },
  { id: 'dots', label: 'Dots', hint: 'Dot grid for sketching and bullet layouts' },
  { id: 'staff', label: 'Music staff', hint: 'Five-line staves for notation' }
];

export const DEFAULT_BOARD_BACKGROUND = 'blank';

const isKnown = (id) => BOARD_BACKGROUNDS.some((option) => option.id === id);

export const normalizeBackgroundId = (id) =>
  isKnown(id) ? id : DEFAULT_BOARD_BACKGROUND;

// Lines closer together than this on screen turn into grey mush, so a pattern
// thins itself out (every 2nd, 4th, ... line) as the board zooms out.
const MIN_SCREEN_SPACING = 7;

/** Smallest power-of-two multiple of `spacing` that stays readable on screen. */
const readableSpacing = (spacing, scale) => {
  let multiple = 1;
  while (spacing * multiple * scale < MIN_SCREEN_SPACING) multiple *= 2;
  return spacing * multiple;
};

/**
 * Screen positions of every repeat of a pattern that falls inside the viewport.
 * `phase` shifts the pattern in board units (a stave that starts 46px down).
 * `lead` extends the range above/left of the viewport, for a repeat that starts
 * off-screen but is tall enough to reach into view.
 */
const screenPositions = ({ spacing, scale, offset, extent, phase = 0, lead = 0 }) => {
  const step = spacing * scale;
  const origin = offset + phase * scale;
  const first = Math.ceil((-lead - origin) / step);
  const positions = [];
  for (let index = first; index * step + origin <= extent; index += 1) {
    positions.push(index * step + origin);
  }
  return positions;
};

/** Snap to the pixel grid so a 1px line is exactly 1px, not a 2px blur. */
const crisp = (value) => Math.round(value) + 0.5;

const strokeLines = (context, { positions, vertical, length, color, width = 1, dashed = false }) => {
  context.strokeStyle = color;
  context.lineWidth = width;
  context.setLineDash(dashed ? [4, 6] : []);
  context.beginPath();
  positions.forEach((position) => {
    const snapped = crisp(position);
    if (vertical) {
      context.moveTo(snapped, 0);
      context.lineTo(snapped, length);
    } else {
      context.moveTo(0, snapped);
      context.lineTo(length, snapped);
    }
  });
  context.stroke();
  context.setLineDash([]);
};

const drawGrid = (context, viewport, spacing, color, width = 1) => {
  const readable = readableSpacing(spacing, viewport.scale);
  strokeLines(context, {
    positions: screenPositions({
      spacing: readable, scale: viewport.scale, offset: viewport.offsetX, extent: viewport.width
    }),
    vertical: true, length: viewport.height, color, width
  });
  strokeLines(context, {
    positions: screenPositions({
      spacing: readable, scale: viewport.scale, offset: viewport.offsetY, extent: viewport.height
    }),
    vertical: false, length: viewport.width, color, width
  });
};

const drawGraph = (context, viewport) => {
  const majorSpacing = GRAPH_MINOR_SPACING * GRAPH_MAJOR_EVERY;
  // Once the fine squares would be thinned out they stop meaning "graph paper",
  // so only the bold lines are kept.
  if (GRAPH_MINOR_SPACING * viewport.scale >= MIN_SCREEN_SPACING) {
    drawGrid(context, viewport, GRAPH_MINOR_SPACING, LINE_COLOR);
  }
  drawGrid(context, viewport, majorSpacing, STRONG_LINE_COLOR, 1.4);
};

const drawRuled = (context, viewport) => {
  strokeLines(context, {
    positions: screenPositions({
      spacing: readableSpacing(RULED_LINE_SPACING, viewport.scale),
      scale: viewport.scale, offset: viewport.offsetY, extent: viewport.height
    }),
    vertical: false, length: viewport.width, color: LINE_COLOR
  });

  // Left margin rule, as on notebook paper.
  const marginX = RULED_MARGIN_X * viewport.scale + viewport.offsetX;
  if (marginX < 0 || marginX > viewport.width) return;
  strokeLines(context, {
    positions: [marginX], vertical: true, length: viewport.height, color: MARGIN_COLOR, width: 1.4
  });
};

const drawHandwriting = (context, viewport) => {
  const band = readableSpacing(HANDWRITING_BAND_HEIGHT, viewport.scale);
  const shared = { scale: viewport.scale, offset: viewport.offsetY, extent: viewport.height };

  strokeLines(context, {
    positions: screenPositions({ ...shared, spacing: band }),
    vertical: false, length: viewport.width, color: STRONG_LINE_COLOR, width: 1.2
  });
  strokeLines(context, {
    positions: screenPositions({ ...shared, spacing: band, phase: band * HANDWRITING_MID_RATIO }),
    vertical: false, length: viewport.width, color: LINE_COLOR, dashed: true
  });
};

const drawDots = (context, viewport) => {
  const spacing = readableSpacing(DOT_SPACING, viewport.scale);
  const columns = screenPositions({
    spacing, scale: viewport.scale, offset: viewport.offsetX, extent: viewport.width
  });
  const rows = screenPositions({
    spacing, scale: viewport.scale, offset: viewport.offsetY, extent: viewport.height
  });
  const radius = DOT_RADIUS * Math.min(1.6, Math.max(0.8, viewport.scale));

  context.fillStyle = DOT_COLOR;
  context.beginPath();
  rows.forEach((y) => {
    columns.forEach((x) => {
      context.moveTo(x + radius, y);
      context.arc(x, y, radius, 0, Math.PI * 2);
    });
  });
  context.fill();
};

const drawStaff = (context, viewport) => {
  // Staff lines closer than a few pixels are unreadable as notation.
  if (STAFF_LINE_SPACING * viewport.scale < 3) return;

  const staveHeight = STAFF_LINE_SPACING * (STAFF_LINES - 1);
  const stride = staveHeight + STAFF_GAP;
  const staveTops = screenPositions({
    spacing: stride, scale: viewport.scale, offset: viewport.offsetY,
    extent: viewport.height, phase: STAFF_GAP, lead: staveHeight * viewport.scale
  });

  const lines = staveTops.flatMap((top) =>
    Array.from({ length: STAFF_LINES }, (_unused, line) => top + line * STAFF_LINE_SPACING * viewport.scale)
  );
  strokeLines(context, { positions: lines, vertical: false, length: viewport.width, color: STAFF_COLOR });
};

const RENDERERS = {
  blank: () => {},
  grid: (context, viewport) => drawGrid(context, viewport, GRID_SPACING, LINE_COLOR),
  graph: drawGraph,
  ruled: drawRuled,
  handwriting: drawHandwriting,
  dots: drawDots,
  staff: drawStaff
};

/**
 * Paint the board background for the visible part of an unbounded board.
 *
 * The context must be in screen space (CSS pixels). `viewport` says how the
 * board maps onto it: a board coordinate `b` lands at `b * scale + offset`.
 * Patterns are positioned from board coordinates, so they stay locked to the
 * drawing as it pans and zooms, but are stroked in screen space so lines stay
 * one crisp pixel wide at every zoom level.
 */
export const drawBoardBackground = (context, backgroundId, viewport) => {
  const render = RENDERERS[normalizeBackgroundId(backgroundId)];
  if (!render || viewport.width <= 0 || viewport.height <= 0 || !(viewport.scale > 0)) return;

  context.save();
  context.globalCompositeOperation = 'source-over';
  context.globalAlpha = 1;
  render(context, viewport);
  context.restore();
};

/**
 * Spacing that dragged elements should snap to for a given background, or 0
 * when the paper has no grid to align against. Snapping only makes sense when
 * the user can actually see the lines they are snapping to.
 */
const SNAP_SPACING = {
  grid: GRID_SPACING,
  graph: GRAPH_MINOR_SPACING,
  dots: DOT_SPACING
};

export const getSnapSpacing = (backgroundId) =>
  SNAP_SPACING[normalizeBackgroundId(backgroundId)] || 0;

/** Snap a coordinate to the nearest gridline; a spacing of 0 is a no-op. */
export const snapToGrid = (value, spacing) =>
  spacing > 0 ? Math.round(value / spacing) * spacing : value;
