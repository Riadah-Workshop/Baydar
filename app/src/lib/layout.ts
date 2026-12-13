import { useWindowDimensions } from 'react-native';

/** From this width (a laptop, a tablet held sideways) the platform uses the desktop layout: side menu and wide pages. */
export const WIDE_MIN = 900;
export const SIDEBAR_W = 248;
export const PAGE_MAX = 1120;
export const FORM_MAX = 640;

export function useWide() {
  return useWindowDimensions().width >= WIDE_MIN;
}

/** Usable width inside a page: for drawings such as the 3D land model. `share` is the column's share on wide screens. */
export function useContentWidth(share = 1) {
  const { width } = useWindowDimensions();
  if (width < WIDE_MIN) return Math.min(width, 720) - 32;
  const page = Math.min(width - SIDEBAR_W, PAGE_MAX) - 56;
  return Math.floor(share === 1 ? page : (page - 20) * share);
}
