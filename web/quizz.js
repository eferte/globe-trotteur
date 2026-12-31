// quizz.js - la page de Globe-trotteur. Le jeu lui-même est `surface.wasm` (compilé depuis le Blood) ;
// ce fichier lui fournit ce qu'un navigateur a de propre : les fichiers, le dessin des triangles
// (globe, drapeaux, roue dentée), le son et la mémoire des réglages.
import { start } from './vendor/host.js'

const etat = document.getElementById('etat')
const octets = async (chemin) => new Uint8Array(await (await fetch(chemin)).arrayBuffer())
const CLE_REGLAGES = 'quizz.reglages'

// ---------- triangles (WebGL2) : 64 octets par triangle, trois sommets et trois encres linéaires prémultipliées
const VS = `#version 300 es
layout(location=0) in vec2 a; layout(location=1) in vec2 b; layout(location=2) in vec2 c;
layout(location=3) in vec4 ia; layout(location=4) in vec4 ib; layout(location=5) in vec4 ic;
uniform vec2 taille; out vec4 encre;
void main() {
  vec2 p = gl_VertexID == 0 ? a : gl_VertexID == 1 ? b : c;
  encre = gl_VertexID == 0 ? ia : gl_VertexID == 1 ? ib : ic;
  gl_Position = vec4(p.x / taille.x * 2.0 - 1.0, 1.0 - p.y / taille.y * 2.0, 0.0, 1.0);
}`
const FS = `#version 300 es
precision highp float; in vec4 encre; out vec4 o;
void main() {
  float al = clamp(encre.a, 0.0, 1.0);
  vec3 lin = al > 0.0001 ? encre.rgb / al : vec3(0.0);
  vec3 s = mix(lin * 12.92, 1.055 * pow(max(lin, vec3(0.0)), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, lin));
  o = vec4(clamp(s, 0.0, 1.0) * al, al);
}`

function peintre(canvas) {
  const gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: true, preserveDrawingBuffer: true })
  if (!gl) throw Error('WebGL2 indisponible')
  const prog = gl.createProgram()
  for (const [type, src] of [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, FS]]) {
    const sh = gl.createShader(type)
    gl.shaderSource(sh, src)
    gl.compileShader(sh)
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(sh))
    gl.attachShader(prog, sh)
  }
  gl.linkProgram(prog)
  gl.useProgram(prog)
  const taille = gl.getUniformLocation(prog, 'taille')
  const tampon = gl.createBuffer()
  gl.bindBuffer(gl.ARRAY_BUFFER, tampon)
  for (let i = 0; i < 6; i++) {
    gl.enableVertexAttribArray(i)
    if (i < 3) gl.vertexAttribPointer(i, 2, gl.FLOAT, false, 64, i * 8)
    else gl.vertexAttribPointer(i, 4, gl.HALF_FLOAT, false, 64, 24 + (i - 3) * 8)
    gl.vertexAttribDivisor(i, 1)
  }
  gl.enable(gl.BLEND)
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
  let vu = ''
  // Dessine `n` triangles pris dans `vue` (octets). Ne refait rien si l'image est la même.
  return (vue, n, largeur, hauteur, echelle, signature) => {
    const w = Math.round(largeur * echelle), h = Math.round(hauteur * echelle)
    const sig = `${signature}/${n}/${w}/${h}`
    if (sig === vu) return
    vu = sig
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h }
    gl.viewport(0, 0, w, h)
    gl.clearColor(0, 0, 0, 0)
    gl.clear(gl.COLOR_BUFFER_BIT)
    if (n === 0) return
    gl.uniform2f(taille, largeur, hauteur)
    gl.bufferData(gl.ARRAY_BUFFER, vue, gl.DYNAMIC_DRAW)
    gl.drawArraysInstanced(gl.TRIANGLES, 0, 3, n)
  }
}

// Empreinte rapide d'une suite d'octets, pour savoir si une image a changé.
function empreinte(vue) {
  const m = new Uint32Array(vue.buffer, vue.byteOffset, vue.byteLength >> 2)
  let h = 2166136261
  for (let i = 0; i < m.length; i++) h = Math.imul(h ^ m[i], 16777619)
  return h
}

