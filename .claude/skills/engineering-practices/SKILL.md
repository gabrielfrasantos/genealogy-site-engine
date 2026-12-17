---
name: engineering-practices
description: Working practices for this repo: blind-repo data rules, tests, typing, commits, Cloudflare safety. Read before starting any change, and when reviewing one.
---

# Engineering practices

**Blind repo.**
- Real family data exists only in `_sites/`, `_source/`, `baseline-live/` (git-ignored). Examples, tests, fixtures, commit messages and PR text use the fictional Ventura family.
- Never `git commit --no-verify`. Run `npm run check` (it includes `check-real-data --all`) before committing.
- Screenshots of a real site never leave `baseline-live/`.
- New fixture needs: change `scripts/fixture/make-demo-family.ts` and regenerate (CI checks the fixture is reproducible).

**Change discipline.**
- Small commits with a message that says why. Tests come with the change that needs them.
- Logic worth testing lives in `src/lib/` (typed, unit-tested); the page's copy is checked against it by `tests/e2e/logic.spec.ts`.
- New data fields: schema (`src/schema/schemas.ts`), validation (`validate.ts`) with a unit test, fixture, then code. Old data must keep loading (`src/lib/migrate.ts`).
- TypeScript strict; no `any` in new code outside tests and the JSON edges. Node runs scripts directly: `.ts` extensions in relative imports.

**Cloudflare safety.**
- Read-only commands (`site:status`, dry runs) are always fine.
- Ask the owner before: any `--apply` on KV or vars, any production deploy, creating namespaces, rollbacks.
- Never change `gfdossantos-root`, other Workers on the account, or the production Worker names.
- Prefer previews (`<site>-preview`) to try anything; production follows only after the owner looked at the preview.

**Reviewing.** Check, in order: real data leaked? tests cover it? both languages? mobile? Worker still returns 503 (not a broken page) when unconfigured?
