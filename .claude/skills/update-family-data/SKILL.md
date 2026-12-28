---
name: update-family-data
description: Change a deployed family site's content (people, documents, places, eras, texts, title, colours) and publish it to its KV namespace and vars. Use when the owner wants to add or fix family data, texts or settings of genealogia or frahiabergamasco.
---

# Update a site's family data

Real data never enters git. Work only in `_sites/<site>/` (git-ignored).

1. **Get the current content** (read-only):
   ```bash
   npm run site:download -- <env>          # e.g. genealogia; writes _sites/genealogia/{data,geo,bounds,site,vars}.json
   ```
   If `_sites/<site>/` already exists, compare first (`npm run site:status -- <env>` shows remote hashes); pass `--force` only when the local copy is disposable.
2. **Edit** the JSON. Formats: `src/schema/schemas.ts` (people rows, events, docs, places) and the fixture as an example. Keep IDs stable; a new person needs `father`/`mother` IDs that exist, a `path` from the root (`F`/`M` letters) and `gen = path.length + 1`.
   Someone who is only named in a document and has no FamilySearch page gets the next `LOCAL-0001` style id.
3. **Validate**:
   ```bash
   npm run validate -- _sites/<site>
   ```
   Errors block the upload. Warnings are allowed; mention new ones to the owner. If the owner knowingly accepts an error (the source document really says so), upload with `--allow-errors` and say which.
4. **Look at it locally**: `node scripts/local-seed.ts _sites/<site> && npx vite dev`. Check the changed person, era or document in both languages.
5. **Preview**: show the dry run, then ask before writing:
   ```bash
   npm run site:upload -- <site>-preview            # dry run: which keys change
   npm run site:upload -- <site>-preview --apply    # after the owner says yes
   npm run site:vars -- <site>-preview [--apply]    # only if vars.json changed
   ```
   Give the owner the preview URL (`npm run site:status -- <site>-preview` prints it).
6. **Production**, only after the owner confirms the preview: the same commands with `<site>` instead of `<site>-preview`.
   Changes show within about 5 minutes (edge cache 300 s, isolate memo 60 s).

Never paste real names or IDs into commit messages, issues or chat summaries meant for git; describe changes by count ("added 3 people, 2 documents").

## Audit scores (optional `audit` key)

The scores, problems and leads from [family-search-audit](https://github.com/gabrielfrasantos/family-search-audit)
are refreshed separately from the family data:

1. In family-search-audit: `python -m fsaudit <ROOT-ID> --tree --export-site /tmp/audit-export.json`
   (`--resume` continues a stopped run; the FamilySearch session token lasts a few hours).
2. `npm run audit:import -- /tmp/audit-export.json _sites/<site>` keeps the site's people, trims problems and leads,
   validates, and writes `_sites/<site>/audit.json` (git-ignored). It prints counts and sizes only.
3. Steps 4–6 above: look at it locally, then preview, then production. `site:upload` sends `audit` when the file exists
   and never deletes it from KV.

## Document scans (optional `scans` key, signed-in family only)

Once per site, each step with the owner's OK:
1. R2 is enabled on the account and the bucket `genealogy-scans-<site>` exists, with no public access; then add its `r2_buckets`
   binding to the site's envs in `wrangler.jsonc` (a binding to a missing bucket breaks the deploy).
2. Zero Trust is enabled, with one Access application covering `gfdossantos.com/<path>/private` and `<worker>-preview.<subdomain>.workers.dev/private`,
   and an Allow policy listing the family's e-mail addresses. Never write those addresses in git.
3. The team name and the application's AUD tag go in `_sites/<site>/vars.json` as `SCANS_ACCESS_TEAM` and `SCANS_ACCESS_AUD`.

For each document:
1. Images go in `_sites/<site>/scans/` under neutral names (`doc-0012-1.webp`: they are URLs, so no names of people).
2. Add it to `_sites/<site>/scans.json` (`ScanSchema` in `src/schema/schemas.ts`; the fixture is an example). Boxes are
   `[left, top, width, height]` as fractions of the page. A box proposed by a machine keeps `draft: true` until a person checks it.
   Give its source: `src` (archive), `coll`, `at` (book, folio, image), `u` (record link) and `o` per page (original in Drive).
   Write only what the scan or the owner's records support; say in `todo` what is missing. Validation warns about a scan with neither.
3. Leave out papers of living people (validation refuses them) and images the owner has not cleared.
4. Validate and look at it locally, then `npm run site -- images <env>` **before** `npm run site:upload -- <env>`, so no listed image is missing.
5. Check in a private window that `/private/scans.json` asks for the sign-in.
