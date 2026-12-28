/**
 * Writes fixtures/demo-family/: a FICTIONAL family (the Venturas) that exercises every part of the page:
 * eight generations, a living root and spouse, pedigree collapse (a cousin marriage), emigration from
 * Portugal and the Azores, map layers, eras with flows, notable and enslavement notes, all document kinds.
 *
 *   node scripts/fixture/make-demo-family.ts
 *
 * Ids look like DEMO-A01: real FamilySearch ids never contain vowels, so they cannot clash.
 * Towns are invented; links go to example.org.
 */
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { Box } from "../../src/lib/scans.ts";
import type { CrossRow, DocRow, EventRow, PersonRow, PlaceRow, PointRow, RawData } from "../../src/lib/data.ts";

const OUT = "fixtures/demo-family";

// Regions: 0 São Paulo, 1 Minas Gerais, 2 Rio de Janeiro and other states, 3 mainland Portugal, 4 Azores and Madeira.
const PLACES: PlaceRow[] = [
  ["Brazil", -10, -55, 2, 1],
  ["Portugal", 39.6, -8.0, 3, 1],
  ["Campo Alvo, São Paulo, Brazil", -22.31, -49.06, 0, 0],
  ["Ribeirão das Garças, São Paulo, Brazil", -21.98, -48.5, 0, 0],
  ["São Paulo, São Paulo, Brazil", -23.55, -46.63, 0, 0],
  ["Vila Serena, Minas Gerais, Brazil", -21.7, -44.9, 1, 0],
  ["Pedra Clara, Minas Gerais, Brazil", -22.1, -45.4, 1, 0],
  ["Rio de Janeiro, Rio de Janeiro, Brazil", -22.91, -43.17, 2, 0],
  ["Lagoa Funda, Alagoas, Brazil", -9.75, -36.65, 2, 0],
  ["Vale do Sereno, Leiria, Portugal", 39.74, -8.81, 3, 0],
  ["Lisbon, Lisboa, Portugal", 38.72, -9.14, 3, 0],
  ["Porto, Porto, Portugal", 41.15, -8.61, 3, 0],
  ["Santo Amaro do Vento, Horta, Faial, Azores, Portugal", 38.54, -28.63, 4, 0],
  ["Funchal, Madeira, Portugal", 32.65, -16.91, 4, 0],
  ["Minas Gerais, Brazil", -18.5, -44.5, 1, 1],
];
const PL = Object.fromEntries(PLACES.map((p, i) => [p[0].split(",")[0], i])) as Record<string, number>;

interface P {
  key: string;
  name: string;
  sex: "M" | "F";
  living?: boolean;
  born?: [number, string, string?, ("B" | "C")?];
  died?: [number, string, string?];
  father?: string;
  mother?: string;
  estimated?: number;
  events?: EventRow[];
  memories?: number;
  shared?: number;
  spouse?: boolean;
}

