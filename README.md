# Hoofien 3 apartment study

<p align="center">
  <img src="docs/lower-floor.jpg" alt="Furnished 3D model of the apartment's lower floor" width="800">
</p>

Explore both floors of the apartment in 3D, open the reference plan and room photos, and try furniture layouts. Every design covers both floors. The model follows the resident’s walkthrough where it differs from older reference photos. Measurements, furniture placement and exterior views are estimates.

## Run locally

Use Node.js 22 and npm. The app runs over HTTP(S) with WebGL 2.

```sh
npm ci
npm run dev
```

Open the local URL printed by Vite. Add `#lower`, `#upper`, `#living`, `#kitchen`, `#bedroom`, `#room1` or `#room2` to open a specific view. Room 1 is pink and Room 2 is green.

## Edit and back up designs

1. Open **Edit furniture** and create an editable copy of Original. The editor opens on the current floor. Drag pieces in the plan or use **Items** to select covered pieces. **Done** returns to the viewer.
2. Open **Designs** to compare layouts from the same camera view, rename designs or create another copy. The lock marks Original.
3. Use **Export JSON** to keep a backup of each design. Pick a backup with **Import JSON**, then confirm its name. The imported copy keeps its layout at the current apartment calibration.

Designs and the living room calibration are saved in local storage for the current browser and address. Preview URLs, other browsers and other devices each have their own library. Export backups before clearing site data. Saving sends no design data over the network. Reference photos always show the original reference material.

If the browser blocks saving or runs out of space, edits stay in the tab. Open **Designs** to retry or export. If another tab changed the library, export work you want to keep before reloading from storage or confirming an overwrite. If stored data cannot be read, download the raw backup when available before confirming a reset.

Only the furniture footprint and floor bounds are checked. Inspect walls, furniture overlap, door swings and walking space yourself. Changing scale updates estimated widths, depths and distances across every design. Positions relative to the plan and heights stay fixed.

## Furniture catalog

Open **Edit furniture → Add furniture** (on phones, **Add**). Search by name or filter by category. **Custom pieces** shows furniture modeled separately from the original apartment, including a sample lounge chair and sideboard. Tap a preview to place a copy on the current floor, then drag, rotate, resize or recolor it. The catalog stays unchanged.

To have a new piece modeled, provide a photo and overall width × depth × height in cm. A side view helps with depth, cushions and legs. The model and catalog entry ship with the next app build. Reference photos stay outside the published assets.

New custom pieces use their specified measurements at insertion. Adjusting the apartment scale later recalibrates placed furniture with the rest of the design. See the [authoring notes](docs/furniture-inventory.md#adding-a-custom-piece) for details.

## Build and verify

```sh
npm ci
npm run typecheck
npm test
npx playwright install chromium
SITE_URL=https://hoofien-3.netlify.app/ npm run build
npm run test:e2e
env -u SITE_URL CONTEXT=deploy-preview DEPLOY_PRIME_URL=https://preview.example.org npm run build
EXPECTED_ORIGIN=https://preview.example.org npm run test:e2e -- build.spec.ts
```

Playwright starts a local preview of `dist/` and needs Chromium with WebGL. To inspect the same output yourself, run `npm run preview`. Browser test screenshots, traces and private visual verification captures are ignored by Git.

Netlify builds with Node 22, runs `npm run build` and publishes `dist/`. Set `SITE_URL` to the public HTTPS origin for a manual build or to override the deploy metadata. Otherwise, builds outside production use `DEPLOY_PRIME_URL` when present, then fall back to `URL`. Production uses the `SITE_URL` in `netlify.toml`. The build adds canonical and social card URLs to Vite’s generated HTML.

The six public reference images and brand files live under `public/` with their existing URLs. Keep the resident’s recording and extracted frames outside `public/`. The published build uses procedural geometry and includes only the intended public assets.
