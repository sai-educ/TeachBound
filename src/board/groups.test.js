import {
  expandToGroups, groupElements, ungroupElements, describeGrouping, detachGroups
} from './groups';
import { cloneElements } from './elementOps';

const note = { type: 'sticky', id: 1, x: 0, y: 0, text: 'Plan', backgroundColor: '#FFFACD' };
const box = { type: 'rectangle', id: 2, x: 20, y: 20, width: 40, height: 30, strokeColor: '#000000' };
const label = { type: 'text', id: 3, x: 60, y: 60, text: 'Step 1', fontSize: 16, color: '#000000' };
const eraser = { type: 'stroke', id: 4, isEraser: true, lineWidth: 8, path: [{ x: 1, y: 1 }] };
const elements = [note, box, label, eraser];

test('groupElements ties the chosen elements together without changing the originals', () => {
  const grouped = groupElements(elements, [1, 2], 'g1');

  expect(grouped[0]).toEqual({ ...note, groupId: 'g1' });
  expect(grouped[1]).toEqual({ ...box, groupId: 'g1' });
  expect(grouped[2]).toBe(label);
  expect(note.groupId).toBeUndefined();
});

test('groupElements needs at least two elements and never includes eraser strokes', () => {
  expect(groupElements(elements, [1], 'g1')).toBe(elements);
  expect(groupElements(elements, [1, 4], 'g1')).toBe(elements);

  const grouped = groupElements(elements, [1, 2, 4], 'g1');
  expect(grouped[3]).toBe(eraser);
});

test('expandToGroups adds the rest of a group when one member is picked', () => {
  const grouped = groupElements(elements, [1, 3], 'g1');

  expect(expandToGroups(grouped, [3])).toEqual([3, 1]);
  expect(expandToGroups(grouped, [2])).toEqual([2]);
});

test('expandToGroups returns the same array when nothing needs adding', () => {
  const grouped = groupElements(elements, [1, 3], 'g1');
  const whole = [1, 3];
  const ungrouped = [2];

  expect(expandToGroups(grouped, whole)).toBe(whole);
  expect(expandToGroups(grouped, ungrouped)).toBe(ungrouped);
});

test('grouping a selection that contains a group merges everything into one group', () => {
  const first = groupElements(elements, [1, 2], 'g1');
  const merged = groupElements(first, [1, 2, 3], 'g2');

  expect(merged.slice(0, 3).map((element) => element.groupId)).toEqual(['g2', 'g2', 'g2']);
});

test('ungroupElements removes the group and leaves other elements untouched', () => {
  const grouped = groupElements(elements, [1, 2], 'g1');
  const released = ungroupElements(grouped, [1, 2]);

  expect(released[0]).toEqual(note);
  expect(released[1]).toEqual(box);
  expect(released[2]).toBe(label);
  expect(grouped[0].groupId).toBe('g1');
});

test('describeGrouping offers Group for loose elements and Ungroup for a group', () => {
  const grouped = groupElements(elements, [1, 2], 'g1');

  expect(describeGrouping(elements, [1, 2])).toEqual({ canGroup: true, canUngroup: false });
  expect(describeGrouping(elements, [1])).toEqual({ canGroup: false, canUngroup: false });
  expect(describeGrouping(grouped, [1, 2])).toEqual({ canGroup: false, canUngroup: true });
  // A group plus something else can be merged or taken apart.
  expect(describeGrouping(grouped, [1, 2, 3])).toEqual({ canGroup: true, canUngroup: true });
});

test('detachGroups gives a copied group its own id and drops a lone member from its group', () => {
  const grouped = groupElements(elements, [1, 2], 'g1');

  const [copyA, copyB] = detachGroups([grouped[0], grouped[1]]);
  expect(copyA.groupId).toBe(copyB.groupId);
  expect(copyA.groupId).not.toBe('g1');

  const [lone] = detachGroups([grouped[0]]);
  expect(lone).toEqual(note);
});

test('a duplicated group stays grouped, separately from the original', () => {
  const grouped = groupElements(elements, [1, 2], 'g1');
  const copies = cloneElements([grouped[0], grouped[1]]);

  expect(copies[0].groupId).toBe(copies[1].groupId);
  expect(copies[0].groupId).not.toBe('g1');
  expect(expandToGroups([...grouped, ...copies], [1])).toEqual([1, 2]);
});
