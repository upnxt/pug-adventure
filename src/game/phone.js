// Only when the game runs as an app on a phone or tablet. In a browser, none of this does anything.
import { Capacitor, SystemBars } from '@capacitor/core';
import { App } from '@capacitor/app';
import { Preferences } from '@capacitor/preferences';

export const onPhone = Capacitor.isNativePlatform();

/**
 * Phones may empty a web page's storage to make room, so the save is also copied into
 * the app's own storage, which they never touch. Brings it back if the page lost it.
 */
export async function keepSafe(drawer, keys) {
  if (!onPhone) return drawer;
  for (const key of keys) {
    try {
      const { value } = await Preferences.get({ key });
      if (value && drawer.getItem(key) == null) drawer.setItem(key, value);
    } catch {
      // then the page's own copy is all there is
    }
  }
  return {
    getItem: (k) => drawer.getItem(k),
    setItem: (k, v) => { drawer.setItem(k, v); Preferences.set({ key: k, value: v }).catch(() => {}); },
    removeItem: (k) => { drawer.removeItem(k); return Preferences.remove({ key: k }).catch(() => {}); },
  };
}

/** Full screen, saved when the app is put away, and Android's back button closes things instead of the game. */
export function startPhone({ remember, closeBook, bookOpen }) {
  if (!onPhone) return;
  const hide = () => SystemBars.hide().catch(() => {});
  hide();
  App.addListener('pause', remember);
  App.addListener('resume', hide);
  App.addListener('backButton', () => {
    const open = document.querySelector('dialog[open]');
    if (open) open.close();
    else if (bookOpen()) closeBook();
    else App.minimizeApp();
  });
}
