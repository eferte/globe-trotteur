// build_sons.mjs - synthétise les bruitages du quiz en WAV mono 16 bits (aucun enregistrement : tout est calculé).
// Usage : node build_sons.mjs ../assets/sons
import { writeFileSync, mkdirSync } from 'node:fs';

const out = process.argv[2] || '../assets/sons';
mkdirSync(out, { recursive: true });
const SR = 44100;

function wav(nom, dur, f) {
  const n = Math.floor(dur * SR);
  const b = Buffer.alloc(44 + n * 2);
  b.write('RIFF', 0); b.writeUInt32LE(36 + n * 2, 4); b.write('WAVEfmt ', 8);
  b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22);
  b.writeUInt32LE(SR, 24); b.writeUInt32LE(SR * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34);
  b.write('data', 36); b.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    const fin = Math.min(1, (dur - t) / 0.01); // évite le clic de fin
    const v = Math.max(-1, Math.min(1, f(t, i) * fin));
    b.writeInt16LE(Math.round(v * 32000), 44 + i * 2);
  }
  writeFileSync(`${out}/${nom}.wav`, b);
}

const TAU = Math.PI * 2;
// Note de cloche : fondamentale + deux harmoniques, attaque brève, extinction exponentielle.
const cloche = (t, t0, hz, amp, chute) => {
  const u = t - t0;
  if (u < 0) return 0;
  const env = Math.min(1, u / 0.004) * Math.exp(-u * chute);
  return amp * env * (Math.sin(TAU * hz * u) + 0.35 * Math.sin(TAU * hz * 2 * u) + 0.12 * Math.sin(TAU * hz * 3.01 * u));
};
// Note sourde : onde adoucie, pour les mauvaises réponses.
const sourd = (t, t0, hz, amp, dur) => {
  const u = t - t0;
  if (u < 0 || u > dur) return 0;
  const env = Math.min(1, u / 0.008) * Math.min(1, (dur - u) / 0.06);
  return amp * env * Math.tanh(2.2 * Math.sin(TAU * hz * u)) * 0.6;
};

wav('bon', 0.7, (t) => cloche(t, 0, 659.25, 0.42, 9) + cloche(t, 0.11, 987.77, 0.42, 7));
wav('faux', 0.5, (t) => sourd(t, 0, 196, 0.5, 0.2) + sourd(t, 0.19, 146.83, 0.5, 0.3));
wav('clic', 0.07, (t) => 0.4 * Math.exp(-t * 90) * Math.sin(TAU * 1400 * t));
wav('depart', 0.6, (t) => cloche(t, 0, 523.25, 0.34, 10) + cloche(t, 0.09, 659.25, 0.34, 10) + cloche(t, 0.18, 783.99, 0.36, 8));
wav('fin', 1.5, (t) => cloche(t, 0, 523.25, 0.3, 6) + cloche(t, 0.13, 659.25, 0.3, 6) + cloche(t, 0.26, 783.99, 0.3, 6) + cloche(t, 0.42, 1046.5, 0.36, 3.5));
wav('record', 1.8, (t) => cloche(t, 0, 783.99, 0.26, 6) + cloche(t, 0.1, 987.77, 0.26, 6) + cloche(t, 0.2, 1174.66, 0.26, 6) + cloche(t, 0.3, 1567.98, 0.3, 4) + cloche(t, 0.55, 2093, 0.22, 3));

// Sons du globe qui tourne (2,7 s, au choix dans les paramètres). La rotation ralentit comme
// 1 - (1 - t)^4 : `instant(k)` donne le moment où le globe a fait la fraction k de son trajet.
const VOL = 2.7;
const instant = (k) => (1 - Math.pow(1 - k, 0.25)) * 2.6;

// vol0 - roue de loterie : des cliquets de plus en plus espacés, puis une clochette à l'arrêt.
{
  const crans = [];
  for (let k = 0; k < 30; k++) crans.push(instant(k / 30));
  wav('vol0', VOL + 0.5, (t) => {
    let v = cloche(t, 2.6, 1318.5, 0.3, 6);
    for (const [k, c] of crans.entries()) {
      const u = t - c;
      if (u >= 0 && u < 0.05) v += 0.34 * Math.exp(-u * 160) * Math.sin(TAU * (1700 + 40 * (k % 3)) * u);
    }
    return v;
  });
}

// vol1 - harpe : une gamme pentatonique qui monte en ralentissant.
{
  const gamme = [0, 2, 4, 7, 9];
  const notes = [];
  for (let k = 0; k < 16; k++) notes.push({ t: instant(k / 16), hz: 392 * Math.pow(2, (gamme[k % 5] + 12 * Math.floor(k / 5)) / 12) });
  wav('vol1', VOL + 0.6, (t) => {
    let v = 0;
    for (const n of notes) v += cloche(t, n.t, n.hz, 0.2, 5);
    return v;
  });
}

// vol2 - synthé spatial : une note qui glisse vers l'aigu avec un léger vibrato, puis se pose.
{
  let phase = 0;
  wav('vol2', VOL, (t) => {
    const k = Math.min(1, t / 2.6);
    const e = 1 - Math.pow(1 - k, 4);
    const hz = 180 + 520 * e + 6 * Math.sin(TAU * 5.5 * t);
    phase += TAU * hz / SR;
    const env = Math.min(1, t / 0.05) * Math.min(1, (VOL - t) / 0.5);
    return 0.26 * env * (Math.sin(phase) + 0.3 * Math.sin(2 * phase) + 0.12 * Math.sin(3 * phase));
  });
}

