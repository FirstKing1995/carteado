// Sons do Carteado, todos sintetizados aqui (sem arquivo de áudio, sem licença de terceiros).
// Timbre eletrônico limpo: pluck de sintetizador, sino de moeda (FM), bumbo e chimbal de ruído.

let ctx = null;
let saida = null; // efeitos
let saidaMusica = null; // música, com volume próprio
let mestre = null;
let volume = 0.7;
let ligado = true;

function abrir() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    saida = ctx.createGain();
    saida.gain.value = ligado ? volume : 0;
    saidaMusica = ctx.createGain();
    saidaMusica.gain.value = 0;
    mestre = ctx.createDynamicsCompressor();
    saida.connect(mestre);
    saidaMusica.connect(mestre);
    mestre.connect(ctx.destination);
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

// Efeitos só tocam com o som ligado; a música tem chave própria (musica.js).
const pronto = () => (ligado ? abrir() : null);

export function configurar({ som, vol }) {
  if (som !== undefined) ligado = som;
  if (vol !== undefined) volume = vol;
  if (saida) saida.gain.value = ligado ? volume : 0;
}

// Peças usadas pela música
export function nucleo() {
  const c = abrir();
  return c ? { ctx: c, saidaMusica, ruido } : null;
}

// Celular só libera áudio depois de um toque: o primeiro toque na tela acorda o contexto.
document.addEventListener('pointerdown', () => abrir(), { once: true });

const freq = (semitom) => 440 * Math.pow(2, (semitom - 9) / 12); // 0 = dó central

// ---------- Ruído (cartas e chimbal) ----------
let bufRuido = null;
function ruido() {
  if (bufRuido) return bufRuido;
  const n = ctx.sampleRate;
  bufRuido = ctx.createBuffer(1, n, ctx.sampleRate);
  const d = bufRuido.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
  return bufRuido;
}

function panear(no, pan) {
  if (pan && ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = pan; no.connect(p); p.connect(saida); }
  else no.connect(saida);
}

function estalo({ quando = 0, dur = 0.05, f = 2500, q = 1.2, ganho = 0.35, tipo = 'bandpass', pan = 0 }) {
  const t = ctx.currentTime + quando;
  const src = ctx.createBufferSource();
  src.buffer = ruido();
  const fil = ctx.createBiquadFilter();
  fil.type = tipo; fil.frequency.value = f; fil.Q.value = q;
  const g = ctx.createGain();
  g.gain.setValueAtTime(ganho, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  src.connect(fil).connect(g);
  panear(g, pan);
  src.start(t, Math.random() * 0.5, dur + 0.02);
}

function tom({ quando = 0, f = 800, dur = 0.08, ganho = 0.2, tipo = 'sine', ate = null, pan = 0 }) {
  const t = ctx.currentTime + quando;
  const o = ctx.createOscillator();
  o.type = tipo;
  o.frequency.setValueAtTime(f, t);
  if (ate) o.frequency.exponentialRampToValueAtTime(ate, t + dur);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(ganho, t + 0.004);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g);
  panear(g, pan);
  o.start(t); o.stop(t + dur + 0.02);
}

// Pluck de sintetizador: duas dentes de serra desafinadas num passa-baixa que fecha rápido.
function pluck(semitom, quando = 0, ganho = 0.22, dur = 0.5, brilho = 3500) {
  const t = ctx.currentTime + quando;
  const f = freq(semitom);
  const fil = ctx.createBiquadFilter();
  fil.type = 'lowpass'; fil.Q.value = 6;
  fil.frequency.setValueAtTime(brilho, t);
  fil.frequency.exponentialRampToValueAtTime(Math.max(200, f * 1.5), t + dur * 0.6);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(ganho, t + 0.005);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  for (const des of [-7, 7]) {
    const o = ctx.createOscillator();
    o.type = 'sawtooth'; o.frequency.value = f; o.detune.value = des;
    o.connect(fil); o.start(t); o.stop(t + dur + 0.05);
  }
  fil.connect(g);
  panear(g, (Math.random() - 0.5) * 0.4);
}

// Sino de moeda: FM com razão inarmônica, brilho de ficha caindo na mesa.
function sino(quando = 0, ganho = 0.16, base = 1760) {
  const t = ctx.currentTime + quando;
  const car = ctx.createOscillator(); car.frequency.value = base;
  const mod = ctx.createOscillator(); mod.frequency.value = base * 3.5;
  const im = ctx.createGain();
  im.gain.setValueAtTime(base * 2, t); im.gain.exponentialRampToValueAtTime(1, t + 0.4);
  mod.connect(im).connect(car.frequency);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(ganho, t + 0.003);
  g.gain.exponentialRampToValueAtTime(0.001, t + 0.5);
  car.connect(g); panear(g, 0.15);
  car.start(t); mod.start(t); car.stop(t + 0.55); mod.stop(t + 0.55);
}

function bumbo(quando = 0, ganho = 0.5) {
  tom({ quando, f: 150, ate: 45, dur: 0.22, ganho });
  estalo({ quando, dur: 0.012, f: 3000, q: 0.7, ganho: ganho * 0.25 });
}
function palma(quando = 0, ganho = 0.3) {
  [0, 0.012, 0.024].forEach((d) => estalo({ quando: quando + d, dur: 0.06, f: 1400, q: 1.1, ganho }));
}

