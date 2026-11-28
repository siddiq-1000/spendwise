# Spendwise web frontend

This directory contains the landing-first React + TypeScript + Vite PWA frontend. Use Node `22.23.4` (`.nvmrc`) and pnpm `11.25.0` (`packageManager`). Install from this directory with `pnpm install --frozen-lockfile`; `pnpm build` emits the production shell and hashed assets to `web/dist/`.

The Vite base is `/`; generated assets live under `/assets/`. FastAPI should serve `dist/index.html` for `/`, `/overview`, `/transactions`, `/budgets`, `/insights`, `/assistant`, and `/account`, with the same-origin API retained under `/api/`. Serve `/manifest.webmanifest`, `/sw.js`, `/icons/*`, and `/brand-mark.svg` from the frontend output. The build-versioned PWA worker precaches the public shell and the Vite-manifest-filtered hashed JavaScript/CSS/font assets only; it bypasses API and OAuth routes and never stores account response bodies.

The browser implementation consumes the authenticated `/api/auth/*`, full-snapshot `/api/sync`, analysis, assistant, CSV import, demo, export, restore-preview/confirm, and recovery endpoints. All POST/PUT/DELETE calls set `X-Spendwise-Request: 1` and same-origin credentials. Financial arithmetic uses integer paise. IndexedDB is partitioned by the server-provided account ID; it is local browser data and is not encrypted by this app.

`pnpm dev` proxies `/api` and `/static` to `http://127.0.0.1:8000`; set `VITE_API_PROXY` to override the development-only backend destination. The production build has no embedded API host.

## Installed component references

Real shadcn components are installed by the shadcn CLI (`components.json` records the Vite aliases and the `@bklit` registry). `src/components/charts/` contains the actual registry-installed Bklit Area and Ring components reused by Overview; the chart calls use the documented `AreaChart`/`Area` and `RingChart`/`Ring`/`RingCenter` APIs. The shadcn components were passed through the requested Animate UI CLI `animate all` dry-run and apply flow, with Motion also used for page transitions.

- [shadcn/ui Vite installation](https://ui.shadcn.com/docs/installation/vite)
- [Bklit installation](https://bklit.com/docs/installation)
- [Bklit Area Chart API](https://bklit.com/docs/components/area-chart)
- [Bklit Ring Chart API](https://bklit.com/docs/components/ring-chart)
- [Animate UI CLI](https://animate-ui.com/docs/cli)