// Eight generations. Keys: path from the root (F = father, M = mother).
const PEOPLE: P[] = [
  { key: "", name: "Clara Ventura", sex: "F", living: true, father: "F", mother: "M" },
  { key: "spouse", name: "Tomás Aurélio Brandt", sex: "M", living: true, spouse: true },
  { key: "F", name: "Rafael Ventura", sex: "M", living: true, father: "FF", mother: "FM" },
  { key: "M", name: "Helena Quaresma", sex: "F", living: true, father: "MF", mother: "MM" },
  { key: "FF", name: "Otávio Ventura", sex: "M", born: [1931, "Campo Alvo", "4 March 1931"], died: [2004, "São Paulo", "18 Oct 2004"], father: "FFF", mother: "FFM", memories: 2 },
  { key: "FM", name: "Benedita Lourenço", sex: "F", born: [1934, "Ribeirão das Garças", "abt 1934"], died: [2011, "Campo Alvo", "2 Jan 2011"], father: "FMF", mother: "FMM" },
  { key: "MF", name: "Joaquim Quaresma", sex: "M", born: [1929, "Rio de Janeiro", "9 June 1929"], died: [1998, "Rio de Janeiro", "1998"], father: "MFF", mother: "MFM" },
  { key: "MM", name: "Rosa Amélia Teles", sex: "F", born: [1933, "Vila Serena", "21 Sep 1933"], died: [2015, "Rio de Janeiro", "July 2015"], father: "MMF", mother: "MMM" },
  { key: "FFF", name: "Aurélio Ventura", sex: "M", born: [1898, "Vale do Sereno", "12 May 1898", "C"], died: [1960, "Campo Alvo", "1960"], father: "FFFF", mother: "FFFM", events: [["E", 1912, PL["Lisbon"], "1912", "", ""], ["I", 1912, PL["Rio de Janeiro"], "Nov 1912", "", ""], ["O", 1930, PL["Campo Alvo"], "", "", "lavrador"]] },
  { key: "FFM", name: "Inês Moreira", sex: "F", born: [1902, "Campo Alvo", "3 Feb 1902"], died: [1987, "Campo Alvo"], father: "FFMF", mother: "FFMM" },
  { key: "FMF", name: "Sebastião Lourenço", sex: "M", born: [1900, "Vila Serena", "abt 1900"], died: [1971, "Ribeirão das Garças"], father: "FMFF", mother: "FMFM" },
  { key: "FMM", name: "Augusta Pires", sex: "F", born: [1905, "Ribeirão das Garças"], died: [1990, "Ribeirão das Garças", "between 1989 and 1990"] },
  { key: "MFF", name: "Damião Quaresma", sex: "M", born: [1895, "Santo Amaro do Vento", "8 Aug 1895", "C"], died: [1950, "Rio de Janeiro"], father: "MFFF", mother: "MFFM", events: [["E", 1910, PL["Santo Amaro do Vento"], "1910", "", ""]] },
  { key: "MFM", name: "Laurinda Faria", sex: "F", born: [1899, "Lagoa Funda"], died: [1961, "Rio de Janeiro"] },
  { key: "MMF", name: "Firmino Teles", sex: "M", born: [1901, "Vila Serena", "14 Apr 1901"], died: [1966, "Vila Serena"], father: "MMFF", mother: "MMFM" },
  { key: "MMM", name: "Conceição Arantes", sex: "F", born: [1906, "Pedra Clara"], died: [1977, "Vila Serena"], father: "FMFF", mother: "FMFM" },
  { key: "FFFF", name: "Manuel Ventura", sex: "M", born: [1866, "Vale do Sereno", "abt 1866"], died: [1921, "Vale do Sereno"], father: "FFFFF" },
  { key: "FFFM", name: "Joana Rebelo", sex: "F", born: [1870, "Vale do Sereno"], died: [1940, "Vale do Sereno"] },
  { key: "FFMF", name: "Bento Moreira", sex: "M", born: [1871, "Pedra Clara", "1871", "C"], died: [1933, "Campo Alvo"], events: [["R", 1890, PL["Campo Alvo"], "1890", "", ""]] },
  { key: "FFMM", name: "Luzia Campos", sex: "F", born: [1875, "Pedra Clara"], died: [1950, "Campo Alvo"] },
  { key: "FMFF", name: "Inácio Arantes", sex: "M", born: [1868, "Vila Serena", "2 Feb 1868", "C"], died: [1931, "Vila Serena"], father: "FMFFF", mother: "FMFFM" },
  { key: "FMFM", name: "Felícia Bastos", sex: "F", born: [1872, "Pedra Clara"], died: [1935, "Vila Serena"] },
  { key: "MFFF", name: "Gaspar Quaresma", sex: "M", born: [1860, "Santo Amaro do Vento"], died: [1915, "Santo Amaro do Vento"], shared: 3 },
  { key: "MFFM", name: "Isabel Dutra", sex: "F", born: [1864, "Funchal"], died: [1930, "Santo Amaro do Vento"], shared: 0 },
  { key: "MMFF", name: "Rufino Teles", sex: "M", born: [1870, "Vila Serena"], died: [1925, "Vila Serena"], estimated: 1870 },
  { key: "MMFM", name: "Ana Esméria Teles", sex: "F" },
  { key: "FFFFF", name: "Domingos Ventura", sex: "M", born: [1830, "Porto"], died: [1895, "Vale do Sereno"], father: "FFFFFF" },
  { key: "FMFFF", name: "Severino Arantes", sex: "M", born: [1838, "Vila Serena", "abt 1838"], died: [1901, "Vila Serena"], father: "FMFFFF", mother: "FMFFFM", memories: 1 },
  { key: "FMFFM", name: "Mariana Teodora", sex: "F", born: [1842, "Pedra Clara"], died: [1910, "Vila Serena"] },
  { key: "FFFFFF", name: "Caetano Ventura", sex: "M", born: [1795, "Porto", "abt 1795"], died: [1860, "Porto"], father: "FFFFFFF" },
  { key: "FMFFFF", name: "Joaquim Arantes", sex: "M", born: [1805, "Vila Serena"], died: [1870, "Vila Serena"] },
  { key: "FMFFFM", name: "Rita Clemência", sex: "F", born: [1810, "Pedra Clara"], died: [1880, "Vila Serena"] },
  { key: "FFFFFFF", name: "Baltasar Ventura", sex: "M", born: [1760, "Lisbon", "abt 1760"], died: [1825, "Porto"], shared: 2 },
];

