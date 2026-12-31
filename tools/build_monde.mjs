// build_monde.mjs - fabrique assets/monde.bin (pays triangulés sur la sphère, frontières)
// et assets/drapeaux.bin (drapeaux en petites images RVB).
// Usage : node build_monde.mjs ../assets
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { feature, mesh, neighbors } from 'topojson-client';
import { geoArea, geoCentroid, geoContains, geoDistance } from 'd3-geo';
import earcut from 'earcut';
import { Resvg } from '@resvg/resvg-js';

const require = createRequire(import.meta.url);
const iso = require('i18n-iso-countries');
iso.registerLocale(require('i18n-iso-countries/langs/fr.json'));
iso.registerLocale(require('i18n-iso-countries/langs/en.json'));
const topo = require('world-atlas/countries-50m.json');

const out = process.argv[2] || '../assets';
mkdirSync(out, { recursive: true });

const DEG = Math.PI / 180;
const MAX_EDGE = 5; // degrés (plan lon/lat) : au-delà, l'arête est coupée en deux
const FLAG_W = 96;
const FLAG_H = 64;

// Noms plus courants que les libellés ISO.
const FR = {
  CD: 'RD Congo', CG: 'Congo', CZ: 'Tchéquie', SZ: 'Eswatini', VA: 'Vatican', TZ: 'Tanzanie',
  MM: 'Birmanie', BN: 'Brunei', TL: 'Timor oriental', US: 'États-Unis', AE: 'Émirats arabes unis',
  SA: 'Arabie saoudite', CF: 'République centrafricaine', DO: 'République dominicaine',
  CI: "Côte d'Ivoire", NG: 'Nigeria', LR: 'Liberia',
};
const EN = {
  CD: 'DR Congo', CG: 'Congo', CZ: 'Czechia', VA: 'Vatican City', TZ: 'Tanzania', MM: 'Myanmar',
  BN: 'Brunei', TL: 'East Timor', US: 'United States', GB: 'United Kingdom', RU: 'Russia',
  KR: 'South Korea', KP: 'North Korea', IR: 'Iran', SY: 'Syria', LA: 'Laos', VN: 'Vietnam',
  BO: 'Bolivia', VE: 'Venezuela', MD: 'Moldova', FM: 'Micronesia', PS: 'Palestine', TW: 'Taiwan',
  CI: 'Ivory Coast', CV: 'Cape Verde', TR: 'Turkey', NL: 'Netherlands', BS: 'Bahamas', GM: 'Gambia',
  MK: 'North Macedonia', SZ: 'Eswatini',
};

// États proposés dans le quiz (membres de l'ONU + quelques cas usuels).
const JOUABLES = new Set((
  'AD AE AF AG AL AM AO AR AT AU AZ BA BB BD BE BF BG BH BI BJ BN BO BR BS BT BW BY BZ ' +
  'CA CD CF CG CH CI CL CM CN CO CR CU CV CY CZ DE DJ DK DM DO DZ EC EE EG ER ES ET ' +
  'FI FJ FM FR GA GB GD GE GH GM GN GQ GR GT GW GY HN HR HT HU ID IE IL IN IQ IR IS IT ' +
  'JM JO JP KE KG KH KI KM KN KP KR KW KZ LA LB LC LI LK LR LS LT LU LV LY ' +
  'MA MC MD ME MG MH MK ML MM MN MR MT MU MV MW MX MY MZ NA NE NG NI NL NO NP NR NZ ' +
  'OM PA PE PG PH PK PL PT PW PY QA RO RS RU RW SA SB SC SD SE SG SI SK SL SM SN SO SR SS ST SV SY SZ ' +
  'TD TG TH TJ TL TM TN TO TR TT TV TZ UA UG US UY UZ VC VE VN VU WS YE ZA ZM ZW ' +
  'TW PS VA GL').split(' '));
