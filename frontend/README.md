# SudaPay frontend

React 19 + TypeScript + Vite. See the main `README.md` in the project folder
for how to run the whole app.

| Command | What it does |
|---|---|
| `npm run dev` | Development server on http://localhost:5173 (forwards `/api` to the backend on port 8000) |
| `npm run build` | Type check and production build in `dist/` |
| `npm run preview` | Serve the production build on http://localhost:4173 (service worker on) |
| `npm run lint` | Check the code with oxlint |
| `npm run e2e` | End-to-end tests (see `e2e/README.md`) |

Folders: `src/api` (API client), `src/auth` (login state, idle logout, guards),
`src/i18n` (Arabic and English), `src/components` (shared parts),
`src/pages` (screens), `src/styles` (design tokens and CSS), `public` (icons,
manifest, service worker), `e2e` (end-to-end tests).
