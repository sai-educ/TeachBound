// src/ui/platform.js

const platformName = () => {
  if (typeof navigator === 'undefined') return '';
  return navigator.userAgentData?.platform || navigator.platform || '';
};

const IS_APPLE = /mac|iphone|ipad|ipod/i.test(platformName());

/**
 * True on phones and tablets, where a finger is the main pointer and typing
 * usually happens on an on-screen keyboard.
 */
export const IS_TOUCH_FIRST =
  typeof window !== 'undefined' && Boolean(window.matchMedia?.('(pointer: coarse)')?.matches);

/** The key held for shortcuts such as copy and paste, as this device labels it. */
export const MOD_KEY = IS_APPLE ? '⌘' : 'Ctrl';