const index = new Map(PEOPLE.map((p, i) => [p.key, i]));
const ids = PEOPLE.map((_, i) => `DEMO-A${String(i).padStart(2, "0")}`);
const at = (key?: string) => (key === undefined ? -1 : (index.get(key) ?? -1));

// The cousin marriage: Conceição (MMM) is a daughter of Inácio and Felícia (FMFF, FMFM), as is Sebastião (FMF).
// Each person keeps the first path found, so Inácio's descendants on the mother's side share his "FMFF" row.

const people: PersonRow[] = PEOPLE.map((p, i) => {
  const events: EventRow[] = [];
  if (p.born) events.push([p.born[3] ?? "B", p.born[0], PL[p.born[1]], p.born[2] ?? String(p.born[0]), "", ""]);
  if (p.key === "FF") events.push(["M", 1955, PL["Campo Alvo"], "6 Aug 1955", "", at("FM")]);
  if (p.key === "MF") events.push(["M", 1952, PL["Rio de Janeiro"], "1952", "", at("MM")]);
  if (p.key === "FFF") events.push(["M", 1925, PL["Campo Alvo"], "12 Dec 1925", "", at("FFM")]);
  events.push(...(p.events ?? []));
  if (p.died) {
    events.push(["D", p.died[0], PL[p.died[1]], p.died[2] ?? String(p.died[0]), "", ""]);
    events.push(["U", p.died[0], PL[p.died[1]], "", "", ""]);
  }
  if (p.key === "MMM") events.push(["R", 1950, -1, "1950", "Minas Gerais, Brazil", ""]);
  const birthPlace = p.born ? PLACES[PL[p.born[1]]] : undefined;
  return [
    ids[i],
    p.name,
    p.sex,
    p.living ? 1 : 0,
    p.spouse ? 0 : p.key.length + 1,
    at(p.father),
    at(p.mother),
    p.born?.[0] ?? p.estimated ?? 0,
    p.estimated && !p.born ? 1 : 0,
    birthPlace ? birthPlace[3] : -1,
    p.spouse ? "" : p.key,
    p.memories ?? 0,
    p.spouse ? 1 : 0,
    p.living ? [] : events,
    p.shared ?? null,
  ];
});

const pts: PointRow[] = [];
const cross: CrossRow[] = [];
people.forEach((p, i) => {
  for (const [c, y, place] of p[13]) {
    if (place < 0 || PLACES[place][4]) continue;
    const layer = c === "B" || c === "C" ? "B" : c === "D" ? "D" : c === "M" || c === "R" ? "L" : c === "E" ? "E" : "";
    if (layer) pts.push([layer, place, y, i]);
  }
  const born = p[13].find((e) => e[0] === "B" || e[0] === "C");
  const died = p[13].find((e) => e[0] === "D");
  if (born && died && PLACES[born[2]][3] >= 3 && PLACES[died[2]][3] <= 2)
    cross.push([i, born[2], died[2], p[13].find((e) => e[0] === "E")?.[1] ?? born[1] + 20, p[13].some((e) => e[0] === "E") ? 1 : 0]);
});

