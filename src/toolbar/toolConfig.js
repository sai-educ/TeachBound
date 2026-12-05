// src/toolbar/toolConfig.js
//
// What the toolbar offers. Kept as data so the toolbar, the keyboard shortcuts
// and the shortcut sheet all read from one list and cannot drift apart.

export const APP_NAME = 'Teach Bound';
export const APP_TAGLINE = 'A free digital whiteboard for teaching and learning';

export const HELP_URL = 'https://github.com/sai-educ/TeachBound#help-guide';
export const SOURCE_URL = 'https://github.com/sai-educ/TeachBound';
export const FEEDBACK_URL = 'https://forms.gle/WShMfsvVaLc34QeaA';
export const AUTHOR_URL = 'https://www.gattupalli.com/';

/** `label` names the tool to assistive tech; `short` is what fits on a button. */
export const MAIN_TOOLS = [
  { id: 'select', label: 'Select', short: 'Select', shortcut: 'V' },
  { id: 'pan', label: 'Move board', short: 'Move', shortcut: 'G' },
  { id: 'pen', label: 'Pen', short: 'Pen', shortcut: 'P' },
  { id: 'highlighter', label: 'Highlighter', short: 'Highlight', shortcut: 'H' },
  { id: 'eraser', label: 'Eraser', short: 'Eraser', shortcut: 'E' },
  { id: 'text', label: 'Text', short: 'Text', shortcut: 'T' },
  { id: 'sticky', label: 'Sticky note', short: 'Note', shortcut: 'N' },
  { id: 'laser', label: 'Laser pointer', short: 'Laser', shortcut: 'X' }
];

export const SHAPE_TOOLS = [
  { id: 'rectangle', label: 'Rectangle', shortcut: 'R' },
  { id: 'circle', label: 'Circle', shortcut: 'C' },
  { id: 'triangle', label: 'Triangle', shortcut: 'Y' },
  { id: 'line', label: 'Line', shortcut: 'L' },
  { id: 'arrow', label: 'Arrow', shortcut: 'A' }
];

export const IMAGE_SHORTCUT = 'I';

/** Single-key shortcut → tool id, for the keyboard handler. */
export const TOOL_BY_SHORTCUT = [...MAIN_TOOLS, ...SHAPE_TOOLS].reduce(
  (map, tool) => ({ ...map, [tool.shortcut.toLowerCase()]: tool.id }),
  {}
);

export const isShapeTool = (toolId) => SHAPE_TOOLS.some((tool) => tool.id === toolId);

// High-contrast ink colours: each stays legible on white paper from the back
// of a classroom.
export const STROKE_COLORS = [
  { name: 'Black', value: '#000000' },
  { name: 'Slate', value: '#475569' },
  { name: 'Red', value: '#D90429' },
  { name: 'Orange', value: '#D9480F' },
  { name: 'Green', value: '#06865F' },
  { name: 'Blue', value: '#0077B6' },
  { name: 'Purple', value: '#7209B7' },
  { name: 'Pink', value: '#C2255C' }
];

export const FILL_COLORS = [
  { name: 'No fill', value: 'transparent' },
  { name: 'White', value: '#FFFFFF' },
  { name: 'Light gray', value: '#E9EDF2' },
  { name: 'Light blue', value: '#D7EBFB' },
  { name: 'Light green', value: '#D8F1DC' },
  { name: 'Light yellow', value: '#FFF6C2' },
  { name: 'Light pink', value: '#FBDCE6' }
];

export const STICKY_NOTE_COLORS = [
  { name: 'Yellow', value: '#FFFACD' },
  { name: 'Pink', value: '#FFB6C1' },
  { name: 'Light blue', value: '#ADD8E6' },
  { name: 'Light green', value: '#90EE90' },
  { name: 'Orange', value: '#FFE4B5' },
  { name: 'Lavender', value: '#E6E6FA' }
];

export const LINE_WIDTHS = [
  { label: 'Thin', value: 2 },
  { label: 'Medium', value: 5 },
  { label: 'Thick', value: 10 },
  { label: 'Extra thick', value: 20 }
];

export const FONT_SIZES = [
  { label: 'Small', short: 'S', value: 12 },
  { label: 'Medium', short: 'M', value: 16 },
  { label: 'Large', short: 'L', value: 24 },
  { label: 'Extra large', short: 'XL', value: 32 },
  { label: 'Huge', short: 'XXL', value: 48 }
];

export const TEXT_LIST_TYPES = [
  { id: 'none', label: 'Plain text' },
  { id: 'bullet', label: 'Bulleted list' },
  { id: 'numbered', label: 'Numbered list' }
];

export const PNG_QUALITIES = [
  { scale: 1, label: 'Standard', hint: 'Smallest file' },
  { scale: 2, label: 'High', hint: 'Sharp on most screens' },
  { scale: 3, label: 'Ultra', hint: 'For printing and zooming in' }
];

/** Which option controls each tool shows in the second toolbar row. */
export const TOOL_OPTIONS = {
  pen: ['stroke', 'width'],
  highlighter: ['stroke', 'width'],
  eraser: ['width'],
  text: ['stroke', 'fontSize', 'list'],
  sticky: ['noteColor'],
  rectangle: ['stroke', 'fill', 'width'],
  circle: ['stroke', 'fill', 'width'],
  triangle: ['stroke', 'fill', 'width'],
  line: ['stroke', 'width'],
  arrow: ['stroke', 'width']
};

/** One line of guidance for tools that have nothing to configure. */
export const TOOL_HINTS = {
  select: 'Click something to select it, or drag across the board to select several. Shift-click adds to the selection; right-click for more.',
  pan: 'Drag to move around the board. Scroll to pan, and pinch or Ctrl-scroll to zoom.',
  laser: 'Move the pointer to draw attention. The trail fades on its own and is never saved.',
  eraser: 'Erases ink only — the paper underneath stays.',
  rectangle: 'Hold Shift for a perfect square.',
  triangle: 'Hold Shift for equal sides.',
  line: 'Hold Shift to snap to 45° steps.',
  arrow: 'Hold Shift to snap to 45° steps.',
  text: 'Click the board and type. Enter finishes, Shift+Enter starts a new line.',
  sticky: 'Click the board to place a note, then type.'
};
