# Furniture editor and saved designs

Proposed implementation spec · Hoofien 3 · baseline commit `7813d4c`

## Outcome

Someone furnishing this apartment can open the current scene, make a copy, try a different arrangement on either floor, compare it with the original from the same viewpoint, and come back to it after closing the browser. Each design covers both floors. Editing is cosmetic. The apartment shell stays shared.

The two deliverables are an editor and a local design library. A stack migration is a prerequisite. Ship one static site at the current URL. Keep the viewer useful without entering the editor.

**Out of scope** — construction changes, editing built-ins or lighting systems, photorealistic generation, arbitrary model uploads, shopping, prices, totals, budgeting, accounts, remote storage, collaboration and public design links. Do not add placeholder commerce fields or UI. Stable item IDs are sufficient for a possible later add-on.

## Primary acceptance journey

1. Open `/#living` in a fresh browser. The existing furnished room appears with **Original** selected. Open **Edit furniture**. Offer **Create editable copy** with a suggested unique name and Cancel. Cancel leaves the view untouched.
2. Accept the name “Open living room”. Show the lower floor directly overhead. Select the sofa by a cushion. Drag the whole sofa, change its width in cm, rotate it and recolor its upholstery. The cushions, legs and shadow follow. The other seats keep their colors.
3. Move one dining chair independently. Add a rug, duplicate an armchair, delete the duplicate and undo the deletion. Switch upstairs, move the pink room bench. Return downstairs. Both edits survive.
4. Choose **Done**, inspect the living room, then switch designs from the same camera position. Original still shows its initial furniture. Walk through the edited design and inspect the upper rooms.
5. Reload. The selected design and committed edits survive. Export it, import it as another copy and edit the copy independently. Delete both user designs and return to Original.

## Technical approach

Use Node 22 for tooling, npm with a committed lockfile, Vite, React, strict TypeScript, vanilla CSS, Zustand and imperative Three.js. Start with Three r180 to match the embedded build. Import OrbitControls and RoundedBoxGeometry from matching Three addons. No server runtime, router, database or React Three Fiber. Preserve the current visual language and responsive controls.

Suggested boundaries, adjustable as long as the responsibilities stay separate:

| Area | Responsibility |
| --- | --- |
| `src/model/` | Plain types, original data, catalog metadata, coordinate conversions, placement, validation and pure commands. No DOM or Three dependencies. |
| `src/store/` | Zustand store for library, editor session, history and persistence status. Keep saved documents serializable. |
| `src/storage/` | Versioned JSON codec, localStorage adapter, import/export and recovery. |
| `src/scene/` | Existing shell, renderer, lighting, camera modes, procedural item factories, keyed item groups, picking and temporary previews. |
| `src/ui/` | Viewer controls, editor toolbar, catalog, item list, inspector, design manager and dialogs. |
| `tests/` | Unit fixtures and browser journeys. Keep private media out of fixtures. |

Mount one renderer on a React-owned canvas. Give React a small scene interface for view, resize, design updates, selection, previews and disposal. Emit item IDs and floor coordinates back to commands. Keep Three objects, pointer state and animation handles outside persisted state. Subscribe to relevant changes only. Reuse unchanged groups by ID, update transforms in place and rebuild only changed geometry if necessary. Keep drawing on demand except during active movement. Clean up controls, timers, listeners, pointer capture, GPU resources and observers on teardown. Verify React development remounts do not double-bind handlers.

### Migration and deployment

