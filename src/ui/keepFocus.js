// src/ui/keepFocus.js

const FOCUSABLE_FIELDS = ['INPUT', 'TEXTAREA', 'SELECT', 'LABEL'];

/**
 * Mouse-down handler for toolbars and menus. Clicking a button normally moves
 * keyboard focus to it, which would close the text box you are typing in on
 * the board the moment you reach for a colour. Cancelling the mouse-down keeps
 * focus where it was; the click itself still happens. Form fields are left
 * alone so they can still be focused and typed into.
 */
export const keepFocusOnMouseDown = (event) => {
  if (FOCUSABLE_FIELDS.includes(event.target.tagName)) return;
  if (event.target.closest?.('label')) return;
  event.preventDefault();
};
