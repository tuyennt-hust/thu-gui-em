# Thư gửi em

A Vietnamese Christmas letter prototype built with vanilla TypeScript, CSS and Vite. Activate the wax seal by touch, mouse or keyboard to enter a four-digit test PIN. A correct entry briefly highlights the seal, then the scene resets.

## Local setup

Use Node.js 24, npm and Google Chrome for browser tests.

1. Run `npm ci`.
2. Place a locally authorized 1281 × 861 WebP image at `.reference/desk.webp`. The interaction expects the seal center at (909, 580). The original artwork is excluded from this repository. Without an image the app displays an unavailable message and the browser tests cannot run.
3. Run `npm run dev`. Enter a disposable four-digit PIN at the hidden terminal prompt and press Enter.
4. Open the printed URL, normally `http://localhost:5173/thu-gui-em/`.

The development server reads the PIN from the ignored plain-text file `private/test.pin`. Use `npm run pin` to replace it. Keep the server local and never reuse a personal PIN. This mock interaction provides no access control.

## Development

| Command | Purpose |
| --- | --- |
| `npm run typecheck` | Check strict TypeScript types |
| `npm run build` | Build the static app in `dist/` with PIN validation disabled |
| `npm test` | After building, run desktop and mobile Playwright checks in Chrome using a temporary PIN |
| `npm run preview` | Preview the build locally at `/thu-gui-em/` |

Vite serves the local photograph separately during development and preview. The build contains no photograph or personal letter. Tests write screenshots to `test-results/`.
