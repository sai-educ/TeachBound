import { loadBoard, saveBoard } from './storage';
import { createInitialBoard, createPage, getPageElements } from './boardReducer';

const STORAGE_KEY = 'teachbound-canvas-data';
const PIXEL = 'data:image/png;base64,iVBORw0KGgo=';

// Exactly what the version before pages, groups and zoom wrote for each kind of element.
const legacyElements = [
  { type: 'stroke', id: 1, color: '#000000', lineWidth: 5, path: [{ x: 1, y: 1 }, { x: 9, y: 9 }], isEraser: false, isHighlighter: false },
  { type: 'stroke', id: 2, color: '#D90429', lineWidth: 15, path: [{ x: 1, y: 5 }, { x: 9, y: 5 }], isEraser: false, isHighlighter: true },
  { type: 'stroke', id: 3, color: 'rgba(0,0,0,0)', lineWidth: 7.5, path: [{ x: 2, y: 2 }, { x: 4, y: 4 }], isEraser: true, isHighlighter: false },
  { type: 'text', id: 4, x: 10, y: 10, text: 'Fractions', color: '#000000', fontSize: 24, listType: 'none' },
  { type: 'sticky', id: 5, x: 40, y: 40, text: 'Homework', backgroundColor: '#FFFACD' },
  { type: 'rectangle', id: 6, x: 0, y: 0, width: 80, height: 40, strokeColor: '#000000', fillColor: 'transparent', lineWidth: 5 },
  { type: 'circle', id: 7, x: 50, y: 50, radius: 20, strokeColor: '#000000', fillColor: '#FFFFFF', lineWidth: 5 },
  { type: 'triangle', id: 8, x: 0, y: 0, endX: 30, endY: 30, strokeColor: '#000000', fillColor: 'transparent', lineWidth: 5 },
  { type: 'line', id: 9, x: 0, y: 0, endX: 30, endY: 0, strokeColor: '#000000', fillColor: 'transparent', lineWidth: 5 },
  { type: 'arrow', id: 10, x: 0, y: 0, endX: 0, endY: 30, strokeColor: '#000000', fillColor: 'transparent', lineWidth: 5 },
  { type: 'image', id: 11, x: 5, y: 5, width: 100, height: 60, rotation: 0, imageData: PIXEL }
];

beforeEach(() => {
  localStorage.clear();
});

test('opens a board saved by the previous version without losing anything', () => {
  localStorage.setItem(STORAGE_KEY, JSON.stringify({
    history: [[], legacyElements.slice(0, 3), legacyElements],
    historyStep: 2,
    timestamp: 1700000000000
  }));

  const board = loadBoard();

  expect(board.pages).toHaveLength(1);
  expect(getPageElements(board.pages[0])).toEqual(legacyElements);
});

test('opens the step the previous version was showing, not a later undone one', () => {
  localStorage.setItem(STORAGE_KEY, JSON.stringify({
    history: [[], legacyElements.slice(0, 3), legacyElements],
    historyStep: 1
  }));

  expect(getPageElements(loadBoard().pages[0])).toEqual(legacyElements.slice(0, 3));
});

test('a saved board reads back the same, groups included', () => {
  const grouped = [
    { ...legacyElements[3], groupId: 77 },
    { ...legacyElements[4], groupId: 77 },
    legacyElements[5]
  ];
  expect(saveBoard(createInitialBoard([createPage(grouped), createPage([])]))).toEqual({ ok: true });

  const board = loadBoard();

  expect(board.pages).toHaveLength(2);
  expect(getPageElements(board.pages[0])).toEqual(grouped);
});

test('drops malformed elements and unusable group ids instead of failing to load', () => {
  localStorage.setItem(STORAGE_KEY, JSON.stringify({
    version: 2,
    pageIndex: 0,
    pages: [{
      elements: [
        { type: 'sticky', id: 1, x: 0, y: 0, text: 'Kept', groupId: { not: 'an id' } },
        { type: 'image', id: 2, x: 0, y: 0, width: 10, height: 10, imageData: 'https://example.com/tracker.png' },
        { type: 'unknown', id: 3 },
        null
      ]
    }]
  }));

  expect(getPageElements(loadBoard().pages[0])).toEqual([{ type: 'sticky', id: 1, x: 0, y: 0, text: 'Kept' }]);
});

test('returns nothing usable for corrupt data rather than throwing', () => {
  localStorage.setItem(STORAGE_KEY, '{not json');
  const error = jest.spyOn(console, 'error').mockImplementation(() => {});

  expect(loadBoard()).toBeNull();

  error.mockRestore();
});