const ARCH = ["FamilySearch tree", "Arquivo Municipal de Campo Alvo (fictício)", "Cúria de Vila Serena (fictícia)", "Arquivo Distrital do Sereno (fictício)"];
const COLL = ["Registro civil, 1890–1960", "Batismos, 1800–1900", "Passaportes, 1900–1920"];
const KINDS = ["b", "m", "d", "n", "v", "c", "p", "g", "s", "r", "o"];
const docs: DocRow[] = [];
people.forEach((p, i) => {
  if (p[3] || p[12]) return;
  const k = KINDS[i % KINDS.length];
  docs.push([`Registro de ${k === "b" ? "batismo" : k === "d" ? "óbito" : "família"} de ${p[1]}, ${p[7] || "s.d."}`, `https://example.org/demo/${ids[i]}`, i % ARCH.length, i % 4 === 3 ? -1 : i % COLL.length, k, [i]]);
});
docs.push(["Inventário de Inácio Arantes, 1931", "https://example.org/demo/inventario", 1, -1, "p", [at("FMFF"), at("FMFM"), at("FMF"), at("MMM")]]);
docs.push(["Lista de passageiros do vapor Esperança, 1912", "", 3, 2, "g", [at("FFF")]]);

// Two drawn, abstract portraits (no real faces) so the tests cover nodes and panels with a photo.
const PORTRAIT_A = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAEsAAABcCAIAAACp/9+eAAABYElEQVR42u3aPRIBQRCG4fWV27mDSAkdQeAIQiUSyt3BCZzHBVhjpnt0j3dCSu/36N4fuxaP+3UaemkafSFEiBAhQoQIESJEGGEt+2zmcjy/fH2923hveuH96+mdrZvTUVhi6+BUEF7dR34mrM7qgVQcnhNSoXgeSEXjmZdSwEy2BblqQ+h6KjMpSw8R+o2oVXF6iBAhQoQIuwhd7yO1F6eHCF0H1aQsPUToN6hWBRUwk20pBfzibcdB0Q6A5tOuUEd5j7OO4lxtOZ1UeULKU+6Std3fZt49HVYphfOqnlpjYR3MlWomtLKZOxWWZ1W2tYdONsNmKj6vcUOKz2vcXM2UdrY1Tqxy8SoCKBevIgb3aeI18Nswysj7KpKS8sqDsR8GbmBhPKXmlYT87ylN0cCPUTnSDCxMNKLzgZnSUYXpRnQmNlOKMKUw6U74LjxTihAhQoRTln8q0EOECBEOvZ43zpnLauliwQAAAABJRU5ErkJggg==";
const PORTRAIT_B = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAEsAAABcCAIAAACp/9+eAAABYElEQVR42u3azREBQRCG4fWViIQjAKUE4SAIpQQgFidHJ8FIgDVmukf3eOdI6f0e3ftj1+J6f0xDL02jL4QIESJEiBAhQoQII6xln83cTvuXr6+2B+9NL7x/Pb2zdXM6CktsHZwKwqv7yM+E1Vk9kIrDc0IqFM8DqWg881IKmMm2IFdtCF1PZSZl6SFCvxG1Kk4PESJEiBBhF6HrfaT24vQQoeugmpSlhwj9BtWqoAJmsi2lgF+87Tgo2gHQfNoV6ijvcdZRnKstp5MqT0h5yl2yLpvdzLvr8zGlcF7VU2ssrIO5Us2EVjZzp8LyrMq29tDJZthMxec1bkjxeY2bq5nSzrbGiVUuXkUA5eJVxOA+TbwGfhtGGXlfRVJSXnkw9sPADSyMp9S8kpD/PaUpGvgxKkeagYWJRnQ+MFM6qjDdiM7EZkoRphQm3QnfhWdKESJEiHDK8k8FeogQIcKh1xMC2ZhPtElSBAAAAABJRU5ErkJggg==";
const photos: Record<string, string> = { [ids[at("FF")]]: PORTRAIT_A, [ids[at("MM")]]: PORTRAIT_B };

const data: RawData = { root: 0, arch: ARCH, coll: COLL, places: PLACES, people, docs, pts, cross, photos };