// Pentatônica menor de lá subindo: cada carta que pontua sobe um degrau (som que "enche").
const ESCALA = [0, 3, 5, 7, 10, 12, 15, 17, 19, 22, 24, 27, 29];

export const som = {
  toque() { if (!pronto()) return; tom({ f: 880, dur: 0.035, ganho: 0.05, tipo: 'triangle' }); },
  carta(marcou = true) {
    if (!pronto()) return;
    estalo({ dur: 0.035, f: marcou ? 3600 : 2400, q: 1.6, ganho: 0.28, pan: -0.1 });
    tom({ f: marcou ? 660 : 440, dur: 0.05, ganho: 0.06, tipo: 'triangle' });
  },
  embaralhar(n = 5) {
    if (!pronto()) return;
    for (let i = 0; i < n; i++) estalo({ quando: i * 0.04, dur: 0.035, f: 2600 + Math.random() * 1800, q: 1.3, ganho: 0.22, pan: (Math.random() - 0.5) * 0.6 });
  },
  pontoCarta(i) {
    if (!pronto()) return;
    estalo({ dur: 0.025, f: 4000, q: 2, ganho: 0.14 });
    pluck(9 + ESCALA[Math.min(i, ESCALA.length - 1)], 0, 0.2, 0.45);
  },
  maisPontos() { if (!pronto()) return; pluck(21, 0, 0.16, 0.3); tom({ f: 1320, dur: 0.06, ganho: 0.06, tipo: 'square' }); },
  maisMult() { if (!pronto()) return; bumbo(0, 0.35); pluck(28, 0.01, 0.16, 0.3, 5000); },
  vezesMult() {
    if (!pronto()) return;
    bumbo(0, 0.55); palma(0.01, 0.25);
    tom({ f: 220, ate: 880, dur: 0.28, ganho: 0.12, tipo: 'sawtooth' });
    sino(0.05, 0.12, 2093);
  },
  total(grande = false) {
    if (!pronto()) return;
    bumbo(0, 0.6);
    [9, 12, 16, 21].forEach((s, i) => pluck(s + 12, i * 0.02, 0.17, 0.9));
    if (grande) { [21, 24, 28, 33].forEach((s, i) => pluck(s + 12, 0.16 + i * 0.03, 0.14, 1)); sino(0.2, 0.1, 2637); }
  },
  contagem() { if (!pronto()) return; tom({ f: 1800 + Math.random() * 300, dur: 0.02, ganho: 0.03, tipo: 'square' }); },
  moeda() { if (!pronto()) return; sino(0, 0.15, 1760); sino(0.06, 0.12, 2349); },
  comprar() { if (!pronto()) return; sino(0, 0.14, 1760); pluck(24, 0.02, 0.16, 0.35); pluck(31, 0.08, 0.16, 0.45); },
  vender() { if (!pronto()) return; sino(0, 0.12, 2093); pluck(19, 0.03, 0.15, 0.35); },
  rodadaGanha() {
    if (!pronto()) return;
    [[21, 0], [24, 0.1], [28, 0.2], [33, 0.3]].forEach(([s, q]) => pluck(s, q, 0.2, 0.5));
    bumbo(0.42, 0.55); palma(0.42, 0.22);
    [9, 16, 21, 24, 28].forEach((s, i) => pluck(s + 12, 0.42 + i * 0.015, 0.14, 1.4, 4500));
    sino(0.5, 0.12, 2637);
  },
  partidaGanha() {
    if (!pronto()) return;
    [9, 12, 16, 21, 24, 28, 33].forEach((s, i) => pluck(s + 12, i * 0.08, 0.18, 0.7));
    bumbo(0.6, 0.6); palma(0.6, 0.25);
    [0, 4, 7, 12, 16].forEach((s, i) => pluck(s + 24, 0.6 + i * 0.02, 0.15, 2, 5000));
    sino(0.7, 0.14, 2093); sino(0.82, 0.12, 2637);
  },
  derrota() {
    if (!pronto()) return;
    [[16, 0], [15, 0.24], [14, 0.48], [9, 0.76]].forEach(([s, q]) => pluck(s, q, 0.2, 0.9, 1800));
    tom({ quando: 0.76, f: 110, ate: 55, dur: 0.9, ganho: 0.2, tipo: 'triangle' });
  },
  chefe() {
    if (!pronto()) return;
    tom({ f: 82, ate: 41, dur: 0.9, ganho: 0.35, tipo: 'sawtooth' });
    bumbo(0, 0.6); bumbo(0.32, 0.5);
    pluck(-3, 0.02, 0.18, 1.2, 900); pluck(-2, 0.32, 0.16, 1.2, 900);
  },
  erro() { if (!pronto()) return; tom({ f: 220, ate: 160, dur: 0.12, ganho: 0.1, tipo: 'square' }); },
};

export function vibrar(ms) {
  try { if (navigator.vibrate) navigator.vibrate(ms); } catch { /* sem suporte */ }
}
