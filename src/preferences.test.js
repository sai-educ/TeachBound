import { DEFAULT_PREFERENCES, loadPreferences, savePreferences } from './preferences';

const PREFERENCES_KEY = 'teachbound-preferences';

beforeEach(() => {
  localStorage.clear();
});

test('shows the board size and hides the frame counter by default', () => {
  expect(loadPreferences()).toMatchObject({ isBoardSizeVisible: true, isFpsVisible: false });
});

test('remembers which readouts are switched on', () => {
  savePreferences({ ...DEFAULT_PREFERENCES, isBoardSizeVisible: false, isFpsVisible: true });
  expect(loadPreferences()).toMatchObject({ isBoardSizeVisible: false, isFpsVisible: true });
});

test('keeps preferences saved before the readouts existed', () => {
  localStorage.setItem(PREFERENCES_KEY, JSON.stringify({ toolbarDisplayMode: 'icons', theme: 'dark' }));
  expect(loadPreferences()).toEqual({
    toolbarDisplayMode: 'icons',
    theme: 'dark',
    isBoardSizeVisible: true,
    isFpsVisible: false
  });
});

test('ignores readout settings that are not true or false', () => {
  localStorage.setItem(PREFERENCES_KEY, JSON.stringify({ isBoardSizeVisible: 'no', isFpsVisible: 1 }));
  expect(loadPreferences()).toMatchObject({ isBoardSizeVisible: true, isFpsVisible: false });
});
