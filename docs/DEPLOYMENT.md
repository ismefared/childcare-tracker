# Deployment

## Requirements

- Node.js 20+ (developed on Node 26) and npm 10+.
- A static web host with HTTPS (required for service worker / PWA installation).

## Local development

```bash
npm install
npm run dev
```

Vite serves on `http://localhost:5173`. The service worker is not enabled in dev mode
(`devOptions.enabled: false`); use the production build/preview to test PWA behaviour.

## Production build

```bash
npm run build
npm run preview   # http://localhost:4173
```

`npm run build` runs `tsc --noEmit` and `vite build`. Outputs:

- `dist/` — static site (`index.html`, hashed JS/CSS assets, `manifest.webmanifest`, icons,
  `offline.html`, `_headers`, `_redirects`).
- `dist/sw.js` and `dist/workbox-*.js` — generated Workbox service worker precache.
- PWA manifest with 192/512/maskable icons and standalone display.

## Static hosting

The app is a single-page application. Configure a fallback of all routes to `/index.html`.

- **Netlify / Cloudflare Pages:** `public/_redirects` (`/* /index.html 200`) and `public/_headers`
  (CSP and security headers) are copied into `dist/`. Publish directory: `dist`.
- **Vercel:** publish `dist`; add a rewrite of `/(.*)` to `/index.html`; translate the headers in
  `public/_headers` into `vercel.json` `headers`.
- **Other hosts (GitHub Pages, S3 + CloudFront):** configure SPA fallback and add the equivalent
  CSP headers at the host/CDN level. GitHub Pages cannot set custom response headers for CSP.

Headers provided in `public/_headers`:

```text
Content-Security-Policy: default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self'; connect-src 'self'; manifest-src 'self'; worker-src 'self' blob:; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'
X-Content-Type-Options: nosniff
Referrer-Policy: no-referrer
Permissions-Policy: camera=(), microphone=(), geolocation=()
Cross-Origin-Opener-Policy: same-origin
```

`style-src 'unsafe-inline'` is required because chart and PDF libraries apply inline styles. The
app makes no external network requests; `connect-src 'self'` can remain strict. If you add a custom
host rewrite, keep the service worker scope at `/`.

## PWA update behaviour

- `registerType: 'prompt'`; the app shows a "New version available" banner with **Reload to
  update**. Workbox `cleanupOutdatedCaches` and `clientsClaim` are enabled.
- Cache versioning is automatic via the Workbox precache manifest revision hashes.
- Verify after deployment: open DevTools → Application → Service Workers (activated), Manifest
  (installable), and Network → Offline reload (app shell loads).

## Release verification checklist

1. `npm run typecheck`
2. `npm run lint`
3. `npm test` (or `npm run test:coverage`)
4. `npx playwright install chromium` once, then `npm run test:e2e`
5. `npm run build`
6. Serve `dist/` over HTTPS, install as PWA, verify offline reload and a backup export/restore.
7. Confirm Settings → About shows the intended version and no ACTIVE clinical configurations in a
   fresh profile.
8. Manual smoke test in Safari iOS, Firefox and Edge if targeting those browsers (not executed in
   this environment).

## Backups and data

- No server-side database exists. Data lives in each browser profile's IndexedDB.
- Users must export JSON backups from Settings and store them securely (unencrypted personal data).
- Clearing browser/site data removes local records permanently.
- Deploying a new build does not clear IndexedDB; Dexie migrations (future schema versions) must be
  added with `version(n).upgrade(...)`.
