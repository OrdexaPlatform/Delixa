import { useEffect } from 'react';

/**
 * Swaps the web app manifest / icons / theme colour when the visitor is on a
 * courier route, so installing from the courier link creates the courier app
 * (own id, start_url and scope) instead of the company admin app.
 */
export function useCourierManifest(isCourierRoute: boolean) {
  useEffect(() => {
    if (!isCourierRoute) return;

    const manifest = document.querySelector<HTMLLinkElement>('link[rel="manifest"]');
    if (manifest && !manifest.href.endsWith('/courier-manifest.webmanifest')) {
      manifest.href = '/courier-manifest.webmanifest';
    }

    const appleIcon = document.querySelector<HTMLLinkElement>('link[rel="apple-touch-icon"]');
    if (appleIcon) appleIcon.href = '/courier-apple-touch-icon.png';

    const theme = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
    if (theme) theme.content = '#000000';

    const appTitle = document.querySelector<HTMLMetaElement>('meta[name="apple-mobile-web-app-title"]');
    if (appTitle) appTitle.content = 'DELIXA Courier';
  }, [isCourierRoute]);
}
