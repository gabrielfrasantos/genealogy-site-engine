---
name: frontend-practices
description: Conventions and good practices for this engine's page code (src/page): plain browser JS, CSS, i18n, accessibility, performance and safety. Read before writing or reviewing front-end code.
---

# Front-end practices for this engine

**Shape of the page.** One HTML document, no bundler for the page: `template.html` includes CSS and JS verbatim. Scripts run in include order and share globals. `app.js`, `explorer.js` and `generations.js` came from the live sites in compact form; edit them surgically, and put substantial new behaviour in a new file under `scripts/` with its own `{{include:…}}`.

**Data in, never baked in.**
- Read family data from the JSON blocks (`#data`, `#geo`, `#bounds`, `#site`); never hard-code a person, place, ID or year of a real family.
- Every visible sentence lives in `site.json` (`text.pt` / `text.en`), formatted with `SF(template, [args])`. Generic UI words may live in code, always in both languages.
- Region colours come from `--r0…--rN` (CSS vars generated from `PALETTE`); support any number of regions.
- Site-specific behaviour is a field in `site.json` with a schema in `src/schema/schemas.ts` and a check in `validate.ts`, not an `if (site === …)`.

**Safety.**
- Escape text from data before putting it in HTML (the existing escape helpers, e.g. `esc` in generations.js, or `textContent`). Never `innerHTML` raw data.
- The Worker escapes slots; included files must not contain `</script>` or `</style>` (the build refuses them).
- External links: `rel="noopener"`; build document URLs through the existing code helpers.

**Accessibility.**
- Real `<button type="button">` for actions, with `aria-pressed` / `aria-expanded` kept in sync; visible focus styles; Escape closes drawers and dialogs.
- Labels for inputs; `lang` attribute follows the language switch; colour is never the only signal (patterns, text or icons too).
- Check the 390 px mobile layout: no control covered by another (the old Frahia layout hid the EN button).

**Performance.**
- The page is ~200 KB of code plus the family data; keep new code small and avoid new libraries. Third-party code is Leaflet 1.9.4, from the pinned CDN URL in the template, and leaflet.heat 0.2.0 and topojson-client 3.1.0, copied unchanged from npm into `scripts/vendor/` and inlined (jsDelivr sometimes refused them, and `app.js` stops when one is missing). A new library needs the owner's OK; inline it if small, else pin it with an `integrity` hash.
- Debounce input handlers (search uses 140 ms); avoid timers that re-render repeatedly (`enslaved.js` scans every 1.5 s and tests must wait for it).
- Render long lists in pages (documents show 40 at a time).

**Testing.** Every change keeps `npm run test:e2e` green; see `frontend-change` for updating snapshots on purpose.