// --- map geometry (coarse, fictional precision) ---
const poly = (c: string, ring: [number, number][]) => ({ type: "Feature", properties: { c }, geometry: { type: "Polygon", coordinates: [ring] } });
const geo = {
  pt: { type: "FeatureCollection", features: [{ type: "Feature", properties: {}, geometry: { type: "Polygon", coordinates: [[[-8.9, 42.1], [-6.2, 41.9], [-7.0, 39.6], [-7.4, 37.2], [-8.9, 37.0], [-9.5, 38.8], [-8.9, 42.1]]] } }] },
  br: {
    type: "FeatureCollection",
    features: [
      poly("SP", [[-53.1, -22.5], [-50.0, -19.8], [-47.2, -20.0], [-44.2, -22.7], [-47.9, -25.2], [-53.1, -22.5]]),
      poly("MG", [[-51.0, -19.5], [-46.0, -14.3], [-40.2, -17.0], [-41.8, -21.0], [-44.8, -22.9], [-47.2, -20.0], [-51.0, -19.5]]),
      poly("RJ", [[-44.8, -22.9], [-41.8, -21.0], [-41.0, -22.0], [-43.1, -23.0], [-44.8, -22.9]]),
      poly("AL", [[-38.2, -9.0], [-35.2, -8.9], [-36.4, -10.5], [-38.2, -9.0]]),
    ],
  },
};
// Historical boundaries: delta-encoded "lon*100,lat*100,..." lines; labels "name|lon*100|lat*100".
const line = (pts: [number, number][]) => {
  let px = 0, py = 0;
  return pts.map(([lon, lat]) => {
    const x = Math.round(lon * 100), y = Math.round(lat * 100);
    const out = `${x - px},${y - py}`;
    px = x; py = y;
    return out;
  }).join(",");
};
const sLine = line([[-49.6, -21.6], [-48.0, -21.2], [-47.5, -22.6], [-49.2, -22.9], [-49.6, -21.6]]);
const mLine = line([[-45.6, -21.3], [-44.4, -21.2], [-44.3, -22.2], [-45.5, -22.4], [-45.6, -21.3]]);
const bounds = {
  s: { "1872": sLine, "1900": "@1872", "1920": sLine, "1940": "@1920", "1960": "@1920" },
  m: { "1872": mLine, "1900": "@1872", "1920": mLine, "1940": "@1920", "1960": "@1920" },
  l: { "1872": "Vila Serena|-4490|-2170;Campo Alvo|-4906|-2231", "1900": "Vila Serena|-4490|-2170", "1920": "", "1940": "", "1960": "" },
};

