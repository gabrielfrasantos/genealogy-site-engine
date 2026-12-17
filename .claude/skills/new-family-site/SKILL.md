---
name: new-family-site
description: Add another family site (a new Worker with its own KV and vars) to this engine. Use when the owner wants a new genealogy site for another family or person.
---

# Add a family site

1. **Agree on names with the owner**: env/site id (lowercase-hyphen), Worker name, and how it will be reached. Routing lives in `gfdossantos-root`, which this repo must not touch: the owner adds the service binding and path there.
2. **wrangler.jsonc**: add `<site>` and `<site>-preview` envs, copying an existing pair: `name`, `workers_dev` (false / true), `preview_urls: false`, `vars: {}`, `kv_namespaces` with `"id": "TODO-<env>"`. Run `npm test` (the wrangler-config tests check the shape).
3. **KV namespaces** (a Cloudflare write: ask first): `npm run site -- kv-create <env> --apply` for both envs. Commit the updated wrangler.jsonc (ids are not secret).
4. **Content** in `_sites/<site>/` (git-ignored): `data.json`, `geo.json`, `bounds.json`, `site.json`, `vars.json`.
   Start from `fixtures/demo-family/*` for shape; `site.json` holds every visible text in pt and en, the map bounds, eras and labels.
   `PALETTE` needs one colour per region in `site.text.*.regions`.
   Real people's names must not be typed into any tracked file.
5. `npm run validate -- _sites/<site>` until 0 errors. Then look locally: `node scripts/local-seed.ts _sites/<site> && npx vite dev`.
6. **Preview** (ask before the KV writes): `npm run deploy -- <site>-preview --apply`, `npm run site:upload -- <site>-preview --apply`, `npm run site:vars -- <site>-preview --apply`, then `npm run site:status -- <site>-preview`.
7. **Production**: only with the owner's explicit go-ahead. Production Workers are never created by `deploy.ts`; the first production deploy needs the owner to agree on creating the Worker (run `npx wrangler deploy` with `CLOUDFLARE_ENV=<site>` after `vite build`, then upload and vars).
8. Add the env to the deploy workflow's `options` in `.github/workflows/deploy.yml`.
