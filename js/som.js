// Sons do Carteado, todos sintetizados aqui (sem arquivo de áudio, sem licença de terceiros).
// Timbres de boteco: corda dedilhada de cavaquinho (Karplus-Strong), pandeiro, tilintar de copo americano e baralho.

let ctx = null;
let saida = null; // efeitos
let saidaMusica = null; // música, com volume próprio
let mestre = null;
let volume = 0.7;
let ligado = true;
const cacheCorda = new Map();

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
  return c ? { ctx: c, saidaMusica, corda, ruido } : null;
}

// Celular só libera áudio depois de um toque: o primeiro toque na tela acorda o contexto.
document.addEventListener('pointerdown', () => abrir(), { once: true });

const freq = (semitom) => 440 * Math.pow(2, (semitom - 9) / 12); // 0 = dó central

// ---------- Corda dedilhada (Karplus-Strong) ----------
function corda(f, dur = 1.1, brilho = 0.5) {
  const chave = `${Math.round(f)}|${dur}|${brilho}`;
  if (cacheCorda.has(chave)) return cacheCorda.get(chave);
  const sr = ctx.sampleRate;
  const n = Math.floor(sr * dur);
  const buf = ctx.createBuffer(1, n, sr);
  const d = buf.getChannelData(0);
  const p = Math.max(2, Math.round(sr / f));
  const linha = new Float32Array(p);
  for (let i = 0; i < p; i++) linha[i] = Math.random() * 2 - 1;
  // Média de vizinhos com perda: quanto menor o brilho, mais rápido os agudos morrem.
  const perda = 0.996 - (1 - brilho) * 0.004;
  for (let i = 0; i < n; i++) {
    const k = i % p;
    const v = linha[k];
    d[i] = v * 0.8;
    linha[k] = perda * 0.5 * (v + linha[(k + 1) % p]);
  }
  cacheCorda.set(chave, buf);
  return buf;
}

function tocarBuffer(buf, quando = 0, ganho = 0.5, pan = 0) {
  const t = ctx.currentTime + quando;
  const src = ctx.createBufferSource();
  src.buffer = buf;
  const g = ctx.createGain();
  g.gain.value = ganho;
  let no = src.connect(g);
  if (ctx.createStereoPanner) { const pn = ctx.createStereoPanner(); pn.pan.value = pan; no = g.connect(pn); no.connect(saida); }
  else g.connect(saida);
  src.start(t);
}

function dedilhar(semitom, quando = 0, ganho = 0.45, dur = 1.1) {
  tocarBuffer(corda(freq(semitom), dur, 0.55), quando, ganho, (Math.random() - 0.5) * 0.4);
}

// ---------- Ruído (baralho e pandeiro) ----------
let bufRuido = null;
function ruido() {
  if (bufRuido) return bufRuido;
  const n = ctx.sampleRate;
  bufRuido = ctx.createBuffer(1, n, ctx.sampleRate);
  const d = bufRuido.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
  return bufRuido;
}

function estalo({ quando = 0, dur = 0.05, f = 2500, q = 1.2, ganho = 0.35, tipo = 'bandpass' }) {
  const t = ctx.currentTime + quando;
  const src = ctx.createBufferSource();
  src.buffer = ruido();
  const fil = ctx.createBiquadFilter();
  fil.type = tipo; fil.frequency.value = f; fil.Q.value = q;
  const g = ctx.createGain();
  g.gain.setValueAtTime(ganho, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  src.connect(fil).connect(g).connect(saida);
  src.start(t, Math.random() * 0.5, dur + 0.02);
}

function tom({ quando = 0, f = 800, dur = 0.08, ganho = 0.2, tipo = 'sine', ate = null }) {
  const t = ctx.currentTime + quando;
  const o = ctx.createOscillator();
  o.type = tipo;
  o.frequency.setValueAtTime(f, t);
  if (ate) o.frequency.exponentialRampToValueAtTime(ate, t + dur);
  const g = ctx.createGain();
  g.gain.setValueAtTime(ganho, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g).connect(saida);
  o.start(t); o.stop(t + dur + 0.02);
}

// Copo americano: parciais inarmônicas agudas que somem rápido.
function copo(quando = 0, ganho = 0.16, base = 2600) {
  for (const [r, a, d] of [[1, 1, 0.5], [2.32, 0.6, 0.35], [3.86, 0.35, 0.22], [5.4, 0.2, 0.14]]) {
    tom({ quando, f: base * r, dur: d, ganho: ganho * a });
  }
}

// Pandeiro: tapa grave + platinelas.
function pandeiro(quando = 0, ganho = 0.3) {
  tom({ quando, f: 190, ate: 90, dur: 0.12, ganho: ganho * 0.9 });
  estalo({ quando, dur: 0.18, f: 7000, q: 0.8, ganho: ganho * 0.7, tipo: 'highpass' });
  estalo({ quando: quando + 0.035, dur: 0.12, f: 9000, q: 0.8, ganho: ganho * 0.4, tipo: 'highpass' });
}

// Escala maior com a sexta (bem de choro): sobe a cada carta que pontua.
const ESCALA = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24];

