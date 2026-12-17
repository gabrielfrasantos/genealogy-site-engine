# genealogy-site-engine

An engine for interactive family-history sites, with a tree, a map, eras and documents, deployed on Cloudflare Workers.
No family data is included; it's loaded at runtime.

Each site is one Worker. Its family data sits in Workers KV, its small settings (title, root person, colours) in Worker vars;
the Worker inlines both into a single page. The repository ships a fictional family (`fixtures/demo-family`) for development and tests.

```bash
npm ci
npm run dev        # the fictional family on the local dev server
npm run check      # typecheck, unit tests, fixture validation, real-data scan
npm run test:e2e   # Playwright: smoke, logic and visual tests
```

See [CLAUDE.md](CLAUDE.md) for the layout, the data model and the deployment rules.
