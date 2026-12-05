import {
  cloneElements, removeByIds, bringToFront, sendToBack, nudgeElements, setInkColor, setNoteColor,
  describeSelection, PASTE_OFFSET
} from './elementOps';
import { formatTextForList, hasMeaningfulText, nextListMarker } from './textLists';

const stroke = { type: 'stroke', id: 1, color: '#000000', lineWidth: 5, path: [{ x: 0, y: 0, p: 0.4 }, { x: 10, y: 10, p: 0.8 }] };
const rectangle = { type: 'rectangle', id: 2, x: 20, y: 20, width: 40, height: 30, strokeColor: '#000000', fillColor: 'transparent' };
const sticky = { type: 'sticky', id: 3, x: 5, y: 5, text: 'Homework', backgroundColor: '#FFFACD' };
const eraser = { type: 'stroke', id: 4, isEraser: true, lineWidth: 8, path: [{ x: 1, y: 1 }] };
const elements = [stroke, rectangle, sticky, eraser];

test('cloneElements makes shifted copies with new ids and keeps stylus pressure', () => {
  const [copy] = cloneElements([stroke]);

  expect(copy.id).not.toBe(stroke.id);
  expect(copy.path[1]).toEqual({ x: 10 + PASTE_OFFSET, y: 10 + PASTE_OFFSET, p: 0.8 });
  expect(stroke.path[1]).toEqual({ x: 10, y: 10, p: 0.8 });
});

test('nudgeElements moves only the chosen elements and leaves the rest untouched', () => {
  const moved = nudgeElements(elements, [2], 3, -4);

  expect(moved[1]).toMatchObject({ x: 23, y: 16 });
  expect(moved[0]).toBe(stroke);
  expect(rectangle).toMatchObject({ x: 20, y: 20 });
});

test('bringToFront and sendToBack reorder without changing the elements', () => {
  expect(bringToFront(elements, [1]).map((element) => element.id)).toEqual([2, 3, 4, 1]);
  expect(sendToBack(elements, [3]).map((element) => element.id)).toEqual([3, 1, 2, 4]);
  expect(removeByIds(elements, [1, 4]).map((element) => element.id)).toEqual([2, 3]);
});

test('recolouring only touches elements the colour applies to', () => {
  const inked = setInkColor(elements, [1, 2, 3, 4], '#D90429');

  expect(inked[0].color).toBe('#D90429');
  expect(inked[1].strokeColor).toBe('#D90429');
  expect(inked[2]).toBe(sticky);
  expect(inked[3]).toBe(eraser);
  expect(setNoteColor(elements, [2, 3], '#ADD8E6')[2].backgroundColor).toBe('#ADD8E6');
});

test('describeSelection reports what the selection contains', () => {
  expect(describeSelection(elements, [2, 3])).toMatchObject({
    count: 2, hasInk: true, hasFillable: true, hasSticky: true, hasText: false
  });
  expect(describeSelection(elements, [])).toMatchObject({ count: 0, hasInk: false });
});

test('list formatting re-marks each line and ignores empty lists', () => {
  expect(formatTextForList('one\ntwo', 'numbered')).toBe('1. one\n2. two');
  expect(formatTextForList('1. one\n2. two', 'bullet')).toBe('• one\n• two');
  expect(formatTextForList('• one', 'none')).toBe('one');
  expect(hasMeaningfulText('• \n1. ')).toBe(false);
  expect(nextListMarker('1. one\n2. two', 13, 'numbered')).toBe('3. ');
});
