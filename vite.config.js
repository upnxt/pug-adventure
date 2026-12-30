import { readFileSync } from 'node:fs';

const { version } = JSON.parse(readFileSync(new URL('./package.json', import.meta.url)));

export default {
  define: { 'import.meta.env.VITE_VERSION': JSON.stringify(version) }, // for telling releases apart in Sentry
  base: './', // relative paths, so a build works from any folder or host
  server: { hmr: false }, // saving a file shouldn't restart the game under whoever's playing it: refresh to see changes
  // Found up front, so adding a plugin never leaves an open game waiting on a half-built bundle
  optimizeDeps: { include: ['three', '@capacitor/core', '@capacitor/app', '@capacitor/preferences', '@capgo/native-purchases', '@sentry/capacitor', '@sentry/browser'] },
};
