# Room Finder

Room Finder is an indoor guide for one floor of an invented clinic, built on the Cartomancer kit. A browser cannot locate a person indoors, so the position is set by tapping or with the arrow keys. This file is a stub; task 8.2 writes the full README.

## Build

```
npm run build
```

This writes static files to `dist/`. The paths are relative and every asset, including the floor plan picture, is a separate file, so the folder can be hosted anywhere and needs no server code.

## Browser checks

```
npm run test:e2e
```

This runs the Playwright checks in Chromium against the production build served by `vite preview` on port 4175. Run `npx playwright install chromium` once before the first time. The default suite is `npm test`.
