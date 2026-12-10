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

describe('dragging a box to select', () => {
  const filledStyle = { ...style, fillColor: '#FFFFFF' };
  const idsIn = (elements, cornerA, cornerB) => getElementsInRect(elements, cornerA, cornerB).map((element) => element.id);

  test('selects everything the box touches, not only what lies wholly inside it', () => {
    const inside = { ...buildShapeElement('rectangle', { x: 10, y: 10 }, { x: 40, y: 40 }, style), id: 'inside' };
    const straddling = { ...buildShapeElement('rectangle', { x: 80, y: 10 }, { x: 140, y: 40 }, style), id: 'straddling' };
    const outside = { ...buildShapeElement('rectangle', { x: 200, y: 10 }, { x: 240, y: 40 }, style), id: 'outside' };

    expect(idsIn([inside, straddling, outside], { x: 0, y: 0 }, { x: 100, y: 100 })).toEqual(['inside', 'straddling']);
  });

  test('selects pictures and notes the box only clips, whichever way it is dragged', () => {
    const picture = { type: 'image', id: 'picture', x: 100, y: 100, width: 300, height: 200 };
    const note = { type: 'sticky', id: 'note', x: 450, y: 100, width: 180, height: 120, text: '' };
    const far = { type: 'image', id: 'far', x: 900, y: 100, width: 300, height: 200 };

    expect(idsIn([picture, note, far], { x: 380, y: 150 }, { x: 470, y: 180 })).toEqual(['picture', 'note']);
    expect(idsIn([picture, note, far], { x: 470, y: 180 }, { x: 380, y: 150 })).toEqual(['picture', 'note']);
  });

  test('selects a picture when the box is drawn entirely inside it', () => {
    const picture = { type: 'image', id: 'picture', x: 0, y: 0, width: 300, height: 200 };

    expect(idsIn([picture], { x: 100, y: 80 }, { x: 140, y: 110 })).toEqual(['picture']);
  });

  test('leaves a turned picture alone when the box only reaches its empty corner', () => {
    const turned = { type: 'image', id: 'turned', x: 0, y: 0, width: 200, height: 200, rotation: 45 };

    // The upright bounds of the turned square reach (-41, -41), but the picture itself does not.
    expect(idsIn([turned], { x: -40, y: -40 }, { x: -10, y: -10 })).toEqual([]);
    expect(idsIn([turned], { x: -40, y: 80 }, { x: 0, y: 120 })).toEqual(['turned']);
  });

  test('picks up an empty frame by its outline, and a filled one anywhere', () => {
    const frame = { ...buildShapeElement('rectangle', { x: 0, y: 0 }, { x: 300, y: 300 }, style), id: 'frame' };
    const filled = { ...buildShapeElement('rectangle', { x: 0, y: 0 }, { x: 300, y: 300 }, filledStyle), id: 'filled' };

    expect(idsIn([frame, filled], { x: 100, y: 100 }, { x: 150, y: 150 })).toEqual(['filled']);
    expect(idsIn([frame, filled], { x: 280, y: 100 }, { x: 350, y: 150 })).toEqual(['frame', 'filled']);
  });

  test('treats circles and triangles the same way', () => {
    const ring = { ...buildShapeElement('circle', { x: 0, y: 0 }, { x: 200, y: 200 }, style), id: 'ring' };
    const disc = { ...ring, id: 'disc', fillColor: '#FFFFFF' };
    const triangle = { ...buildShapeElement('triangle', { x: 400, y: 0 }, { x: 600, y: 200 }, style), id: 'triangle' };
    const solid = { ...triangle, id: 'solid', fillColor: '#FFFFFF' };
    const all = [ring, disc, triangle, solid];
    const centre = { x: ring.x, y: ring.y };

    // Inside the circle, touching nothing but the filled one.
    expect(idsIn(all, { x: centre.x - 5, y: centre.y - 5 }, { x: centre.x + 5, y: centre.y + 5 })).toEqual(['disc']);
    // Across the circle's edge.
    expect(idsIn(all, { x: centre.x, y: centre.y }, { x: centre.x + ring.radius + 10, y: centre.y + 5 })).toEqual(['ring', 'disc']);
    // In the corner of the circle's bounds, where there is no circle.
    expect(idsIn(all, { x: centre.x + ring.radius - 4, y: centre.y + ring.radius - 4 }, { x: centre.x + ring.radius - 1, y: centre.y + ring.radius - 1 })).toEqual([]);
    // Inside the triangle, touching nothing but the filled one.
    expect(idsIn(all, { x: 495, y: 150 }, { x: 505, y: 160 })).toEqual(['solid']);
    // Across the triangle's base.
    expect(idsIn(all, { x: 495, y: 190 }, { x: 505, y: 230 })).toEqual(['triangle', 'solid']);
  });

  test('selects a pen stroke or a line only where its ink is, not across its whole bounds', () => {
    const diagonal = { type: 'stroke', id: 'diagonal', lineWidth: 2, path: [{ x: 0, y: 0 }, { x: 100, y: 100 }, { x: 200, y: 200 }] };
    const line = { ...buildShapeElement('line', { x: 300, y: 0 }, { x: 500, y: 200 }, style), id: 'line' };
    const dot = { type: 'stroke', id: 'dot', lineWidth: 2, path: [{ x: 600, y: 50 }] };

    expect(idsIn([diagonal, line, dot], { x: 140, y: 10 }, { x: 190, y: 60 })).toEqual([]);
    expect(idsIn([diagonal, line, dot], { x: 90, y: 60 }, { x: 120, y: 140 })).toEqual(['diagonal']);
    expect(idsIn([diagonal, line, dot], { x: 440, y: 10 }, { x: 490, y: 60 })).toEqual([]);
    expect(idsIn([diagonal, line, dot], { x: 390, y: 60 }, { x: 420, y: 140 })).toEqual(['line']);
    expect(idsIn([diagonal, line, dot], { x: 590, y: 40 }, { x: 610, y: 60 })).toEqual(['dot']);
  });

  test('never selects an eraser stroke, and a box that touches nothing selects nothing', () => {
    const eraser = { type: 'stroke', id: 'eraser', isEraser: true, lineWidth: 20, path: [{ x: 0, y: 0 }, { x: 100, y: 0 }] };
    const note = { type: 'sticky', id: 'note', x: 300, y: 300, width: 180, height: 120, text: '' };

    expect(idsIn([eraser, note], { x: -10, y: -10 }, { x: 110, y: 10 })).toEqual([]);
    expect(idsIn([eraser, note], { x: 50, y: 50 }, { x: 50, y: 50 })).toEqual([]);
  });
});