// vol3 - souffle : bruit filtré dont la hauteur monte puis retombe.
{
  let seed = 12345;
  const bruit = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 2147483648 - 1; };
  let lp = 0;
  let bp = 0;
  const dur = 2.5;
  wav('vol3', dur, (t) => {
    const k = t / dur;
    const elan = Math.sin(Math.PI * Math.pow(k, 0.7));
    const fc = 300 + 1500 * elan;
    const a = 1 - Math.exp(-TAU * fc / SR);
    lp += a * (bruit() - lp);
    bp += 0.02 * (lp - bp);
    return 1.6 * elan * (lp - bp) * 0.5;
  });
}

// Musique d'ambiance : boucle calme de quatre accords (Dm9, G13, Cmaj9, Am9), nappe, basse,
// arpège et batterie feutrée. Les queues de notes repassent au début : la boucle n'a pas de couture.
{
  const sr = 22050;
  const bpm = 72;
  const temps = 60 / bpm;
  const dur = 32 * temps;
  const n = Math.round(dur * sr);
  const mix = new Float32Array(n);
  const hz = (m) => 440 * Math.pow(2, (m - 69) / 12);
  // Ajoute une note ; `forme(u)` donne l'échantillon à u secondes de son début.
  const note = (t0, longueur, forme) => {
    const i0 = Math.round(t0 * sr);
    const len = Math.round(longueur * sr);
    for (let i = 0; i < len; i++) mix[(i0 + i) % n] += forme(i / sr);
  };
  const accords = [
    { basse: 38, notes: [62, 65, 69, 72, 76] },
    { basse: 43, notes: [59, 62, 65, 69, 76] },
    { basse: 36, notes: [60, 64, 67, 71, 74] },
    { basse: 45, notes: [60, 64, 67, 71, 72] },
  ];
  let graine = 777;
  const hasard = () => { graine = (graine * 1664525 + 1013904223) >>> 0; return graine / 4294967296; };
  for (const [k, acc] of accords.entries()) {
    const t0 = k * 8 * temps;
    for (const m of acc.notes) {
      const f = hz(m);
      const d = 8 * temps;
      note(t0, d + 2.5, (u) => {
        const env = Math.min(1, u / 1.2) * (u > d ? Math.exp(-(u - d) * 1.6) : 1);
        return 0.035 * env * (Math.sin(TAU * f * u) + Math.sin(TAU * f * 1.004 * u + 1) + 0.25 * Math.sin(TAU * f * 2 * u));
      });
    }
    for (const b of [0, 3.5, 4, 7]) {
      const f = hz(acc.basse);
      note(t0 + b * temps, 1.6, (u) => 0.16 * Math.min(1, u / 0.01) * Math.exp(-u * 2.4) * (Math.sin(TAU * f * u) + 0.3 * Math.sin(TAU * f * 2 * u)));
    }
    const motif = [0, 2, 4, 3, 1, 3, 4, 2];
    for (let e = 0; e < 16; e++) {
      if (e % 8 === 7 || hasard() < 0.18) continue;
      const f = hz(acc.notes[motif[e % 8]] + 12);
      const retard = e % 2 === 1 ? 0.06 : 0; // léger balancement
      note(t0 + (e * 0.5 + retard) * temps, 1.4, (u) => 0.055 * Math.min(1, u / 0.006) * Math.exp(-u * 3.2) * (Math.sin(TAU * f * u) + 0.2 * Math.sin(TAU * f * 3 * u) * Math.exp(-u * 12)));
    }
    for (let b = 0; b < 8; b++) {
      if (b % 2 === 0) note(t0 + b * temps, 0.35, (u) => 0.22 * Math.exp(-u * 14) * Math.sin(TAU * (48 + 70 * Math.exp(-u * 30)) * u));
      let lp = 0;
      note(t0 + (b + 0.5) * temps, 0.08, (u) => { const x = hasard() * 2 - 1; lp += 0.5 * (x - lp); return 0.03 * Math.exp(-u * 70) * (x - lp); });
      if (b % 4 === 2) { let l2 = 0; note(t0 + b * temps, 0.2, (u) => { const x = hasard() * 2 - 1; l2 += 0.25 * (x - l2); return 0.07 * Math.exp(-u * 22) * l2; }); }
    }
  }
  const b = Buffer.alloc(44 + n * 2);
  b.write('RIFF', 0); b.writeUInt32LE(36 + n * 2, 4); b.write('WAVEfmt ', 8);
  b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22);
  b.writeUInt32LE(sr, 24); b.writeUInt32LE(sr * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34);
  b.write('data', 36); b.writeUInt32LE(n * 2, 40);
  let crete = 0;
  for (let i = 0; i < n; i++) crete = Math.max(crete, Math.abs(mix[i]));
  for (let i = 0; i < n; i++) b.writeInt16LE(Math.round((mix[i] / crete) * 0.7 * 32000), 44 + i * 2);
  writeFileSync(`${out}/musique.wav`, b);
}
console.log(`sons : bon, faux, clic, depart, fin, record, vol0 à vol3, musique -> ${out}`);
