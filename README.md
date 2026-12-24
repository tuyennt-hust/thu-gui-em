# Thư gửi em

A Vietnamese Christmas letter prototype built with TypeScript, GSAP, CSS and Vite. Activate the wax seal by touch, mouse or keyboard to enter a four-digit test PIN. After validation, a six-second sequence lifts the seal, opens the flap and reveals a title sheet. Reduced motion skips directly to the sheet. Press R during or after the sequence in development to reset.

## Reading the book

Activate the title sheet with a tap, click, Enter or Space. Turn pages by tapping the left or right side, swiping horizontally, using the arrow keys or selecting the navigation buttons. Before the last page, select **Gấp thư** or press Escape to return to the title sheet. Pages never advance on their own. While ink is appearing, tap the reading area once or press Space or Enter with the spread focused to finish the current reveal. Swipe or use the navigation controls to move directly. Reduced motion shows text immediately.

On the last page, a thank-you and snowfall follow the handwriting. Select **Gấp thư lại** or press Escape to fold the book, return the sheet to its envelope and reveal the closing wish. The music fades while the envelope returns and falls silent after the wish. Select **Đọc lại thư** to unlock again. Reduced motion omits the falling snow and shows the wish immediately.

The ten public samples live in `src/pages.ts`. Keep only non-sensitive examples there because this module ships with the application. The reader uses one page in portrait and pairs on wide displays. It retains the current logical page across rotation. Long pages fit within a readable size range, then scroll if necessary.

### Local letter

Keep personal copy exclusively in the ignored `private/letter.json` file. Use a UTF-8 JSON array with an even page count. Each object has a nonempty `paragraphs` array of strings and optional `salutation`, `closing` and `signature` strings. Keep the first two paragraphs of page five short for the separate writing beats. Reload and unlock again after editing.

The development server reads this file only after successful local PIN validation on a same-origin loopback request. Missing or malformed local data uses the sample. Automated PIN fixtures use the sample unless a local test process explicitly opts in with `LOCAL_LETTER_PREVIEW=1`. Keep that option unset for routine tests. Keep the server on loopback and the ignored handover directory private.

## Local setup

Use Node.js 24, npm and Google Chrome for browser tests.

1. Run `npm ci`.
2. Place a locally authorized 1281 × 861 WebP image at `.reference/desk.webp`. The interaction expects the seal center at (909, 580). The original artwork is excluded from this repository. Without an image the app displays an unavailable message and the browser tests cannot run.
3. Run `npm run dev`. Enter a disposable four-digit PIN at the hidden terminal prompt and press Enter.
4. Open the printed URL, normally `http://localhost:5173/thu-gui-em/`.

The development server reads the PIN from the ignored plain-text file `private/test.pin`. Use `npm run pin` to replace it. Keep the server local and never reuse a personal PIN. This mock interaction provides no access control.

## Handwriting

The file `private/letterforms.json` contains reusable stroke data. It is optional in development and excluded from Git and the frontend build. The renderer falls back to Great Vibes for missing words and the closing line, then system serif if the font fails. Great Vibes is distributed under [SIL OFL 1.1](public/fonts/OFL-GreatVibes.txt). No per-sentence paths are needed.

The window emits `handwriting:start`, `handwriting:line-start`, `handwriting:pause`, `handwriting:skip` and `handwriting:complete`. Adjust the positive speed multiplier in `src/ink.ts` to change the pace.

## Development

| Command | Purpose |
| --- | --- |
| `npm run typecheck` | Check strict TypeScript types |
| `npm run build` | Build the frontend in `dist/` |
| `npm run test:release` | After building, test authentication and delivery locally with synthetic data |
| `npm test` | After building, run desktop and mobile Playwright checks in Chrome using a temporary PIN |
| `npm run preview` | Preview the build locally at `/thu-gui-em/` |