// ---------- son (Web Audio)
const NOMS = ['bon', 'faux', 'clic', 'depart', 'fin', 'record']
const S_VOL = 6
const son = { ctx: null, tampons: {}, gSons: null, gMus: null, rotation: null, musique: false, vs: 7, vm: 5, globe: 0 }

async function ouvrirSon() {
  if (son.ctx) { if (son.ctx.state === 'suspended') son.ctx.resume(); return }
  const ctx = son.ctx = new AudioContext()
  son.gSons = ctx.createGain(); son.gSons.connect(ctx.destination)
  son.gMus = ctx.createGain(); son.gMus.connect(ctx.destination)
  volumes()
  const noms = [...NOMS, 'vol0', 'vol1', 'vol2', 'vol3', 'musique']
  await Promise.all(noms.map(async (n) => {
    try { son.tampons[n] = await ctx.decodeAudioData((await octets(`assets/sons/${n}.wav`)).buffer) } catch {}
  }))
  if (son.tampons.musique && !son.musique) {
    son.musique = true
    const s = ctx.createBufferSource()
    s.buffer = son.tampons.musique
    s.loop = true
    s.connect(son.gMus)
    s.start()
  }
}

function volumes() {
  if (!son.ctx) return
  son.gSons.gain.value = son.vs / 10
  son.gMus.gain.value = son.vm * 0.06
}

function jouer(bits) {
  if (!son.ctx || son.vs === 0) return
  for (let i = 0; i <= S_VOL; i++) {
    if (!(bits & (1 << i))) continue
    const t = son.tampons[i === S_VOL ? `vol${son.globe}` : NOMS[i]]
    if (!t) continue
    const s = son.ctx.createBufferSource()
    s.buffer = t
    s.connect(son.gSons)
    if (i === S_VOL) {
      // un seul son de rotation à la fois
      try { son.rotation?.stop() } catch {}
      son.rotation = s
    }
    s.start()
  }
}

// ---------- liaison avec le jeu
let jeu = null, poignee = 0n, peindreGlobe = null, peindreDessus = null, reglagesVus = -1, taille = ""
const fichiers = {}

function copier(e, source) {
  const n = Math.max(source.length, 1)
  const p = e.blood_alloc(n, 16) >>> 0
  if (!p) throw Error('mémoire insuffisante')
  new Uint8Array(e.memory.buffer, p, source.length).set(source)
  return [p, source.length, n]
}

globalThis.__quizz = {
  // Appelé par l'hôte dès que le jeu est ouvert : on lui donne la carte, les drapeaux et les réglages gardés.
  ouvert(e, h) {
    jeu = e
    poignee = h
    const r = (localStorage.getItem(CLE_REGLAGES) ?? '').split(',').map(Number)
    const reglages = r.length >= 3 && r.every(Number.isInteger) ? new Uint8Array(r) : new Uint8Array(0)
    const blocs = [fichiers.monde, fichiers.drapeaux, reglages].map((b) => copier(e, b))
    const graine = BigInt(Date.now()) * 1000003n + BigInt(Math.floor(Math.random() * 1e9))
    const ok = e.quizz_charger(h, ...blocs.flatMap(([p, n]) => [p, n]), BigInt.asUintN(64, graine))
    e.quizz_taille(h, innerWidth, innerHeight)
    taille = `${innerWidth}x${innerHeight}`
    for (const [p, , n] of blocs) e.blood_free(p, n)
    if (!ok) throw Error('carte illisible')
  },
  // Appelé après chaque image : triangles, sons, réglages.
  trame(frame, largeur, hauteur, echelle) {
    // Le jeu apprend la taille de l'écran ici : sur un téléphone, aucune souris ne la lui donne.
    if (jeu && taille !== `${largeur}x${hauteur}`) {
      taille = `${largeur}x${hauteur}`
      jeu.quizz_taille(poignee, largeur, hauteur)
    }
    if (!jeu) return
    const total = frame.triCount
    const vue = frame.tris
    // Le globe est le premier lot de triangles ; ceux de l'interface (drapeau, roue) portent d'autres drapeaux.
    const mots = new DataView(vue.buffer, vue.byteOffset, total * 64)
    let fond = total
    for (let i = 1; i < total; i++) {
      if (mots.getUint32(i * 64 + 52, true) !== mots.getUint32(52, true)) { fond = i; break }
    }
    const dessous = vue.subarray(0, fond * 64), dessus = vue.subarray(fond * 64, total * 64)
    peindreGlobe(dessous, fond, largeur, hauteur, echelle, empreinte(dessous))
    peindreDessus(dessus, total - fond, largeur, hauteur, echelle, empreinte(dessus))

    const r = jeu.quizz_reglages(poignee) >>> 0
    if (r !== reglagesVus) {
      reglagesVus = r
      const vs = r & 255, vm = (r >> 8) & 255, globe = (r >> 16) & 255, aspect = (r >>> 24) & 255
      Object.assign(son, { vs, vm, globe })
      volumes()
      localStorage.setItem(CLE_REGLAGES, `${vs},${vm},${globe},${aspect}`)
    }
    const bits = jeu.quizz_sons(poignee) >>> 0
    if (bits) jouer(bits)
  },
}

