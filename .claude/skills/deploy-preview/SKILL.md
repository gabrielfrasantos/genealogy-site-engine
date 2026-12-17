---
name: deploy-preview
description: Build and deploy the engine's code to a preview Worker (genealogia-preview, frahiabergamasco-preview), check it, and prepare the production switch. Use after code changes that should be seen on a real site before production.
---

# Deploy a preview

Deploys ship code only; family data stays in the env's KV.

1. `npm run check` and `npm run test:e2e` must pass.
2. Dry run: `npm run deploy -- <site>-preview`. It builds for the env and runs `wrangler deploy --dry-run`.
3. `npm run site:status -- <site>-preview`: KV keys present, vars set. If the KV is empty, the preview needs data first (`update-family-data`, which asks the owner before writing).
4. Deploy: `npm run deploy -- <site>-preview --apply`. Preview deploys need no extra approval; KV/vars writes do.
5. Check the preview URL (workers.dev): the page loads, no console errors, both languages. With real data locally, run the parity suite against it:
   ```bash
   PARITY_SITE=<site> PARITY_URL=<preview url>/ npx playwright test --project=parity
   ```
   Differences against `baseline-live/` are expected only where the change meant them.
6. **Production** only after the owner confirms: `npm run deploy -- <site> --apply --production`, or the GitHub "Deploy" workflow (choose the env, type it again in `confirm`, approve the `production` environment).
   Then `npm run site:status -- <site>` and load gfdossantos.com/<path>/.
7. Rollback: `npx wrangler rollback --name <worker>` (ask first: it is a production change).