export const som = {
  toque() { if (!pronto()) return; tom({ f: 520, dur: 0.05, ganho: 0.07, tipo: 'triangle' }); },
  carta(marcou = true) {
    if (!pronto()) return;
    estalo({ dur: 0.045, f: marcou ? 3200 : 2200, q: 1.5, ganho: 0.3 });
    tom({ f: marcou ? 300 : 220, dur: 0.04, ganho: 0.08, tipo: 'triangle' });
  },
  embaralhar(n = 5) {
    if (!pronto()) return;
    for (let i = 0; i < n; i++) estalo({ quando: i * 0.045, dur: 0.04, f: 2200 + Math.random() * 1600, q: 1.2, ganho: 0.25 });
  },
  pontoCarta(i) {
    if (!pronto()) return;
    estalo({ dur: 0.03, f: 3000, q: 2, ganho: 0.18 });
    dedilhar(12 + ESCALA[Math.min(i, ESCALA.length - 1)], 0, 0.42, 0.9);
  },
  maisPontos() { if (!pronto()) return; dedilhar(7, 0, 0.3, 0.6); estalo({ dur: 0.05, f: 1800, q: 2, ganho: 0.15 }); },
  maisMult() { if (!pronto()) return; pandeiro(0, 0.32); },
  vezesMult() { if (!pronto()) return; pandeiro(0, 0.38); copo(0.03, 0.18, 2400); copo(0.09, 0.14, 2900); },
  total(grande = false) {
    if (!pronto()) return;
    // Rasqueado de cavaquinho em ré maior (ré, fá#, lá, ré)
    [2, 6, 9, 14].forEach((s, i) => dedilhar(s + 12, i * 0.025, 0.4, 1.2));
    tom({ f: 110, ate: 70, dur: 0.25, ganho: 0.25 });
    if (grande) [2, 6, 9, 14].forEach((s, i) => dedilhar(s + 24, 0.18 + i * 0.025, 0.3, 1.2));
  },
  contagem() { if (!pronto()) return; tom({ f: 1500 + Math.random() * 200, dur: 0.025, ganho: 0.035, tipo: 'square' }); },
  moeda() { if (!pronto()) return; copo(0, 0.2, 2800); copo(0.07, 0.15, 3300); },
  comprar() { if (!pronto()) return; copo(0, 0.18, 2600); dedilhar(19, 0.02, 0.3, 0.7); dedilhar(24, 0.09, 0.3, 0.8); },
  vender() { if (!pronto()) return; copo(0, 0.15, 3000); dedilhar(12, 0.03, 0.28, 0.6); },
  rodadaGanha() {
    if (!pronto()) return;
    // Final de choro: 5-6-1 com rasqueado
    [[19, 0], [21, 0.12], [24, 0.24]].forEach(([s, q]) => dedilhar(s, q, 0.42, 1.2));
    [7, 11, 14, 19].forEach((s, i) => dedilhar(s, 0.42 + i * 0.03, 0.38, 1.6));
    pandeiro(0.42, 0.35); copo(0.5, 0.15, 2700);
  },
  partidaGanha() {
    if (!pronto()) return;
    [12, 16, 19, 24, 28, 31].forEach((s, i) => dedilhar(s, i * 0.09, 0.4, 1.4));
    [0, 4, 7, 12].forEach((s, i) => dedilhar(s + 12, 0.6 + i * 0.03, 0.4, 2));
    pandeiro(0.6, 0.4); copo(0.7, 0.18, 2600); copo(0.8, 0.15, 3100);
  },
  derrota() {
    if (!pronto()) return;
    [[16, 0], [15, 0.22], [14, 0.44], [9, 0.7]].forEach(([s, q]) => dedilhar(s, q, 0.38, 1.4));
  },
  chefe() { if (!pronto()) return; tom({ f: 98, ate: 55, dur: 0.5, ganho: 0.3 }); pandeiro(0, 0.25); pandeiro(0.3, 0.3); },
  erro() { if (!pronto()) return; tom({ f: 180, ate: 140, dur: 0.12, ganho: 0.12, tipo: 'triangle' }); },
};

export function vibrar(ms) {
  try { if (navigator.vibrate) navigator.vibrate(ms); } catch { /* sem suporte */ }
}