- Before extraction, capture baseline screenshots at 1440×900 and 390×844 for both cutaways and five room presets. Record current controls and verify the production build. Use a local HTTP server. The finished site requires HTTP(S), so replace README instructions to open the file directly.
- In `index.html`, start from the authored script marked `// Plan coordinates in apt.jpeg`. Replace the inline vendor bundle with imports. Port the existing geometry, contact shader, materials, textures, lighting, exteriors and camera math before changing furniture ownership. Keep current CSS and layout while moving controls into React. Avoid a second copy of the scene.
- Preserve `#lower`, `#upper`, `#living`, `#kitchen`, `#bedroom`, `#room1`, `#room2`, hash navigation and unknown-hash fallback to lower. Room 1 is pink and uses `floor-2-room-2.jpeg`. Room 2 is green and uses `floor-2-room-1.jpeg`. Preserve photo/plan toggles, expanded view, orbit, pan, zoom, reset, floor finish preview, scale calibration, furniture visibility, Walk, keyboard and touch controls.
- Move the six images, brand assets, favicon, manifest, `404.html` and `_headers` to Vite's public directory with URLs unchanged. Never use the repository root as publicDir. Keep `apt-video.mp4` and any extracted frames local and unpublished. Ignore node_modules, dist and generated test output.
- Run Vite build then adapt `scripts/build.mjs` to inject metadata into the **built** HTML, preserving hashed entrypoints. Keep a reliable marker, fail if missing, retain HTTPS validation and current SITE_URL / preview / URL precedence. Preserve canonical, Open Graph, Twitter and share-card URLs. Change Netlify command to `npm run build`, keep Node 22, dist and production SITE_URL. No SPA redirect needed.
- Provide `npm run dev`, `typecheck`, `test` (non-watch), `test:e2e`, `build` and `preview`. Document setup, Playwright browser installation, build environment, local-only save behavior, backup and restore in README.

## Scene ownership and catalog

The current `furnishings` arrays are visibility groups. They mix fixed and movable parts. Inventory authored mesh blocks before extracting them. Every existing visible part must have exactly one owner. Preserve original placement and appearance, including details that differ from the older photos.

| Area | Required editable units, one instance per independent piece |
| --- | --- |
| Living | Sofa with cushions, two rust armchairs, coffee table, patterned rug, media console, bench, standing lamp and individual floor plants |
| Dining and kitchen | Round table with flowers, four chairs, two stools, freestanding hutch with its contents and plant, kitchen runner |
| Stair and balcony | Piano, office desk with desktop accessories, rolling chair, two outdoor benches, outdoor table, plant stand with pots |
| Primary bedroom | Bed with bedding and pillows, two bedside tables |
| Upper hall | Desk with desktop accessories, chair, freestanding storage sections with contents |
| Room 1 | Pink storage bed with bedding, foot bench, dressing table with accessories, pouf |
| Room 2 | Double bed with bedding, bedside table, round rug, low cabinet |

Keep walls, doors, glazing, railings, stairs, floors, ceilings, kitchen units, appliances, sanitary fixtures, wardrobes, built-in shelving, mounted TVs, wall art, wall shelves, fixed lights, AC, fans and exterior scenery fixed. Standalone floor lamps and floor plants are editable. Keep mounted decor fixed even when adjacent furniture moves. For ambiguous fragments follow their physical support and document choices in the inventory. The TV stays when the console moves. No arbitrary vertical placement or wall mounting in v1.

- Author one typed catalog entry per reusable furniture variant with stable key, category, human label, default dimensions, default color, recolorable material slot, footprint and factory. Reuse existing procedural shapes. Include all extracted variants in **Add furniture** on either floor. Categories can be Seating, Tables and desks, Beds, Storage, Rugs, Lighting, Plants and Other. Show label and dimensions, with a simple swatch or silhouette. No external assets required.
- Give each instance a root centered on its footprint with its base at floor height. Keep child transforms local. Preserve rotations when extracting from `placed`, corner-based `box` and center-based `disk`. Author nominal dimensions excluding accessories and shadows. The local X axis is width and Z is depth. Orient seating with its back toward local +Z. Verify against the original before normalizing axes.
- Exclude editable roots from cross-item `batchParts` merging. Batch static parts as before. Do not mutate cached shared materials. Apply the chosen color only to the designated surface, e.g. upholstery, tabletop, bed frame, pot or rug base. Preserve accent details. Dispose item-owned resources without disposing shared resources.
- Replace world-positioned furniture shadows with local shadows owned by each item. Split shared shadows where necessary. Keep architectural shadows fixed. Neither shadows nor selection overlays participate in picking. Remove obsolete mesh calls and leftover shadows.
- Apply cutaway height reductions such as hutch and hall storage only to a visual child in cutaway modes. Full dimensions and saved transforms stay unchanged. Keep fixed cabinetry visible when hiding editable furniture. The visibility toggle affects all editable items and attached details on the active design, without modifying data.