const FACILES = new Set((
  'FR ES PT IT DE GB IE BE NL CH AT PL SE NO FI DK GR TR RU UA IS ' +
  'US CA MX BR AR CL PE CO CU VE CN JP IN KR AU NZ ID TH VN SA IR IQ MN KZ PK AF ' +
  'EG MA DZ TN ZA NG KE MG LY ML SN CD ET GL').split(' '));

const xyz = ([lon, lat]) => {
  const c = Math.cos(lat * DEG);
  return [c * Math.cos(lon * DEG), Math.sin(lat * DEG), -c * Math.sin(lon * DEG)];
};

// ---- triangulation d'un polygone (anneau extérieur + trous), avec découpe conforme des grandes arêtes
function triangulate(anneaux) {
  // Polygone à cheval sur l'antiméridien (longitudes proches de 180 et de -180, aucune au milieu) :
  // on le recolle en décalant l'ouest de 360°, sinon ses triangles feraient le tour du globe.
  const lons = anneaux.flat().map((p) => p[0]);
  const coupe = Math.max(...lons) - Math.min(...lons) > 180 && !lons.some((l) => Math.abs(l) < 90);
  const rings = coupe ? anneaux.map((r) => r.map(([lon, lat]) => [lon < 0 ? lon + 360 : lon, lat])) : anneaux;
  const pts = [];
  const flat = [];
  const holes = [];
  for (const [k, ring] of rings.entries()) {
    if (k > 0) holes.push(pts.length);
    for (let i = 0; i < ring.length - 1; i++) {
      pts.push(ring[i]);
      flat.push(ring[i][0], ring[i][1]);
    }
  }
  let tris = earcut(flat, holes);
  const mids = new Map();
  const mid = (a, b) => {
    const key = a < b ? a * 4194304 + b : b * 4194304 + a;
    let m = mids.get(key);
    if (m === undefined) {
      m = pts.length;
      pts.push([(pts[a][0] + pts[b][0]) / 2, (pts[a][1] + pts[b][1]) / 2]);
      mids.set(key, m);
    }
    return m;
  };
  const long = (a, b) => Math.hypot(pts[a][0] - pts[b][0], pts[a][1] - pts[b][1]) > MAX_EDGE;
  for (;;) {
    const next = [];
    let cut = false;
    for (let i = 0; i < tris.length; i += 3) {
      const [a, b, c] = [tris[i], tris[i + 1], tris[i + 2]];
      const ab = long(a, b) ? mid(a, b) : -1;
      const bc = long(b, c) ? mid(b, c) : -1;
      const ca = long(c, a) ? mid(c, a) : -1;
      const n = (ab >= 0) + (bc >= 0) + (ca >= 0);
      if (n === 0) { next.push(a, b, c); continue; }
      cut = true;
      if (n === 3) next.push(a, ab, ca, ab, b, bc, ca, bc, c, ab, bc, ca);
      else if (n === 1) {
        if (ab >= 0) next.push(a, ab, c, ab, b, c);
        else if (bc >= 0) next.push(a, b, bc, a, bc, c);
        else next.push(a, b, ca, ca, b, c);
      } else if (ab < 0) next.push(a, b, bc, a, bc, ca, ca, bc, c);
      else if (bc < 0) next.push(a, ab, ca, ab, b, ca, ca, b, c);
      else next.push(a, ab, c, ab, bc, c, ab, b, bc);
    }
    tris = next;
    if (!cut) break;
  }
  return { pts, tris };
}

function splitLine(line) {
  const res = [line[0]];
  const add = (a, b) => {
    // un saut de 360° de longitude relie deux fois le même point (antiméridien) : rien à couper
    if (Math.abs(a[0] - b[0]) < 300 && Math.hypot(a[0] - b[0], a[1] - b[1]) > MAX_EDGE) {
      const m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      add(a, m);
      add(m, b);
    } else res.push(b);
  };
  for (let i = 1; i < line.length; i++) add(line[i - 1], line[i]);
  return res;
}

