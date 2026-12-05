// src/ui/platform.js

const platformName = () => {
  if (typeof navigator === 'undefined') return '';
  return navigator.userAgentData?.platform || navigator.platform || '';
};

const IS_APPLE = /mac|iphone|ipad|ipod/i.test(platformName());

/** The key held for shortcuts such as copy and paste, as this device labels it. */
export const MOD_KEY = IS_APPLE ? '⌘' : 'Ctrl';