## Coordinates and dimensions

Use the existing aligned, unscaled floor-local plan coordinates for saved centers. Both levels use Y up, X right and Z down in the overhead view. Use an orthographic camera above the floor with up vector (0,0,-1). Store positive clockwise degrees viewed from above. Set Three rotation.y to minus the angle in radians. Normalize to [0,360).

- Authored upper-floor X includes a 511-unit drawing offset. Subtract it once during extraction only. Lower X 83 and upper source X 594 both become local X 83. Do not subtract it from coordinates already converted by helpers.
- Keep living width as one apartment-wide calibration, default 420 cm, integer 250–700. The 396 plan units between X 83 and 479 span that width. Horizontal cm per plan unit = calibrated width / 396. Vertical cm per unit = 420 / 396. Preserve the existing level X/Z scale of width / 420 around (281,738) and unscaled Y. Use inverse level world transforms after ray-plane intersection. Never apply calibration twice.
- Persist nominal sizes in plan units so calibration retains the viewer's existing behavior. Convert inspector values to and from cm at the boundary. Example: 99 units displays as 105 cm at width 420 and 110 cm at width 440. Changing calibration reinterprets horizontal sizes and distances for every design, including Original. It never moves items relative to the plan. Explain this before applying. Show measurements as estimates. Height remains unchanged. Avoid rounding saved data when opening the inspector.
- Scale each root by requested dimensions divided by its authored nominal dimensions. Rotate around center. Size changes never affect other instances. Floor finish remains a per-floor viewer preference with current defaults grey tile below and light oak above. Neither finish nor calibration is a furniture edit.

## Design data and commands

Use the following contract or an equivalent with the same serialized fields. Treat saved keys and catalog IDs as stable across builds.

```ts
type Floor = 'lower' | 'upper'
type Item = {
  id: string
  catalogId: string
  floor: Floor
  x: number
  z: number
  yawDeg: number
  width: number
  depth: number
  height: number
  color: string  // #RRGGBB, sRGB
}
type Design = {
  id: string
  name: string
  updatedAt: string // ISO UTC
  items: Item[]
}
type LibraryV1 = {
  version: 1
  activeId: string // 'original' or a saved design ID
  widthCm: number
  designs: Design[] // user designs only
}
type ExportV1 = {
  version: 1
  apartment: 'hoofien-3-tlv'
  widthCm: number
  design: Design
}
```

Provide Original as immutable checked-in seed data with deterministic IDs such as `lower-dining-chair-1`. The seed must render without storage. Use crypto.randomUUID for user designs and new items. Item IDs are scoped to a design. Copying a design preserves its item IDs and deep copies its data. Duplicating one item always creates a new item ID. Key scene updates by design and item identity or explicitly reconcile on design change.

