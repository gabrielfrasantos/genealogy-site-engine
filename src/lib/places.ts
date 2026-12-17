/** Portuguese names for English place names: [pattern, flags, replacement], applied in order (site.placeNamesPt). */
export type PlaceNameRule = [pattern: string, flags: string, replacement: string];

export function placeNamer(rules: PlaceNameRule[] = []) {
  const compiled = rules.map(([p, f, r]) => [new RegExp(p, f), r] as const);
  return (name: string, lang: string) => (lang === "pt" && name ? compiled.reduce((s, [p, r]) => s.replace(p, r), name) : name);
}

/** The region shown for a place in era flows: the state or province, or the island for the Azores. */
export function regionOfPlace(place: string, toPt: (s: string) => string = (s) => s): string {
  const parts = place.split(",").map((s) => s.trim()).filter(Boolean);
  if (parts.length < 2) return "";
  const last = parts[parts.length - 1];
  return last === "Portugal" && parts.length >= 3 && parts[parts.length - 2] === "Azores"
    ? parts[parts.length - 3]
    : toPt(parts[parts.length - 2]);
}
