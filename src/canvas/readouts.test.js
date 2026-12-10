import {
  EMPTY_FPS_WINDOW, FPS_SAMPLE_MS, formatBoardSize, getVisibleBoardSize, sampleFrame
} from './readouts';

/** Feeds evenly spaced frames to the sampler and collects every reading it gives. */
const runFrames = (frameMs, durationMs, start = 1000) => {
  const readings = [];
  let fpsWindow = EMPTY_FPS_WINDOW;
  for (let now = start; now <= start + durationMs; now += frameMs) {
    const step = sampleFrame(fpsWindow, now);
    fpsWindow = step.fpsWindow;
    if (step.fps !== null) readings.push(step.fps);
  }
  return readings;
};

describe('getVisibleBoardSize', () => {
  test('is the board area in pixels at 100% zoom', () => {
    expect(getVisibleBoardSize({ width: 1280, height: 720, scale: 1 })).toEqual({ width: 1280, height: 720 });
  });

  test('shows more of the board zoomed out and less zoomed in', () => {
    expect(getVisibleBoardSize({ width: 1280, height: 720, scale: 0.5 })).toEqual({ width: 2560, height: 1440 });
    expect(getVisibleBoardSize({ width: 1280, height: 720, scale: 2 })).toEqual({ width: 640, height: 360 });
  });

  test('rounds to whole board units', () => {
    expect(getVisibleBoardSize({ width: 1000, height: 500, scale: 1.5 })).toEqual({ width: 667, height: 333 });
  });

  test('is null until the board has been measured', () => {
    expect(getVisibleBoardSize({ width: 0, height: 0, scale: 1 })).toBeNull();
    expect(getVisibleBoardSize({ width: 1280, height: 720, scale: 0 })).toBeNull();
    expect(getVisibleBoardSize({ width: 1280, height: 720, scale: NaN })).toBeNull();
  });
});

describe('formatBoardSize', () => {
  test('writes width by height', () => {
    expect(formatBoardSize({ width: 1280, height: 720 })).toBe('1280 × 720');
  });

  test('is empty when there is no size yet', () => {
    expect(formatBoardSize(null)).toBe('');
  });
});

describe('sampleFrame', () => {
  test('the first frame only opens the window', () => {
    expect(sampleFrame(EMPTY_FPS_WINDOW, 1000)).toEqual({
      fpsWindow: { startedAt: 1000, frames: 0 },
      fps: null
    });
  });

  test('counts frames without a reading until the window has run its length', () => {
    const opened = sampleFrame(EMPTY_FPS_WINDOW, 1000).fpsWindow;
    const step = sampleFrame(opened, 1016);
    expect(step).toEqual({ fpsWindow: { startedAt: 1000, frames: 1 }, fps: null });
  });

  test('never changes the window it is given', () => {
    const opened = { startedAt: 1000, frames: 3 };
    sampleFrame(opened, 1016);
    expect(opened).toEqual({ startedAt: 1000, frames: 3 });
  });

  test('reads 60 for a steady 60 Hz page', () => {
    const readings = runFrames(1000 / 60, 2000);
    expect(readings.length).toBeGreaterThanOrEqual(3);
    readings.forEach((fps) => expect(fps).toBe(60));
  });

  test('reads 30 when every other frame is dropped', () => {
    runFrames(1000 / 30, 2000).forEach((fps) => expect(fps).toBe(30));
  });

  test('gives a reading every half second', () => {
    expect(FPS_SAMPLE_MS).toBe(500);
    // 50 Hz keeps every frame time a whole number, so the windows close exactly.
    expect(runFrames(20, 2000)).toEqual([50, 50, 50, 50]);
  });

  test('starts the next window on the frame that closed the last one', () => {
    const closing = sampleFrame({ startedAt: 1000, frames: 29 }, 1500);
    expect(closing).toEqual({ fpsWindow: { startedAt: 1500, frames: 0 }, fps: 60 });
  });

  test('a long stall reads as a low rate rather than being hidden', () => {
    const stalled = sampleFrame({ startedAt: 1000, frames: 2 }, 3000);
    expect(stalled.fps).toBe(2);
  });
});