- Implement pure operations for create from Original, duplicate design, rename, delete, activate, add item, patch transform/color, duplicate item and remove item. No empty-design flow needed. A user may delete all items. Keep derived catalog details out of documents.
- **Designs** is available in viewer and editor. Show active name, Original with a lock, saved names and last modified time. List Original first, then most recently modified. **New design** always starts from Original. **Duplicate** starts from the chosen design. Activate newly created designs. On Original, **Edit furniture** prompts for an editable copy before any mutation. Never silently write to Original. Allow exporting Original.
- Trim names, require 1–60 characters and case-insensitive uniqueness including Original. Suggest “Design 1” or “Name copy” with numeric suffixes as needed. Show inline errors. Rename and delete only user designs. Confirm deletion by name and explain it cannot be undone. Deleting the active design returns to Original in viewer mode. Deleting another keeps current work intact.
- Switching designs in viewer mode preserves floor, view, camera pose and zoom for visual comparison. If a reference photo is open, close it to reveal the updated scene. Clear selection and previews. Switching to Original while editing exits edit mode to the corresponding floor viewer. Switching between editable designs may stay overhead. Never auto-switch a design based on a hash. Photos always show reference material.
- Keep up to 50 undoable item commands for the active design across floors and viewer/editor transitions. Immutable before/after item snapshots are sufficient. Clear redo on a new edit and both stacks on design change or reload. Undo/redo are saved changes. Exclude navigation, selection, preferences and design management. One completed drag, one color interaction or one applied inspector change equals one command. Ignore no-ops and canceled gestures. Clear stale selection when an item disappears.

## Editor behavior

### Mode and layout

- Start in viewer mode. **Edit furniture** remembers the current view and camera, closes reference overlays, stops Walk and opens a fitted overhead plan of the current floor. Show furniture temporarily even if hidden. Disable orbit, Walk, room shortcuts and reference controls during editing. Keep floor switching, fit, zoom and pan available.
- **Done** exits without an extra save step. Restore the previous view and camera if still on the entry floor, otherwise open the selected floor cutaway. Restore the viewer visibility preference. A browser hash navigation during editing cancels previews and opens the requested viewer route. No editor URL state required.
- Provide a compact toolbar with the design name, save status, floor selector, Add furniture, Items, Undo, Redo and Done. On desktop use a side panel for catalog, list or inspector. On mobile use one collapsible bottom sheet and a compact toolbar. Resize the camera viewport for available space. Keep the selected piece reachable above the sheet. Fit the whole usable floor on first entry and on floor switch.
- Keep Edit, Add, Done, undo/redo and destructive confirmation accessible on touch. Use actual buttons with accessible names, hover/focus tooltips for icons, visible focus, labeled inputs with units, 44 px touch targets, keyboard-accessible dialogs with focus return and live status for save errors. Do not signal invalid placement by color alone.

### Picking and gestures

1. Raycast visible active-floor editable descendants only. Resolve the nearest hit to its owning item. Prefer furniture over a rug underneath. Outline the footprint and show a facing marker. Tap blank space to deselect. **Items** lists every active-floor object with distinguishable labels such as “Dining chair 3”. Selecting a row focuses the item in plan, including obscured rugs and overlapping pieces.
2. On primary pointer down over a piece, record item, pointer ID, initial transform and floor-plane grab offset. Capture the pointer. After 5 CSS pixels of movement, preview translation on Y=0 without jumping the center to the pointer. Use the canvas bounding rect for normalized coordinates. On release commit once if valid. Pointer cancel, lost capture before release, Escape, blur, mode/floor change or component teardown reverts the preview. Release capture safely.
3. Drag empty space to pan. Wheel or pinch zooms with bounds that allow whole-floor fit and close work. Two fingers pan and zoom, canceling any one-finger item preview first. Do not resume a drag until all fingers lift. Restrict touch-action suppression to the canvas. Scrolling panels must never move the scene.
4. Inspector shows item name, width/depth/height in cm, angle in degrees, color swatches and custom color, rotate ±15°, Duplicate and Delete. Allow direct angle entry and independent dimensions, with equal width/depth for circular items. Edit numeric fields as drafts, commit on Enter or blur, Escape restores. Reject blank, nonfinite and nonpositive sizes. Limit horizontal dimensions to 0.1–1500 plan units and height to the floor ceiling in model units. Display meaningful cm limits. Keep default geometry proportions until explicitly changed.
5. Arrow keys nudge a selection 1 cm in plan, Shift+arrow 10 cm. Delete/Backspace removes it with Undo available. Cmd/Ctrl+Z undoes, Shift+Cmd/Ctrl+Z or Ctrl+Y redoes. Ignore editor shortcuts while typing, using a native input or interacting with a modal. Escape closes the topmost temporary interaction first, then clears selection. Buttons provide the same essential functions without shortcuts. Provide four directional nudge buttons for precise touch placement.