Vite serves the local photograph separately during development and preview. Canvas layers sample the photograph in memory. The build contains no photograph or personal letter. Tests write screenshots to `.handover/phase-08/regression/`. To record silent Playwright regression videos in PowerShell, run the following after building.

```powershell
$env:PLAYWRIGHT_BROWSERS_PATH = "$PWD/node_modules/.pw"
node node_modules/playwright-core/cli.js install ffmpeg
$env:RECORD = '1'
npm test
```

The `letter:stage` window event exposes the current stage name through `detail`. The reader also emits `letter:book-opening`, `letter:page-turning` and `letter:book-closing` with a one-based `detail.page`.

## Private runtime

Static preview stays locked. Use Node 24 with native HTTPS and a dedicated origin for the private reader. Build before injecting secrets. Run `npm start` from the project root with the following server-only settings.

- Set `LETTER_ORIGIN` to the exact HTTPS origin without a trailing slash. Serve `/thu-gui-em/` with the original Host. Provide `TLS_KEY_FILE` and `TLS_CERT_FILE`. Defaults are `BIND_HOST=127.0.0.1` and `PORT=8443`.
- Mount `LETTER_DIR` with both JSON files and `DESK_FILE` with an authorized WebP outside the web root, read-only.
- Store `LETTER_PIN` as four digits and `SESSION_KEY` as 32 independent random bytes encoded as unpadded base64url. Configure `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` for a dedicated durable database supporting EVAL and GETDEL.
- On a trusted local machine set only `LETTER_ORIGIN` for `npm run invite`. This overwrites `private/invitation.txt` and `private/invite-digest.env`. Install the resulting `INVITE_SHA256` on every server and restart together to activate or rotate. Share the link and PIN separately. Never log bodies, cookies or secret values.

The link authorizes the desk for 24 hours after exchange. Each reading requires PIN validation and consumes a short-lived grant. The link remains reusable until rotation. Keep private mounts and runtime credentials out of build jobs, Vite variables, snapshots and upload contexts.

## Cloud compatibility

The optional Vercel Node 24 adapter uses the same authentication and delivery rules as the HTTPS server. Run `npm run build:cloud`, `npm run test:release` and `npm run test:cloud` locally. The cloud build creates an allowlisted static tree under `cloud-output/thu-gui-em/`. Use a clean checkout when asset names change. Git-triggered Vercel deployments are disabled in `vercel.json`.

Use only direct Vercel ingress on a dedicated production hostname, with system environment variables enabled and no proxy in front. Configure the same origin, PIN, session key, invitation digest and Redis credentials as above. Replace file mounts and TLS settings with an independent `ASSET_KEY`. A local transfer utility encrypts two private objects using AES-256-GCM before storage in dedicated Redis. Keep keys, credentials, source files and invitation links outside release archives. Never run a transfer or deployment without owner approval and asset clearance. Hosted behavior still requires verification with synthetic data.

## Sound

The speaker or seal activates Web Audio and loads the effects bank. The seal prepares First Snow. Unlocking starts it and prepares Unspoken Words for the first settled view of page 5. Muting preserves playback position and stores only a boolean preference. The original renders in `public/audio/` work offline from the local server. To regenerate them, run `python tools/score.py path/to/ffmpeg` with NumPy and SciPy installed.

Edit `src/audio/config.ts` to change the mix. The default `auto` mode tries authorized local MP3s in `private/audio/date.mp3` (A) and `private/audio/katawaredoki.mp3` (B), falling back individually to the original scores. Use `temporary` for originals only or `external` for local files only. Keep the development server on loopback since it serves these files to connected clients. Production has no private audio routes. External-only mode is silent there.

Track `level` is linear gain and `offset` is in seconds. Set `loop` per track. The three fade durations use seconds. Set `penEnabled` to false or the last number of an individual cue to zero to silence it. For a future public release, obtain distribution rights separately and add only approved exports to the public asset list. Never copy the private directory into the build.
