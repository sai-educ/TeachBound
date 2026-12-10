import { render, screen, act, renderHook } from '@testing-library/react';
import BoardReadouts from './BoardReadouts';
import useListeners from './hooks/useListeners';

/** A stand-in for the board's view: something to read, and a way to say it changed. */
const createView = (initial) => {
  const listeners = new Set();
  let viewport = initial;
  return {
    getViewport: () => viewport,
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    change: (next) => {
      viewport = next;
      listeners.forEach((listener) => listener());
    }
  };
};

const renderReadouts = (view, props) => render(
  <BoardReadouts subscribeToView={view.subscribe} getViewport={view.getViewport} {...props} />
);

let pendingFrames = [];

/** Runs the animation frame the page is waiting for, as if it were painted at `now`. */
const paintFrame = (now) => act(() => {
  const callback = pendingFrames.shift();
  callback(now);
});

beforeEach(() => {
  pendingFrames = [];
  jest.spyOn(window, 'requestAnimationFrame').mockImplementation((callback) => {
    pendingFrames.push(callback);
    return pendingFrames.length;
  });
  jest.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => {
    pendingFrames = [];
  });
});

afterEach(() => {
  jest.restoreAllMocks();
});

test('shows nothing when both readouts are switched off', () => {
  const view = createView({ width: 1280, height: 720, scale: 1 });
  const { container } = renderReadouts(view, {});
  expect(container).toBeEmptyDOMElement();
});

test('shows the visible board area and follows zoom and resize', () => {
  const view = createView({ width: 1280, height: 720, scale: 1 });
  renderReadouts(view, { isSizeVisible: true });
  const readouts = screen.getByRole('group', { name: 'Board readouts' });
  expect(readouts).toHaveTextContent('1280 × 720');

  act(() => view.change({ width: 1280, height: 720, scale: 0.5 }));
  expect(readouts).toHaveTextContent('2560 × 1440');

  act(() => view.change({ width: 375, height: 600, scale: 0.5 }));
  expect(readouts).toHaveTextContent('750 × 1200');
});

test('shows a dash until the board has been measured', () => {
  const view = createView({ width: 0, height: 0, scale: 1 });
  renderReadouts(view, { isSizeVisible: true });
  expect(screen.getByRole('group', { name: 'Board readouts' })).toHaveTextContent('Visible board area: –');
});

test('does not count frames while the counter is hidden', () => {
  const view = createView({ width: 1280, height: 720, scale: 1 });
  renderReadouts(view, { isSizeVisible: true });
  expect(window.requestAnimationFrame).not.toHaveBeenCalled();
  expect(screen.queryByText('FPS')).not.toBeInTheDocument();
});

test('shows the frame rate once half a second of frames has been counted', () => {
  const view = createView({ width: 1280, height: 720, scale: 1 });
  renderReadouts(view, { isFpsVisible: true });
  const readouts = screen.getByRole('group', { name: 'Board readouts' });
  expect(readouts).toHaveTextContent('Frames per second: –');

  // 50 frames a second: one every 20ms.
  for (let now = 0; now < 500; now += 20) paintFrame(now);
  expect(readouts).toHaveTextContent('Frames per second: –');

  paintFrame(500);
  expect(readouts).toHaveTextContent('Frames per second: 50');
});

test('stops counting frames when the counter is switched off', () => {
  const view = createView({ width: 1280, height: 720, scale: 1 });
  const { rerender } = renderReadouts(view, { isFpsVisible: true });
  paintFrame(0);

  rerender(<BoardReadouts subscribeToView={view.subscribe} getViewport={view.getViewport} isFpsVisible={false} />);
  expect(window.cancelAnimationFrame).toHaveBeenCalled();
  expect(pendingFrames).toHaveLength(0);
});

test('starts counting again after the tab has been hidden', () => {
  const view = createView({ width: 1280, height: 720, scale: 1 });
  renderReadouts(view, { isFpsVisible: true });
  const readouts = screen.getByRole('group', { name: 'Board readouts' });
  for (let now = 0; now <= 500; now += 20) paintFrame(now);
  expect(readouts).toHaveTextContent('Frames per second: 50');

  // Ten seconds away must not be read as one ten-second frame.
  act(() => {
    document.dispatchEvent(new Event('visibilitychange'));
  });
  for (let now = 10000; now <= 10500; now += 20) paintFrame(now);
  expect(readouts).toHaveTextContent('Frames per second: 50');
});

test('useListeners tells every subscriber, and stops once they unsubscribe', () => {
  const { result } = renderHook(() => useListeners());
  const [subscribe, notify] = result.current;
  const first = jest.fn();
  const second = jest.fn();
  const unsubscribeFirst = subscribe(first);
  subscribe(second);

  notify();
  unsubscribeFirst();
  notify();

  expect(first).toHaveBeenCalledTimes(1);
  expect(second).toHaveBeenCalledTimes(2);
});
