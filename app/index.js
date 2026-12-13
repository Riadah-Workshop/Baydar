// Custom entry. For the hosted web trial only (EXPO_PUBLIC_WEB_RESET_PATH=1),
// the page is served under an unknown path, so start the router at "/".
if (process.env.EXPO_PUBLIC_WEB_RESET_PATH === '1' && typeof window !== 'undefined' && window.history) {
  // Remember where the page's own files live (the weather snapshot) before the path is reset.
  window.__BAYDAR_BASE = window.location.href;
  try {
    if (window.location.pathname !== '/') window.history.replaceState(null, '', '/');
  } catch (e) {
    // ignore: the router will show its own page
  }
}
require('expo-router/entry');