### Placement rules

- Support translation on the active floor only. Use the union of floor slabs from `start(i,end)` in aligned local coordinates. Both floors span X 83–479 starting at Z 128. Lower ends at Z 1238, upper at Z 1347. The upper cutout spans X 83–161 at Z 796–1058. Derive these bounds from the same constants as the shell. Include the balcony and office. Exclude the upper stair opening, exterior gallery and space outside the slab. Check the entire rotated nominal footprint against this union, including edges that could cross the stair void even when corners are inside. Use an oriented rectangle or a circle for round pieces. Allow boundary contact with a small floating-point tolerance. Do not include decorative overhangs or shadows in bounds.
- Interior partitions, other furniture, door swings and clearance are visual checks by the user. Allow overlaps for rugs, tucked chairs and the piano under the stairs. State this limitation in editor help. No physics, auto-layout or collision engine. Validate all original footprints against the same rules. Correct inaccurate footprint metadata instead of shifting original furniture.
- Invalid previews show a dashed outline and “Keep the item on the floor”. On release revert without a command. Reject an invalid inspector edit with an inline reason. Never drop an item silently or clamp dimensions without feedback.
- Add at the visible plan center using catalog defaults, duplicate near the source with a 25 cm diagonal offset and identical properties. If outside bounds or directly stacked, search nearby positions on a deterministic 10 cm grid in increasing distance, preferring unoccupied space. Allow partial overlap if needed, avoiding identical centers. If no legal position exists, do nothing and explain why. Select and reveal the new item immediately. Adding or duplicating and placing it is one undo step.

## Local saves, backup and recovery

Use a single versioned localStorage document at `hoofien3.designs.v1`. Initialize once before the first scene render. A missing key means Original, width 420 and no user designs. Persist after each completed mutation, activation or calibration change via one setItem. Do not write previews, selection, camera, undo stacks, photo state or per-frame changes. Do not update a design timestamp on simple activation. Preserve item order for deterministic labels.

- Show **Saved on this device** after successful writes and explain that designs belong to this browser and origin. A different device, preview URL or cleared site storage will not have them. Provide **Export JSON** and **Import JSON** in Designs.
- Catch read, parsing, validation, permission and quota failures. Never silently replace malformed or newer data with an empty library. On unreadable data start a temporary session with Original, show a persistent warning, preserve the key and offer raw download when readable. Require explicit confirmation before resetting stored data. Never reset automatically on refresh.
- If writing fails, keep edits in memory, show **Unsaved changes** with Retry and Export, and warn on unload while dirty where supported. Retry writes the complete latest library. Clear the warning only after success. If another tab changes the key, pause automatic writes and offer reload from storage or explicit overwrite with confirmation. Allow export first. No automatic merging. Only enable overwrite for a fully loaded library. After a failed read, require recovery or explicit reset first.
- Export one design as UTF-8 JSON with apartment ID, schema version and calibration. Never include browser-specific state, HTML, image data or geometry. Import through a local file picker. Validate before mutation. Create a new design ID and unique proposed name, then activate on confirmation. Never overwrite an existing design. When widths differ, show both and explain the imported layout retains its plan proportions at the current calibration. Require confirmation and leave global calibration untouched.
- Share validation across hydration and import. Accept only the supported version, correct envelope and apartment on imports, valid floor and catalog keys, unique nonempty IDs in scope, valid names, ISO timestamps, hex colors, finite normalized angles, legal sizes, calibration and footprints. Reject malformed arrays and duplicate IDs. An otherwise valid library with a stale activeId falls back to Original. Reconstruct records from allowed fields only. Render names as text. Report the first actionable error without partially importing. Keep a v1 fixture to guard future catalog or schema changes.