// ---- pays
const geoms = topo.objects.countries.geometries;
const feats = feature(topo, topo.objects.countries).features;
const neigh = neighbors(geoms);
const colors = new Array(feats.length).fill(255);
for (let i = 0; i < feats.length; i++) {
  const used = new Set(neigh[i].map((j) => colors[j]));
  let c = (i * 7) % 6;
  for (let k = 0; k < 6 && used.has(c); k++) c = (c + 1) % 6;
  colors[i] = c;
}

class W {
  constructor() { this.parts = []; }
  buf(n) { const b = Buffer.alloc(n); this.parts.push(b); return b; }
  u8(v) { this.buf(1).writeUInt8(v); }
  u16(v) { this.buf(2).writeUInt16LE(v); }
  u32(v) { this.buf(4).writeUInt32LE(v); }
  f32(v) { this.buf(4).writeFloatLE(v); }
  i16(v) { this.buf(2).writeInt16LE(Math.max(-32767, Math.min(32767, Math.round(v * 32767)))); }
  str(s) { const b = Buffer.from(s, 'utf8'); this.u8(b.length); this.parts.push(b); }
  vec(p) { const v = xyz(p); this.i16(v[0]); this.i16(v[1]); this.i16(v[2]); }
  done() { return Buffer.concat(this.parts); }
}

const codeDe = (f) => (f.id && iso.numericToAlpha2(f.id)) || '';
const principal = new Map();
for (const [i, f] of feats.entries()) {
  const c = codeDe(f);
  if (c && (!principal.has(c) || geoArea(f) > geoArea(feats[principal.get(c)]))) principal.set(c, i);
}

const w = new W();
w.u32(0x31475a51); // "QZG1"
w.u16(feats.length);
let totalV = 0;
let totalT = 0;
// Un point qui représente le polygone et se trouve dedans : son centre de gravité, ou, pour une forme
// en croissant (le Viêt Nam) dont le centre de gravité tombe chez le voisin, le point intérieur le plus
// loin du bord parmi les milieux de ses arêtes intérieures.
function dedans(p) {
  const c = geoCentroid(p);
  if (geoContains(p, c)) return c;
  const bord = p.coordinates[0];
  let mieux = c;
  let marge = -1;
  for (let a = 0; a < bord.length; a += 1) {
    for (let b = a + 2; b < bord.length; b += 1) {
      const m = [(bord[a][0] + bord[b][0]) / 2, (bord[a][1] + bord[b][1]) / 2];
      if (Math.abs(bord[a][0] - bord[b][0]) > 180 || !geoContains(p, m)) continue;
      let d = Infinity;
      for (const q of bord) d = Math.min(d, geoDistance(m, q));
      if (d > marge) { marge = d; mieux = m; }
    }
  }
  return mieux;
}

