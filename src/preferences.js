// src/preferences.js
//
// Interface preferences that should survive a reload. Board contents are stored
// separately (see board/storage.js) so resetting one never touches the other.

const PREFERENCES_KEY = 'teachbound-preferences';

export const TOOLBAR_DISPLAY_MODES = [
  { id: 'icons', label: 'Icons', hint: 'Compact. Names appear on hover.' },
  { id: 'icons-text', label: 'Icons + labels', hint: 'Every button shows its name.' },
  { id: 'text', label: 'Labels', hint: 'Names only, no icons.' }
];

export const THEMES = [
  { id: 'system', label: 'Match device' },
  { id: 'light', label: 'Light' },
  { id: 'dark', label: 'Dark' }
];

export const DEFAULT_PREFERENCES = {
  toolbarDisplayMode: 'icons-text',
  theme: 'system'
};

const isOneOf = (options, id) => options.some((option) => option.id === id);

const normalize = (raw) => ({
  toolbarDisplayMode: isOneOf(TOOLBAR_DISPLAY_MODES, raw?.toolbarDisplayMode)
    ? raw.toolbarDisplayMode
    : DEFAULT_PREFERENCES.toolbarDisplayMode,
  theme: isOneOf(THEMES, raw?.theme) ? raw.theme : DEFAULT_PREFERENCES.theme
});

export const loadPreferences = () => {
  try {
    const saved = localStorage.getItem(PREFERENCES_KEY);
    return normalize(saved ? JSON.parse(saved) : null);
  } catch (error) {
    console.error('Could not read preferences:', error);
    return DEFAULT_PREFERENCES;
  }
};

export const savePreferences = (preferences) => {
  try {
    localStorage.setItem(PREFERENCES_KEY, JSON.stringify(normalize(preferences)));
  } catch (error) {
    console.error('Could not save preferences:', error);
  }
};
