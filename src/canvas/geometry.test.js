import {
  buildShapeElement, findElementAt, getElementBounds, getElementsInRect, resizeElement, translateElement
} from './geometry';

const style = { strokeColor: '#000000', fillColor: 'transparent', lineWidth: 2 };

test('buildShapeElement normalises a rectangle dragged up and to the left', () => {
  const rectangle = buildShapeElement('rectangle', { x: 100, y: 100 }, { x: 40, y: 70 }, style);
  expect(rectangle).toMatchObject({ type: 'rectangle', x: 40, y: 70, width: 60, height: 30 });
});

test('buildShapeElement makes a square and snaps lines when constrained', () => {
  const square = buildShapeElement('rectangle', { x: 0, y: 0 }, { x: 50, y: 20 }, style, true);
  expect(square.width).toBe(square.height);

  const line = buildShapeElement('line', { x: 0, y: 0 }, { x: 100, y: 4 }, style, true);
  expect(line.endY).toBeCloseTo(0);
});

test('an unfilled shape is only hit on its outline, a filled one anywhere inside', () => {
  const outline = { ...buildShapeElement('rectangle', { x: 0, y: 0 }, { x: 100, y: 100 }, style), id: 1 };
  const filled = { ...outline, id: 2, fillColor: '#FFFFFF' };

  expect(findElementAt([outline], { x: 50, y: 50 }, 4)).toBeNull();
  expect(findElementAt([outline], { x: 1, y: 50 }, 4)).toBe(outline);
  expect(findElementAt([filled], { x: 50, y: 50 }, 4)).toBe(filled);
});

test('clicks pass through eraser strokes to what is underneath', () => {
  const rectangle = { ...buildShapeElement('rectangle', { x: 0, y: 0 }, { x: 100, y: 100 }, { ...style, fillColor: '#FFFFFF' }), id: 1 };
  const eraser = { type: 'stroke', id: 2, isEraser: true, lineWidth: 20, path: [{ x: 40, y: 50 }, { x: 60, y: 50 }] };

  expect(findElementAt([rectangle, eraser], { x: 50, y: 50 }, 4)).toBe(rectangle);
});

test('translateElement returns a moved copy and never changes the original', () => {
  const arrow = { ...buildShapeElement('arrow', { x: 0, y: 0 }, { x: 30, y: 40 }, style), id: 1 };
  const moved = translateElement(arrow, 5, 5);

  expect(moved).toMatchObject({ x: 5, y: 5, endX: 35, endY: 45 });
  expect(arrow).toMatchObject({ x: 0, y: 0, endX: 30, endY: 40 });
  expect(translateElement(arrow, 0, 0)).toBe(arrow);
});

test('resizing from a corner keeps the opposite corner where it was', () => {
  const rectangle = { ...buildShapeElement('rectangle', { x: 10, y: 10 }, { x: 110, y: 60 }, style), id: 1 };
  const resized = resizeElement(rectangle, 'se', { x: 210, y: 160 });
  const bounds = getElementBounds(resized);

  expect(bounds.left).toBeCloseTo(10);
  expect(bounds.top).toBeCloseTo(10);
  expect(bounds.right).toBeCloseTo(210);
  expect(bounds.bottom).toBeCloseTo(160);
});

test('a marquee selects only what lies wholly inside it', () => {
  const inside = { ...buildShapeElement('rectangle', { x: 10, y: 10 }, { x: 40, y: 40 }, style), id: 1 };
  const straddling = { ...buildShapeElement('rectangle', { x: 80, y: 10 }, { x: 140, y: 40 }, style), id: 2 };

  expect(getElementsInRect([inside, straddling], { x: 0, y: 0 }, { x: 100, y: 100 })).toEqual([inside]);
});