try {
  ;[fichiers.monde, fichiers.drapeaux] = await Promise.all([octets('assets/monde.bin'), octets('assets/drapeaux.bin')])
  peindreGlobe = peintre(document.getElementById('globe'))
  peindreDessus = peintre(document.getElementById('dessus'))
  // Un navigateur ne joue du son qu'après un geste : on ouvre le son au premier clic ou à la première touche.
  for (const type of ['pointerdown', 'keydown']) addEventListener(type, ouvrirSon, { capture: true })

  // Pincement à deux doigts : la page ne zoome jamais (les boutons gardent leur taille), seul le globe zoome.
  const doigts = new Map()
  let ecart = 0
  const mesure = () => { const [a, b] = [...doigts.values()]; return Math.hypot(a.x - b.x, a.y - b.y) }
  addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'touch') return
    doigts.set(e.pointerId, { x: e.clientX, y: e.clientY })
    if (doigts.size === 2) { ecart = mesure(); if (jeu) jeu.quizz_pince(poignee, 0) }
  }, { capture: true })
  addEventListener('pointermove', (e) => {
    if (!doigts.has(e.pointerId)) return
    doigts.set(e.pointerId, { x: e.clientX, y: e.clientY })
    if (doigts.size !== 2 || !jeu) return
    const d = mesure()
    if (ecart > 10 && d > 10) jeu.quizz_pince(poignee, -Math.log(d / ecart) / 0.004)
    ecart = d
    e.stopPropagation() // à deux doigts, le globe ne glisse pas
  }, { capture: true })
  for (const type of ['pointerup', 'pointercancel']) addEventListener(type, (e) => { doigts.delete(e.pointerId); ecart = 0 }, { capture: true })
  // Safari : gestes de zoom de la page et double appui.
  for (const type of ['gesturestart', 'gesturechange', 'gestureend']) addEventListener(type, (e) => e.preventDefault(), { passive: false })
  addEventListener('touchmove', (e) => { if (e.touches.length > 1) e.preventDefault() }, { passive: false })
  addEventListener('dblclick', (e) => e.preventDefault(), { passive: false })
  // Pavé tactile d'un ordinateur : le pincement arrive comme une molette avec Ctrl, qui zoomerait la page.
  addEventListener('wheel', (e) => {
    if (!e.ctrlKey) return
    e.preventDefault()
    e.stopPropagation()
    if (jeu) jeu.quizz_pince(poignee, e.deltaY * 25)
  }, { capture: true, passive: false })
  await start()
  etat.remove()
} catch (err) {
  etat.textContent = `Le jeu n'a pas pu démarrer : ${err.message ?? err}`
  throw err
}
