// src/board/groups.js
//
// Grouping. A group is nothing more than a shared `groupId` on its members:
// there is no separate group object to keep in step with the elements, so undo,
// copy, save and delete need no special cases. Groups are flat — grouping a
// selection that already contains groups merges them into one.
//
// Like every element operation these are pure: they return new arrays and
// objects and never change their input.

import { createElementId } from './elementId';

// Eraser strokes are invisible and cannot be selected, so they never join a group.
const canBeGrouped = (element) => !(element.type === 'stroke' && element.isEraser);

const withoutGroup = (element) => {
  const { groupId, ...rest } = element;
  return rest;
};

/**
 * The given ids plus every other member of any group one of them belongs to.
 * Returns the same array when there is nothing to add, so callers can compare
 * by identity.
 */
export const expandToGroups = (elements, ids) => {
  if (ids.length === 0) return ids;

  const idSet = new Set(ids);
  const groupIds = new Set(
    elements.filter((element) => element.groupId && idSet.has(element.id)).map((element) => element.groupId)
  );
  if (groupIds.size === 0) return ids;

  const others = elements
    .filter((element) => element.groupId && groupIds.has(element.groupId) && !idSet.has(element.id))
    .map((element) => element.id);
  return others.length === 0 ? ids : [...ids, ...others];
};

/** Every id that shares a group with `id`, or just `id` when it is not grouped. */
export const getGroupMemberIds = (elements, id) => expandToGroups(elements, [id]);

/** Tie the chosen elements together. Fewer than two leaves the list unchanged. */
export const groupElements = (elements, ids, groupId = createElementId()) => {
  const idSet = new Set(ids);
  const isMember = (element) => idSet.has(element.id) && canBeGrouped(element);
  if (elements.filter(isMember).length < 2) return elements;
  return elements.map((element) => (isMember(element) ? { ...element, groupId } : element));
};

/** Release the chosen elements from whatever groups they are in. */
export const ungroupElements = (elements, ids) => {
  const idSet = new Set(ids);
  return elements.map((element) => (idSet.has(element.id) && element.groupId ? withoutGroup(element) : element));
};

/** Which of Group and Ungroup make sense for a selection. */
export const describeGrouping = (elements, ids) => {
  const idSet = new Set(ids);
  const selected = elements.filter((element) => idSet.has(element.id) && canBeGrouped(element));
  const groupIds = new Set(selected.map((element) => element.groupId).filter(Boolean));
  const isOneGroup = groupIds.size === 1 && selected.every((element) => element.groupId);
  return {
    canGroup: selected.length >= 2 && !isOneGroup,
    canUngroup: groupIds.size > 0
  };
};

/**
 * Give copied elements group ids of their own, so a copy is never tied to the
 * original it was made from. A copy that arrives without the rest of its group
 * stops being grouped at all.
 */
export const detachGroups = (elements) => {
  const memberCounts = new Map();
  elements.forEach((element) => {
    if (element.groupId) memberCounts.set(element.groupId, (memberCounts.get(element.groupId) || 0) + 1);
  });
  if (memberCounts.size === 0) return elements;

  const replacements = new Map();
  memberCounts.forEach((count, groupId) => {
    if (count > 1) replacements.set(groupId, createElementId());
  });

  return elements.map((element) => {
    if (!element.groupId) return element;
    const replacement = replacements.get(element.groupId);
    return replacement ? { ...element, groupId: replacement } : withoutGroup(element);
  });
};
