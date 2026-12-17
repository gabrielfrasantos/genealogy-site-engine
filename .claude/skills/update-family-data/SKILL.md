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