const codes = [];
for (const [i, f] of feats.entries()) {
  if (process.env.TRACE) console.error(i, f.properties.name);
  // Un code partagé par plusieurs entités (l'Australie et les îles Ashmore-et-Cartier) reste à la plus grande.
  const a2 = principal.get(codeDe(f)) === i ? codeDe(f) : '';
  const fr = (a2 && (FR[a2] || iso.getName(a2, 'fr'))) || f.properties.name;
  const en = (a2 && (EN[a2] || iso.getName(a2, 'en'))) || f.properties.name;
  const polys = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates;
  const info = polys.map((coordinates) => {
    const p = { type: 'Polygon', coordinates };
    return { area: geoArea(p), centroid: dedans(p), coordinates };
  }).sort((a, b) => b.area - a.area);
  const area = geoArea(f);
  const jouable = JOUABLES.has(a2);
  codes.push(jouable ? a2 : '');

  const verts = [];
  const tris = [];
  for (const p of info) {
    const t = triangulate(p.coordinates);
    const base = verts.length;
    for (const q of t.pts) verts.push(q);
    for (let k = 0; k < t.tris.length; k += 3) {
      let [a, b, c] = [t.tris[k], t.tris[k + 1], t.tris[k + 2]];
      const [A, B, C] = [xyz(t.pts[a]), xyz(t.pts[b]), xyz(t.pts[c])];
      const u = [B[0] - A[0], B[1] - A[1], B[2] - A[2]];
      const v = [C[0] - A[0], C[1] - A[1], C[2] - A[2]];
      const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
      const d = n[0] * A[0] + n[1] * A[1] + n[2] * A[2];
      if (d === 0) continue;
      if (d < 0) [b, c] = [c, b]; // sens direct vu de l'extérieur
      tris.push(base + a, base + b, base + c);
    }
  }
  // calotte englobante (centre + cosinus de l'angle) pour l'élagage et le clic
  const c0 = info[0].centroid;
  let far = 0;
  for (const q of verts) far = Math.max(far, geoDistance(c0, q));

  w.u8(a2 ? a2.charCodeAt(0) : 0);
  w.u8(a2 ? a2.charCodeAt(1) : 0);
  w.u8((jouable ? 1 : 0) | (FACILES.has(a2) ? 2 : 0));
  w.u8(colors[i]);
  w.str(fr);
  w.str(en);
  w.f32(c0[0]);
  w.f32(c0[1]);
  w.f32(Math.sqrt(area / Math.PI));
  w.f32(Math.sqrt(info[0].area / Math.PI));
  w.f32(area * 6371 * 6371);
  w.f32(Math.cos(Math.min(Math.PI, far + 0.002)));
  const spots = info.slice(0, 12);
  w.u8(spots.length);
  for (const s of spots) w.vec(s.centroid);
  w.u32(verts.length);
  for (const q of verts) w.vec(q);
  w.u32(tris.length / 3);
  for (const t of tris) w.u32(t);
  totalV += verts.length;
  totalT += tris.length / 3;
}

// ---- frontières et côtes (chaque arc une seule fois)
const lines = mesh(topo, topo.objects.countries).coordinates.map(splitLine);
w.u32(lines.length);
let totalL = 0;
for (const l of lines) {
  w.u32(l.length);
  for (const p of l) w.vec(p);
  totalL += l.length;
}
writeFileSync(`${out}/monde.bin`, w.done());
console.log(`monde.bin : ${feats.length} pays, ${totalV} sommets, ${totalT} triangles, ${lines.length} lignes (${totalL} points)`);

// ---- drapeaux : FLAG_W x FLAG_H, RVB
const withFlag = codes.filter((c) => c);
const fw = new W();
fw.u32(0x3144515a); // "ZQD1"
fw.u16(withFlag.length);
fw.u8(FLAG_W);
fw.u8(FLAG_H);
for (const a2 of withFlag) {
  const svg = readFileSync(require.resolve(`flag-icons/flags/4x3/${a2.toLowerCase()}.svg`));
  const png = new Resvg(svg, { fitTo: { mode: 'width', value: FLAG_W }, background: '#ffffff' }).render();
  if (png.width !== FLAG_W || png.height < FLAG_H) throw new Error(`drapeau ${a2} : ${png.width}x${png.height}`);
  const px = png.pixels;
  const rgb = Buffer.alloc(FLAG_W * FLAG_H * 3);
  for (let k = 0; k < FLAG_W * FLAG_H; k++) px.copy(rgb, k * 3, k * 4, k * 4 + 3);
  fw.u8(a2.charCodeAt(0));
  fw.u8(a2.charCodeAt(1));
  fw.parts.push(rgb);
}
writeFileSync(`${out}/drapeaux.bin`, fw.done());
console.log(`drapeaux.bin : ${withFlag.length} drapeaux ${FLAG_W}x${FLAG_H}`);