// --- site texts and content (fictional) ---
const textPt = {
  docTitle: "Genealogia da família Ventura",
  lede: "Onde nasceram, moraram, atravessaram o Atlântico e foram sepultados {0} antepassados de {rootFull}, pelos dois lados da família, em {1} gerações de {2} até hoje. Com base em {3} documentos da árvore.",
  inferred: "Inferida: nasceu em Portugal e viveu depois no Brasil",
  treeIntro: "A ascendência de {root} está traçada em {0} gerações, pelo lado paterno e pelo materno. A roda mostra todas elas ao longo do tempo; a árvore abaixo permite recuar uma família de cada vez.",
  fanDesc: "Roda do tempo com todas as gerações de antepassados de {root}, cada um colorido pelo lugar de nascimento.",
  fanNote: "A distância do centro é o ano de nascimento, e cada anel marca um século. O lado do pai fica à esquerda e o da mãe à direita.",
  regions: ["São Paulo", "Minas Gerais", "Rio de Janeiro e outros estados", "Portugal continental", "Açores e Madeira"],
  regionsD: ["Campo Alvo e Ribeirão das Garças", "Vila Serena e Pedra Clara", "Rio de Janeiro e Alagoas", "Vale do Sereno, Lisboa e Porto", "Faial e Madeira"],
  toRoot: "Voltar para {root}",
  crumbsAria: "Caminho de {root} até a pessoa em foco",
  docIntro: "{0} registros fictícios, anexados {1} vezes a pessoas da árvore.",
  searchPh: "ex.: Vila Serena, inventário",
  srcNote: "Família fictícia de demonstração, até {0} gerações: {1} antepassados e {2} lugares no mapa.",
  foot2: "Os lugares desta família de demonstração são inventados, dentro de estados e países reais.",
  foot3: "Nenhuma pessoa desta árvore existiu.",
  histMun: "Municípios da época (fictícios)",
  rel: { root: "Ponto de partida da árvore", wife: "Marido", pat: " (lado paterno)", mat: " (lado materno)" },
  labels: { sea: "Oceano Atlântico", az: "Açores", es: "Espanha", ma: "Marrocos" },
};
const textEn = {
  docTitle: "Ventura family genealogy",
  lede: "Where {0} ancestors of {rootFull}, on both sides of the family, were born, made their homes, crossed the Atlantic and were buried, across {1} generations from {2} to today. Drawn from {3} documents in the family tree.",
  inferred: "Inferred from birth in Portugal, later life in Brazil",
  treeIntro: "{root}'s ancestry is traced through {0} generations on both sides. The wheel shows them all through time; the tree below steps back one family at a time.",
  fanDesc: "Time wheel with every generation of {root}'s ancestors, each coloured by birthplace.",
  fanNote: "Distance from the centre is the birth year, and each ring marks a century. The father's side is on the left, the mother's on the right.",
  regions: ["São Paulo", "Minas Gerais", "Rio de Janeiro & other states", "Mainland Portugal", "Azores & Madeira"],
  regionsD: ["Campo Alvo and Ribeirão das Garças", "Vila Serena and Pedra Clara", "Rio de Janeiro and Alagoas", "Vale do Sereno, Lisbon and Porto", "Faial and Madeira"],
  toRoot: "Back to {root}",
  crumbsAria: "Path from {root} to the person in focus",
  docIntro: "{0} fictional records, attached {1} times to people in the tree.",
  searchPh: "e.g. Vila Serena, inventory",
  srcNote: "Fictional demo family, up to {0} generations: {1} ancestors and {2} places on the map.",
  foot2: "The places of this demo family are invented, inside real states and countries.",
  foot3: "No one in this tree ever lived.",
  histMun: "Municipalities of the time (fictional)",
  rel: { root: "Starting point of the tree", wife: "Husband", pat: " (father's side)", mat: " (mother's side)" },
  labels: { sea: "Atlantic Ocean", az: "Azores", es: "Spain", ma: "Morocco" },
};
const quote = (t: string, k: string) => ({ t, a: "Autora Exemplo", w: "Um estudo fictício", pub: "Revista de Testes, v. 1", p: "p. 1", u: "https://example.org/estudo", k, i: k === "Outra" ? "Instituto Exemplo" : k });
const site = {
  text: { pt: textPt, en: textEn },
  map: {
    bounds: [[-25.5, -52.5], [43.5, -6]],
    hideCountries: ["Portugal"],
    highlightStates: ["SP", "MG", "RJ"],
    labels: [["@sea", 12, -30, "sea"], ["Minas Gerais", -18.6, -45.6, "state big"], ["São Paulo", -22.3, -50.4, "state big"], ["Rio de Janeiro", -22.35, -42.1, "state"], ["Alagoas", -9.6, -35.7, "state"], ["Portugal", 39.6, -7.1, ""], ["@az", 39.8, -27.6, ""], ["Madeira", 33.4, -16.4, ""], ["@es", 40.4, -3.9, "state"], ["@ma", 31.8, -6.6, "state"]],
  },
  eras: [
    { id: "ilhas", a: 1750, b: 1900, o: 4, t: "Açores e Madeira", re: "Azores|Madeira", q: [quote("um trecho fictício sobre as ilhas", "Outra")], miss: [{ a: "Autor Exemplo", w: "Obra fictícia", why: "sem texto aberto" }], src: [{ t: "Jornal fictício", u: "https://example.org/jornal", d: "Um jornal inventado." }] },
    { id: "reino", a: 1750, b: 1910, o: 3, t: "Portugal continental", re: "Leiria|Lisboa|Lisbon|Porto", q: [quote("um trecho fictício sobre o reino", "USP")], miss: [], src: [] },
    { id: "minas", a: 1800, b: 1940, o: 1, t: "Sul de Minas", re: "Minas Gerais", q: [quote("um trecho fictício sobre Minas", "Unicamp")], miss: [], src: [] },
    { id: "oeste", a: 1860, b: 1960, o: 0, t: "Oeste paulista", re: "São Paulo", draft: true, q: [], miss: [], src: [] },
  ],
  defaultEra: "minas",
  placeNamesPt: [["\\bBrazil\\b", "g", "Brasil"], ["\\bAzores\\b", "g", "Açores"], ["\\bLisbon\\b", "g", "Lisboa"]],
  notable: { [ids[at("FFFFFFF")]]: ["Personagem fictício: fundador inventado de Vale do Sereno.", "Fictional character: invented founder of Vale do Sereno."] },
  slv: {
    [ids[at("FMFFF")]]: ["2 pessoas escravizadas (exemplo fictício)", "Lista fictícia de teste", "nomes não transcritos"],
    [ids[at("FMFFFF")]]: ["3 indígenas administrados (exemplo fictício)", "Inventário fictício de teste", "nomes não transcritos", "indigenous"],
  },
};