## Implementation sequence and verification

Complete these milestones in order. Keep each runnable. Do not deploy as part of implementation unless requested.

1. **Viewer parity.** Capture baselines, migrate tooling and scene, update Netlify pipeline. Compare screenshots and exercise every preset, reference toggle, navigation and Walk on desktop and mobile. Resolve missing geometry or lighting changes before extraction.
2. **Original as data.** Add catalog, verified inventory, seed and keyed groups. Render Original through the same path as user designs. Compare against baselines again. Verify each item can be moved in a test without leaving a duplicate, floating detail or stale shadow. Check both levels and hidden furniture.
3. **Design library.** Implement commands, validation, local adapter, manager, Original protection, history, import/export and recovery. Exercise via unit tests and UI before wiring gestures.
4. **Editor.** Implement overhead camera, selection, gestures, inspector, catalog and list. Wire commit/cancel and responsive behavior. Verify the primary journey with real pointer events.
5. **Regression and handoff.** Run the checks below on a clean install. Update README. Report commands, results, remaining limitations and before/after screenshots of both floors plus desktop and mobile editor states. Keep screenshots local unless sharing is requested.

### Automated tests

Use Vitest for domain tests and Playwright against the built preview with WebGL enabled. Fail browser tests on unexpected page exceptions. Do not treat a blank or unavailable WebGL canvas as a pass.

| Suite | Required assertions |
| --- | --- |
| Coordinates | Lower and upper plan alignment, inverse world mapping at 250/420/700 cm, cm round trips, clockwise rotation, fixed Y, screenshot or projection check that pointer drag follows the cursor after zoom and resize |
| Footprints | Every seed item valid, outside edge rejected, stair void crossing rejected, rug under sofa allowed, circular size lock, duplicate near boundary finds a legal spot |
| Commands | Frozen Original unchanged, independent copies, fresh IDs, recolor isolation, no-op and canceled edits excluded, one long drag equals one undo, redo invalidation, history bound and cross-floor undo |
| Storage | Round trip both floors and calibration, last active design, unknown version, bad catalog ID, malformed JSON, duplicate ID, invalid numbers, blocked storage, quota failure and retry, stale tab, import name collision and differing calibration |
| Desktop | Primary journey, hash reload, camera preserved across comparison, furniture visibility, room reference mapping, Walk after editing, keyboard controls and no accidental deletion while typing |
| Mobile | 390×844 touch selection, drag, second-finger cancellation, pinch/pan, list selection of covered rug, scrolling sheet, rotate/resize, duplicate/delete/undo and reload. Check landscape resize and toolbar reachability at 320 px width |
| Build | Production and preview metadata use expected origins, HTML loads hashed JS/CSS, all six reference images and brand files return successfully, 404/headers/manifest present, no video, extracted frames or source-only files in dist |

### Clean verification commands

```sh
npm ci
npm run typecheck
npm test
npx playwright install chromium
SITE_URL=https://hoofien-3.netlify.app/ npm run build
npm run test:e2e
CONTEXT=deploy-preview DEPLOY_PRIME_URL=https://preview.example.org npm run build
```

Run the last command with SITE_URL unset. Configure Playwright to start the preview server for the built output. Verify the preview metadata separately after the final build. Manually inspect room views and both cutaways at the baseline sizes, paying special attention to upper-floor offsets, the open stair, fabric colors, kitchen details, shadows and clipped controls. Repeatedly switch designs and enter/exit edit mode. Check that a single gesture produces one action and renderer resource counts stabilize.

**Done** means the primary journey works on desktop and touch, the original viewer remains usable, the clean checks pass, failures are recoverable and a static build contains only public assets. Document any checks that could not run.
