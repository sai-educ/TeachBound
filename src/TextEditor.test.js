import { render, screen, fireEvent } from '@testing-library/react';
import TextEditor from './TextEditor';

const mockPlatform = { isTouchFirst: false };

jest.mock('./ui/platform', () => ({
  get IS_TOUCH_FIRST() {
    return mockPlatform.isTouchFirst;
  },
  MOD_KEY: 'Ctrl'
}));

// jsdom has no canvas; without one the editor falls back to estimated metrics.
beforeAll(() => {
  HTMLCanvasElement.prototype.getContext = () => null;
});

const STICKY_DRAFT ={ id: 'note-1', kind: 'sticky', text: '', width: 180, height: 120, isNew: true };

const renderEditor = (draft = STICKY_DRAFT) => {
  const onCommit = jest.fn();
  render(
    <TextEditor
      draft={draft}
      position={{ x: 40, y: 60 }}
      scale={1}
      onChange={jest.fn()}
      onCommit={onCommit}
      onCancel={jest.fn()}
    />
  );
  return { onCommit, textarea: screen.getByRole('textbox') };
};

afterEach(() => {
  mockPlatform.isTouchFirst = false;
});

describe('with a keyboard and mouse', () => {
  test('Enter finishes the text', () => {
    const { onCommit, textarea } = renderEditor();

    fireEvent.keyDown(textarea, { key: 'Enter' });

    expect(onCommit).toHaveBeenCalledTimes(1);
  });

  test('a note is laid out at its own size', () => {
    const { textarea } = renderEditor();

    expect(textarea.style.fontSize).toBe('14px');
    expect(textarea.style.width).toBe('180px');
    expect(textarea.style.transform).toContain('scale(1)');
  });
});

describe('on a touch device', () => {
  beforeEach(() => {
    mockPlatform.isTouchFirst = true;
  });

  test('Return starts a new line instead of finishing', () => {
    const { onCommit, textarea } = renderEditor();

    const wasLeftToTheBrowser = fireEvent.keyDown(textarea, { key: 'Enter' });

    expect(onCommit).not.toHaveBeenCalled();
    expect(wasLeftToTheBrowser).toBe(true);
  });

  test('Ctrl+Enter still finishes', () => {
    const { onCommit, textarea } = renderEditor();

    fireEvent.keyDown(textarea, { key: 'Enter', ctrlKey: true });

    expect(onCommit).toHaveBeenCalledTimes(1);
  });

  test('small text is laid out at 16px and scaled back to the size it is painted at', () => {
    const { textarea } = renderEditor();

    // 16 / 14: large enough that a phone does not zoom the page on focus.
    const factor = 16 / 14;
    expect(textarea.style.fontSize).toBe('16px');
    expect(parseFloat(textarea.style.width)).toBeCloseTo(180 * factor);
    expect(parseFloat(textarea.style.height)).toBeCloseTo(120 * factor);
    expect(textarea.style.transform).toContain(`scale(${1 / factor})`);
  });

  test('text that is already 16px or larger is left alone', () => {
    const { textarea } = renderEditor({
      id: 'text-1', kind: 'text', text: 'Hello', fontSize: 24, color: '#000000', listType: 'none', isNew: true
    });

    expect(textarea.style.fontSize).toBe('24px');
    expect(textarea.style.transform).toContain('scale(1)');
  });
});