// Document scans: drawn pages with entries, each entry marked with the person it is about.
const PAGE = { w: 1200, h: 1600 };
const name = (i: number) => people[i][1];
/** A drawn page. Entries are [heading, lines, person key]; returns the image and each entry's box. */
function drawPage(title: string, entries: [string, string[], string?][]): { svg: string; boxes: Record<string, Box> } {
  const boxes: Record<string, Box> = {};
  let y = 230;
  let body = `<text x="600" y="130" font-size="46" text-anchor="middle">${title}</text><path d="M120 165H1080" stroke="#8a6f4a" stroke-width="2"/>`;
  for (const [head, lines, key] of entries) {
    const h = 90 + lines.length * 52;
    if (key !== undefined) boxes[ids[at(key)]] = [100 / PAGE.w, y / PAGE.h, 1000 / PAGE.w, h / PAGE.h].map((v) => +v.toFixed(4)) as Box;
    body += `<text x="120" y="${y + 48}" font-size="34" font-weight="bold">${head}</text>`;
    lines.forEach((l, i) => (body += `<text x="150" y="${y + 104 + i * 52}" font-size="32">${l}</text>`));
    y += h + 50;
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${PAGE.w} ${PAGE.h}" width="${PAGE.w}" height="${PAGE.h}"><rect width="100%" height="100%" fill="#efe3c8"/><g fill="#43301a" font-family="Georgia,serif" font-style="italic">${body}</g></svg>\n`;
  return { svg, boxes };
}
const marks = (p: number, boxes: Record<string, Box>, draft?: string) =>
  Object.fromEntries(Object.entries(boxes).map(([id, b]) => [id, [{ p, b, ...(id === draft ? { draft: true } : {}) }]]));
const register = drawPage("Livro de batismos de Vila Serena (fictício)", [
  [name(at("FFF")), ["Aos doze dias do mês, nesta matriz, batizei", "e pus os santos óleos ao inocente."], "FFF"],
  ["Outra criança da freguesia", ["Assento de uma família que não está", "na árvore, na mesma página."]],
  [name(at("FFM")), ["Na mesma matriz batizei a inocente,", "nascida havia oito dias."], "FFM"],
]);
const will1 = drawPage("Inventário fictício, folha 1", [["Inventariado", [name(at("FMFF")), "morador nesta vila."], "FMFF"], ["Viúva", [name(at("FMFM"))], "FMFM"]]);
const will2 = drawPage("Inventário fictício, folha 2", [["Herdeiros", ["Primeira filha:", name(at("MMM"))], "MMM"]]);
const scans = {
  version: 1,
  scans: [
    { id: "batismos-1", t: "Livro de batismos de Vila Serena, folha 12", d: "1870", k: "b", src: "Arquivo Exemplo", coll: "Paróquia de Vila Serena, batismos", at: "livro 3, folha 12", u: "https://example.org/demo/livro", pages: [{ f: "batismos-1.svg", ...PAGE, o: "https://example.org/demo/original" }], people: marks(0, register.boxes, ids[at("FFM")]) },
    { id: "inventario-1", t: "Inventário de família (fictício)", d: "1931", k: "p", todo: "O arquivo e o número do inventário.", pages: [{ f: "inventario-1.svg", ...PAGE }, { f: "inventario-2.svg", ...PAGE }], people: { ...marks(0, will1.boxes), ...marks(1, will2.boxes), [ids[at("FFF")]]: [] } },
  ],
};

mkdirSync(OUT, { recursive: true });
rmSync(join(OUT, "scans"), { recursive: true, force: true });
mkdirSync(join(OUT, "scans"));
const write = (f: string, v: unknown) => writeFileSync(join(OUT, f), JSON.stringify(v) + "\n");
write("data.json", data);
write("geo.json", geo);
write("bounds.json", bounds);
write("scans.json", scans);
for (const [f, { svg }] of Object.entries({ "batismos-1": register, "inventario-1": will1, "inventario-2": will2 })) writeFileSync(join(OUT, "scans", `${f}.svg`), svg);
writeFileSync(join(OUT, "site.json"), JSON.stringify(site, null, 1) + "\n");
console.log(`${OUT}: ${people.length} people, ${docs.length} documents, ${pts.length} map points, ${cross.length} crossings`);
