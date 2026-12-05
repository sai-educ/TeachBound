import {
  boardReducer,
  createInitialBoard,
  createPage,
  getCurrentElements,
  canUndo,
  canRedo
} from './boardReducer';

const stroke = (id) => ({ id, type: 'stroke', path: [{ x: 0, y: 0 }] });

const apply = (state, updater, replace = false) =>
  boardReducer(state, { type: 'apply', updater, replace });

test('applying a change adds one undo step and leaves the old state untouched', () => {
  const initial = createInitialBoard();
  const next = apply(initial, (elements) => [...elements, stroke(1)]);

  expect(getCurrentElements(next)).toHaveLength(1);
  expect(getCurrentElements(initial)).toHaveLength(0);
  expect(canUndo(next)).toBe(true);
  expect(canRedo(next)).toBe(false);
});

test('a change that alters nothing does not create an undo step', () => {
  const initial = apply(createInitialBoard(), () => [stroke(1)]);
  const next = apply(initial, (elements) => elements.filter(() => true));

  expect(next).toBe(initial);
});

test('undo then redo walks the history without losing work', () => {
  const one = apply(createInitialBoard(), () => [stroke(1)]);
  const two = apply(one, (elements) => [...elements, stroke(2)]);

  const undone = boardReducer(two, { type: 'undo' });
  expect(getCurrentElements(undone)).toHaveLength(1);

  const redone = boardReducer(undone, { type: 'redo' });
  expect(getCurrentElements(redone)).toHaveLength(2);
});

test('a new change after undo discards the redo branch', () => {
  const one = apply(createInitialBoard(), () => [stroke(1)]);
  const two = apply(one, (elements) => [...elements, stroke(2)]);
  const undone = boardReducer(two, { type: 'undo' });
  const branched = apply(undone, (elements) => [...elements, stroke(3)]);

  expect(getCurrentElements(branched).map((element) => element.id)).toEqual([1, 3]);
  expect(canRedo(branched)).toBe(false);
});

test('replace swaps the current step instead of adding one', () => {
  const created = apply(createInitialBoard(), () => [{ id: 1, type: 'sticky', text: '' }]);
  const typed = apply(
    created,
    (elements) => elements.map((element) => ({ ...element, text: 'Homework' })),
    true
  );

  expect(getCurrentElements(typed)[0].text).toBe('Homework');
  // One undo removes the note entirely rather than just its text.
  expect(getCurrentElements(boardReducer(typed, { type: 'undo' }))).toHaveLength(0);
});

test('each page keeps its own contents and history', () => {
  const first = apply(createInitialBoard(), () => [stroke(1)]);
  const added = boardReducer(first, { type: 'addPage' });

  expect(added.pages).toHaveLength(2);
  expect(added.pageIndex).toBe(1);
  expect(getCurrentElements(added)).toHaveLength(0);
  expect(canUndo(added)).toBe(false);

  const back = boardReducer(added, { type: 'goToPage', index: 0 });
  expect(getCurrentElements(back)).toHaveLength(1);
});

test('the last remaining page cannot be deleted', () => {
  const initial = createInitialBoard();
  expect(boardReducer(initial, { type: 'deletePage' })).toBe(initial);
});

test('deleting a page keeps the view on a valid neighbour', () => {
  const two = boardReducer(createInitialBoard(), { type: 'addPage' });
  const three = boardReducer(two, { type: 'addPage' });
  const deleted = boardReducer(three, { type: 'deletePage', index: 2 });

  expect(deleted.pages).toHaveLength(2);
  expect(deleted.pageIndex).toBe(1);
});

test('opening a file into a blank board replaces it, otherwise appends', () => {
  const incoming = [createPage([stroke(9)])];

  const intoBlank = boardReducer(createInitialBoard(), { type: 'appendPages', pages: incoming });
  expect(intoBlank.pages).toHaveLength(1);
  expect(getCurrentElements(intoBlank)[0].id).toBe(9);

  const used = apply(createInitialBoard(), () => [stroke(1)]);
  const intoUsed = boardReducer(used, { type: 'appendPages', pages: incoming });
  expect(intoUsed.pages).toHaveLength(2);
  expect(intoUsed.pageIndex).toBe(1);
});
