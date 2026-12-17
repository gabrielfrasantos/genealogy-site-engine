---
name: frontend-change
description: Change the site's page (HTML, CSS, browser JS in src/page) and prove it with the visual, smoke and logic tests. Use for any edit under src/page or to what the Worker renders.
---

# Change the front end

The page is `src/page/template.html` plus the included `styles/*.css` and `scripts/*.js`, served as one HTML document.
Read `frontend-practices` first for the conventions.

1. **Baseline**: `npm run test:e2e` is green, then take a local visual baseline of the unchanged page:
   `npm run test:visual:baseline` (writes `.visual-local/`, git-ignored).
2. **Edit** under `src/page/`. `npm run dev` shows the fixture family with hot reload.
   Visible words go in `site.json` texts (pt and en), not in code, unless they are generic UI.
3. **Run the checks**:
   ```bash
   npm run check
   npm run test:e2e
   ```
   - `test:e2e` compares against your local baseline. A visual failure writes `test-results/**/*-diff.png`: look at every diff.
   - Unintended diff → fix the code.
   - Intended diff → open each `*-actual.png` and confirm it shows what you meant, in both languages and on mobile.
4. **New behaviour gets a test**: a smoke assertion in `tests/e2e/smoke.spec.ts`; logic that computes something (counts, labels, filters) also gets a typed version in `src/lib/` with a unit test, and a check in `tests/e2e/logic.spec.ts` that the page agrees.
5. **Real sites** (when `_sites/` exists locally): run the parity suite to see the change on real data without committing anything from it:
   ```bash
   node scripts/local-seed.ts _sites/genealogia && npx vite dev --port 8787
   PARITY_SITE=genealogia PARITY_URL=http://localhost:8787/ npx playwright test --project=parity
   ```
6. **The gate is CI.** Committed snapshots (`tests/e2e/__screenshots__/`) are rendered in the CI Playwright container, because other machines rasterise fonts differently. Push the branch; the CI `e2e` job must pass.
   For an intended visual change, refresh them there: run the CI workflow by hand with `update_snapshots` on your branch
   (`gh api -X POST repos/<owner>/<repo>/actions/workflows/ci.yml/dispatches -f ref=<branch> -F 'inputs[update_snapshots]=true'`),
   download the `visual-snapshots` artifact, look at every changed image, copy them into `tests/e2e/__screenshots__/` and commit them saying why they changed.
