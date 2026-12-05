// src/board/boardReducer.js
//
// The whole document lives here: a list of pages, each with its own undo
// history. Everything is immutable — an action returns a new state and never
// touches the previous one — which is what makes undo/redo a matter of moving a
// pointer rather than reversing edits.

const MAX_HISTORY_STEPS = 100;

let pageSequence = 0;

/** Ids only need to be unique within one browser session's document. */
export const createPageId = () => {
  pageSequence += 1;
  return `page-${Date.now().toString(36)}-${pageSequence}`;
};

export const createPage = (elements = [], id = createPageId()) => ({
  id,
  history: [elements],
  step: 0
});

export const createInitialBoard = (pages) => {
  const safePages = Array.isArray(pages) && pages.length > 0 ? pages : [createPage()];
  return { pages: safePages, pageIndex: 0 };
};

const clampIndex = (index, length) => Math.max(0, Math.min(index, length - 1));

export const getCurrentPage = (state) => state.pages[clampIndex(state.pageIndex, state.pages.length)];

export const getPageElements = (page) => page.history[page.step] || [];

export const getCurrentElements = (state) => getPageElements(getCurrentPage(state));

export const canUndo = (state) => getCurrentPage(state).step > 0;

export const canRedo = (state) => {
  const page = getCurrentPage(state);
  return page.step < page.history.length - 1;
};

/** True when any page has steps to undo or redo — which a reload would discard. */
export const hasUndoHistory = (state) => state.pages.some((page) => page.history.length > 1);

/** True when two element lists hold the very same element objects in order. */
const isSameElementList = (a, b) =>
  a === b || (a.length === b.length && a.every((element, index) => element === b[index]));

const replaceCurrentPage = (state, nextPage) => ({
  ...state,
  pages: state.pages.map((page, index) => (index === state.pageIndex ? nextPage : page))
});

const applyElements = (state, { updater, replace = false }) => {
  const page = getCurrentPage(state);
  const current = getPageElements(page);
  const next = typeof updater === 'function' ? updater(current) : updater;

  if (!Array.isArray(next) || isSameElementList(current, next)) return state;

  if (replace) {
    // Swap the current step in place. Used when a change is the second half of
    // one user action (typing into a sticky note that was just created), so a
    // single undo removes the whole thing.
    const history = page.history.map((entry, index) => (index === page.step ? next : entry));
    return replaceCurrentPage(state, { ...page, history });
  }

  const kept = page.history.slice(0, page.step + 1);
  const history = [...kept, next].slice(-MAX_HISTORY_STEPS);
  return replaceCurrentPage(state, { ...page, history, step: history.length - 1 });
};

const movePageStep = (state, delta) => {
  const page = getCurrentPage(state);
  const step = clampIndex(page.step + delta, page.history.length);
  if (step === page.step) return state;
  return replaceCurrentPage(state, { ...page, step });
};

const insertPage = (state, page, index) => {
  const at = Math.max(0, Math.min(index, state.pages.length));
  const pages = [...state.pages.slice(0, at), page, ...state.pages.slice(at)];
  return { ...state, pages, pageIndex: at };
};

const deletePage = (state, index) => {
  if (state.pages.length <= 1 || index < 0 || index >= state.pages.length) return state;
  const pages = state.pages.filter((_page, pageIndex) => pageIndex !== index);
  const pageIndex = clampIndex(
    state.pageIndex > index ? state.pageIndex - 1 : state.pageIndex,
    pages.length
  );
  return { ...state, pages, pageIndex };
};

const appendPages = (state, incoming) => {
  if (!Array.isArray(incoming) || incoming.length === 0) return state;

  const isBlankBoard =
    state.pages.length === 1 &&
    state.pages[0].history.length === 1 &&
    getPageElements(state.pages[0]).length === 0;

  if (isBlankBoard) return { pages: incoming, pageIndex: 0 };
  return { pages: [...state.pages, ...incoming], pageIndex: state.pages.length };
};

export const boardReducer = (state, action) => {
  switch (action.type) {
    case 'apply':
      return applyElements(state, action);
    case 'undo':
      return movePageStep(state, -1);
    case 'redo':
      return movePageStep(state, 1);
    case 'goToPage': {
      const pageIndex = clampIndex(action.index, state.pages.length);
      return pageIndex === state.pageIndex ? state : { ...state, pageIndex };
    }
    case 'addPage':
      return insertPage(state, createPage(), state.pageIndex + 1);
    case 'duplicatePage':
      return insertPage(
        state,
        createPage(getCurrentElements(state)),
        state.pageIndex + 1
      );
    case 'insertPage':
      return insertPage(state, action.page, action.index);
    case 'deletePage':
      return deletePage(state, action.index ?? state.pageIndex);
    case 'appendPages':
      return appendPages(state, action.pages);
    case 'restore':
      // Put back a whole earlier board (undoing "New board" or a deleted page).
      return action.board?.pages?.length > 0 ? action.board : state;
    default:
      return state;
  }
};
