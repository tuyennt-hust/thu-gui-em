# Thư gửi em

A Vietnamese Christmas letter prototype built with TypeScript, GSAP, CSS and Vite. Activate the wax seal by touch, mouse or keyboard to enter a four-digit test PIN. After validation, a six-second sequence lifts the seal, opens the flap and reveals a title sheet. Reduced motion skips directly to the sheet. Press R during or after the sequence in development to reset.

## Reading the book

Activate the title sheet with a tap, click, Enter or Space. Turn pages by tapping the left or right side, swiping horizontally, using the arrow keys or selecting the navigation buttons. Before the last page, select **Gấp thư** or press Escape to return to the title sheet. Pages never advance on their own. While ink is appearing, tap the reading area once or press Space or Enter with the spread focused to finish the current reveal. Swipe or use the navigation controls to move directly. Reduced motion shows text immediately.

On the last page, a thank-you and snowfall follow the handwriting. Select **Gấp thư lại** or press Escape to fold the book, return the sheet to its envelope and reveal the closing wish. The music fades while the envelope returns and falls silent after the wish. Select **Đọc lại thư** to unlock again. Reduced motion omits the falling snow and shows the wish immediately.

The six Vietnamese samples live in `src/pages.ts`. Keep only non-sensitive examples there because this module ships with the application. Each page has a `paragraphs` array and optional `salutation`, `closing` and `signature` strings. Long pages scroll and warn in development. Split long passages manually. The reader uses a single page in portrait and paired pages on wide displays. The current logical page survives orientation changes.

## Local setup

Use Node.js 24, npm and Google Chrome for browser tests.

1. Run `npm ci`.
2. Place a locally authorized 1281 × 861 WebP image at `.reference/desk.webp`. The interaction expects the seal center at (909, 580). The original artwork is excluded from this repository. Without an image the app displays an unavailable message and the browser tests cannot run.
3. Run `npm run dev`. Enter a disposable four-digit PIN at the hidden terminal prompt and press Enter.
4. Open the printed URL, normally `http://localhost:5173/thu-gui-em/`.

The development server reads the PIN from the ignored plain-text file `private/test.pin`. Use `npm run pin` to replace it. Keep the server local and never reuse a personal PIN. This mock interaction provides no access control.

## Handwriting

The optional local development file `private/letterforms.json` contains reusable stroke data and is deliberately excluded from Git and production. Keep the dev server on loopback. The renderer falls back to Great Vibes for missing words and the closing line, then system serif if the font fails. Great Vibes is distributed under [SIL OFL 1.1](public/fonts/OFL-GreatVibes.txt). No per-sentence paths are needed.

The window emits `handwriting:start`, `handwriting:line-start`, `handwriting:pause`, `handwriting:skip` and `handwriting:complete`. Adjust the positive speed multiplier in `src/ink.ts` to change the pace.

## Development

| Command | Purpose |
| --- | --- |
| `npm run typecheck` | Check strict TypeScript types |
| `npm run build` | Build the static app in `dist/` with PIN validation disabled |
| `npm test` | After building, run desktop and mobile Playwright checks in Chrome using a temporary PIN |
| `npm run preview` | Preview the build locally at `/thu-gui-em/` |

Vite serves the local photograph separately during development and preview. Canvas layers sample the photograph in memory. The build contains no photograph or personal letter. Tests write screenshots to `.handover/phase-06/regression/`. To record silent Playwright regression videos in PowerShell, run the following after building.

```powershell
$env:PLAYWRIGHT_BROWSERS_PATH = "$PWD/node_modules/.pw"
node node_modules/playwright-core/cli.js install ffmpeg
$env:RECORD = '1'
npm test
```

The `letter:stage` window event exposes the current stage name through `detail`. The reader also emits `letter:book-opening`, `letter:page-turning` and `letter:book-closing` with a one-based `detail.page`.

## Sound

The speaker or seal activates Web Audio and loads the effects bank. The seal prepares First Snow. Unlocking starts it and prepares Unspoken Words for the first settled view of page 5. Muting preserves playback position and stores only a boolean preference. The original renders in `public/audio/` work offline from the local server. To regenerate them, run `python tools/score.py path/to/ffmpeg` with NumPy and SciPy installed.

Edit `src/audio/config.ts` to change the mix. The default `auto` mode tries authorized local MP3s in `private/audio/date.mp3` (A) and `private/audio/katawaredoki.mp3` (B), falling back individually to the original scores. Use `temporary` for originals only or `external` for local files only. Keep the development server on loopback since it serves these files to connected clients. Production has no private audio routes. External-only mode is silent there.

Track `level` is linear gain and `offset` is in seconds. Set `loop` per track. The three fade durations use seconds. Set `penEnabled` to false or the last number of an individual cue to zero to silence it. For a future public release, obtain distribution rights separately and add only approved exports to the public asset list. Never copy the private directory into the build.
