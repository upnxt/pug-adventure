// Errors, and a few milestones, sent to Sentry from the phone apps only.
//
// Ollie's Adventure is for young children, so nothing that could tell who or where they are,
// or which phone it is, leaves the device: no IP address, no device or install id, no user,
// no console output, no screen recordings. Apple's Kids Category and Google's Families policy
// both ask for exactly this. What does go: what went wrong and the few steps before it, the
// app's version, the phone's model and system version, and milestones like "reached the park".
import { Capacitor } from '@capacitor/core';

const env = import.meta.env ?? {}; // Vite's settings, or nothing in the tests

// The ollies-adventure project's DSN, from .env. Empty: nothing is sent
const DSN = env.VITE_SENTRY_DSN ?? '';
const RELEASE = `ollies-adventure@${env.VITE_VERSION ?? '1.0.0'}`;

let sentry = null;
const early = []; // milestones from before Sentry was ready

export async function startTelemetry() {
  if (!DSN || env.DEV || !Capacitor.isNativePlatform()) return;
  try {
    const [Sentry, SentryBrowser] = await Promise.all([import('@sentry/capacitor'), import('@sentry/browser')]);
    Sentry.init({
      dsn: DSN,
      release: RELEASE,
      environment: 'production',
      enableNative: false, // the native SDKs add an install id to everything: the web view's own errors are what matter
      // Nothing about who's playing: no IP address, user agent, cookies, headers or query strings
      dataCollection: { userInfo: false, cookies: false, httpHeaders: false, httpBodies: [], urlQueryParams: false },
      tracesSampleRate: 0, // no tracing or Session Replay: what it records is too much for a children's game
      enableLogs: true,
      maxBreadcrumbs: 30,
      // Sessions stay (how many games, how many crashed); breadcrumbs skip the console
      integrations: (defaults) => defaults.filter((i) => i.name !== 'Breadcrumbs')
        .concat(SentryBrowser.breadcrumbsIntegration({ console: false, dom: true, fetch: false, xhr: false, history: false })),
      beforeSend: scrub,
    }, SentryBrowser.init);
    Sentry.setTag('platform', Capacitor.getPlatform());
    sentry = Sentry;
    for (const [what, details] of early.splice(0)) note(what, details);
    // A build made with VITE_SENTRY_TEST=1 throws one error, to prove reports arrive
    if (env.VITE_SENTRY_TEST) setTimeout(() => { throw new Error(`Sentry test error ${Date.now()}`); }, 4000);
  } catch (e) {
    console.warn('No telemetry', e);
  }
}

/** Anything that might point at a person or a particular phone comes off before it's sent. */
function scrub(event) {
  // With no address of its own, Sentry looks one up from the connection and keeps the town it
  // finds. A blank address gives it nothing to look up (and the project drops addresses anyway)
  event.user = { ip_address: '0.0.0.0' };
  delete event.server_name;
  if (event.request) event.request = { url: event.request.url?.replace(/^.*\/public\//, 'app://') };
  const device = event.contexts?.device;
  if (device) event.contexts.device = { family: device.family, model: device.model, simulator: device.simulator };
  return event;
}

/**
 * A milestone: something a player did, worth counting. `details` are a few plain words or
 * numbers (an area's name, a trick, how many stickers), never anything about the child.
 */
export function note(what, details = {}) {
  if (!sentry) {
    if (early.length < 20) early.push([what, details]);
    return;
  }
  sentry.addBreadcrumb({ category: 'game', message: what, data: details, level: 'info' });
  sentry.logger?.info(what, details);
}
