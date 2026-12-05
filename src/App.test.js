import { render, screen, fireEvent, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import App from './App';
import { createInitialBoard, createPage } from './board/boardReducer';
import { saveBoard } from './board/storage';

// jsdom has no 2D canvas. The board only needs its drawing calls to be
// harmless, so every method on the stand-in context is a no-op and every
// property can be set freely.
const createContextStub = (canvas) => new Proxy({ canvas }, {
  get: (target, property) => {
    if (property in target) return target[property];
    if (property === 'measureText') return (text) => ({ width: String(text).length * 7 });
    return () => undefined;
  },
  set: (target, property, value) => {
    target[property] = value;
    return true;
  }
});

beforeAll(() => {
  HTMLCanvasElement.prototype.getContext = function getContext() {
    return createContextStub(this);
  };
});

beforeEach(() => {
  localStorage.clear();
});

test('renders the app title', () => {
  render(<App />);
  expect(screen.getByRole('heading', { name: 'Teach Bound' })).toBeInTheDocument();
});

test('renders the core drawing tools', () => {
  render(<App />);
  expect(screen.getByLabelText('Select')).toBeInTheDocument();
  expect(screen.getByLabelText('Pen')).toBeInTheDocument();
  expect(screen.getByLabelText('Eraser')).toBeInTheDocument();
});

test('hides sharing while collaboration is disabled', () => {
  render(<App />);
  expect(screen.queryByLabelText('Share')).not.toBeInTheDocument();
});

test('shows only the options belonging to the selected tool', async () => {
  const user = userEvent.setup();
  render(<App />);

  // Pen starts selected: ink colour and line width, but no fill.
  expect(screen.getByLabelText('Colour: Black')).toBeInTheDocument();
  expect(screen.queryByLabelText('Fill: White')).not.toBeInTheDocument();

  await user.click(screen.getByLabelText('Sticky note'));
  expect(screen.getByLabelText('Note colour: Yellow')).toBeInTheDocument();
  expect(screen.queryByLabelText('Colour: Black')).not.toBeInTheDocument();
});

test('switches tools from the keyboard', async () => {
  const user = userEvent.setup();
  render(<App />);
  expect(screen.getByLabelText('Pen')).toHaveAttribute('aria-pressed', 'true');

  await user.keyboard('e');
  expect(screen.getByLabelText('Eraser')).toHaveAttribute('aria-pressed', 'true');
  expect(screen.getByLabelText('Pen')).toHaveAttribute('aria-pressed', 'false');
});

test('applies the toolbar display setting the moment it is chosen, and remembers it', async () => {
  const user = userEvent.setup();
  const { unmount } = render(<App />);
  expect(screen.getByRole('banner')).toHaveAttribute('data-display', 'icons-text');

  await user.click(screen.getByLabelText('Settings'));
  await user.click(screen.getByRole('radio', { name: 'Icons' }));
  expect(screen.getByRole('banner')).toHaveAttribute('data-display', 'icons');

  await user.click(screen.getByRole('radio', { name: 'Labels' }));
  expect(screen.getByRole('banner')).toHaveAttribute('data-display', 'text');

  await user.click(screen.getByRole('radio', { name: 'Icons + labels' }));
  expect(screen.getByRole('banner')).toHaveAttribute('data-display', 'icons-text');

  // The choice survives a reload.
  await user.click(screen.getByRole('radio', { name: 'Icons' }));
  unmount();
  render(<App />);
  expect(screen.getByRole('banner')).toHaveAttribute('data-display', 'icons');
});

test('every toolbar button carries both an icon and a label for the display setting to choose between', () => {
  render(<App />);
  const buttons = screen.getByRole('toolbar').querySelectorAll('.tool-button');
  expect(buttons.length).toBeGreaterThan(10);
  buttons.forEach((button) => {
    expect(button.querySelector('.tool-button-icon')).not.toBeNull();
    expect(button.querySelector('.tool-button-label')).not.toBeNull();
  });
});

test('links the help button to the help guide', () => {
  render(<App />);
  expect(screen.getByLabelText('Help')).toHaveAttribute(
    'href',
    'https://github.com/sai-educ/TeachBound#help-guide'
  );
});

test('adds and removes pages', async () => {
  const user = userEvent.setup();
  render(<App />);
  expect(screen.getByLabelText('Delete this page')).toBeDisabled();

  await user.click(screen.getByLabelText('Add a page'));
  expect(screen.getByText(/Page 2/)).toBeInTheDocument();

  await user.click(screen.getByLabelText('Delete this page'));
  expect(screen.getByText(/Page 1/)).toBeInTheDocument();
  expect(screen.getByText('Page 2 deleted')).toBeInTheDocument();
});

test('opens the shortcut sheet with the ? key', async () => {
  const user = userEvent.setup();
  render(<App />);
  await user.keyboard('?');
  expect(screen.getByRole('dialog', { name: 'Keyboard shortcuts' })).toBeInTheDocument();
});

test('says what the app is, right under its name', () => {
  render(<App />);
  expect(screen.getByText('A free digital whiteboard for teaching and learning')).toBeInTheDocument();
});

const rightClickBoard = (x, y) =>
  fireEvent.contextMenu(screen.getByLabelText('Whiteboard drawing area'), { clientX: x, clientY: y });

const addStickyAt = async (user, x, y, text) => {
  rightClickBoard(x, y);
  await user.click(screen.getByRole('menuitem', { name: /Add a sticky note here/ }));
  await user.keyboard(`${text}{Enter}`);
};

test('right-clicking empty board offers things to add there', async () => {
  const user = userEvent.setup();
  render(<App />);

  rightClickBoard(300, 300);
  const menu = screen.getByRole('menu', { name: 'Board menu' });
  expect(within(menu).getByRole('menuitem', { name: /Add text here/ })).toBeInTheDocument();
  expect(within(menu).getByRole('menuitem', { name: /Paste here/ })).toBeDisabled();

  await user.keyboard('{Escape}');
  expect(screen.queryByRole('menu')).not.toBeInTheDocument();
});

test('right-clicking an item selects it and offers changes to that item', async () => {
  const user = userEvent.setup();
  render(<App />);
  await addStickyAt(user, 300, 300, 'Plan');

  rightClickBoard(300, 300);
  const menu = screen.getByRole('menu', { name: 'Board menu' });

  expect(within(menu).getByText('Sticky note')).toBeInTheDocument();
  expect(within(menu).getByRole('menuitem', { name: /Edit text/ })).toBeInTheDocument();
  expect(within(menu).getByLabelText('Note colour: Pink')).toBeInTheDocument();
  expect(screen.getByLabelText('Select')).toHaveAttribute('aria-pressed', 'true');

  await user.click(within(menu).getByRole('menuitem', { name: /Delete/ }));
  expect(screen.queryByRole('menu')).not.toBeInTheDocument();

  // With the note gone, the same spot is empty board again.
  rightClickBoard(300, 300);
  expect(screen.getByRole('menuitem', { name: /Add text here/ })).toBeInTheDocument();
});

test('groups a multiple selection from the right-click menu, then ungroups it', async () => {
  const user = userEvent.setup();
  render(<App />);
  await addStickyAt(user, 200, 200, 'One');
  await addStickyAt(user, 600, 400, 'Two');

  await user.keyboard('{Control>}a{/Control}');
  rightClickBoard(200, 200);
  expect(screen.getByText('2 items')).toBeInTheDocument();
  await user.click(screen.getByRole('menuitem', { name: /^Group/ }));

  // Deselect, then right-click just one member: the whole group comes with it.
  await user.keyboard('{Escape}');
  rightClickBoard(600, 400);
  expect(within(screen.getByRole('menu')).getByText('Group of 2')).toBeInTheDocument();

  // Ungrouping leaves both selected; once deselected they are separate again.
  await user.click(screen.getByRole('menuitem', { name: /Ungroup/ }));
  await user.keyboard('{Escape}');
  rightClickBoard(600, 400);
  expect(within(screen.getByRole('menu')).getByText('Sticky note')).toBeInTheDocument();
});

const askToLeave = () => {
  const event = new Event('beforeunload', { cancelable: true });
  window.dispatchEvent(event);
  return event.defaultPrevented;
};

test('leaves quietly when a reload would lose nothing', () => {
  render(<App />);
  expect(askToLeave()).toBe(false);
});

test('asks before a reload once there is work, and explains what a reload really costs', async () => {
  const user = userEvent.setup();
  render(<App />);
  await addStickyAt(user, 300, 300, 'Plan');

  expect(askToLeave()).toBe(true);
  // Shown only if the person stays on the page.
  expect(await screen.findByText(/comes back after a reload/)).toBeInTheDocument();
  expect(screen.getByText(/only clears your undo history/)).toBeInTheDocument();
});

test('warns that text still being typed would be lost by a reload', async () => {
  const user = userEvent.setup();
  render(<App />);
  rightClickBoard(300, 300);
  await user.click(screen.getByRole('menuitem', { name: /Add text here/ }));
  await user.keyboard('Half a sentence');

  expect(askToLeave()).toBe(true);
  expect(await screen.findByText(/would lose the text you are typing/)).toBeInTheDocument();
});

test('tells a returning visitor that their board was restored', () => {
  const note = { type: 'sticky', id: 1, x: 0, y: 0, width: 180, height: 120, text: 'Plan', backgroundColor: '#FFFACD' };
  saveBoard(createInitialBoard([createPage([note])]));

  render(<App />);

  expect(screen.getByText(/your board was restored from this browser/i)).toBeInTheDocument();
  // Nothing has changed since it was restored, so leaving needs no warning.
  expect(askToLeave()).toBe(false);
});

test('says nothing about restoring when the board starts empty', () => {
  render(<App />);
  expect(screen.queryByText(/restored from this browser/i)).not.toBeInTheDocument();
});
