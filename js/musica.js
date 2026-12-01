// Música de fundo do Carteado, gerada na hora (nunca repete igual e não depende de licença de terceiros).
// Regional de choro/bossa de boteco: violão de 7 cordas no baixo, violão na levada, pandeiro baixinho
// e cavaquinho solando de vez em quando. Clima "calma" (sol maior) e "chefe" (mi menor, mais tenso).

const BPM = 94;
const PASSO = 60 / BPM / 4; // semicolcheia

const TIPOS = {
  '6': [0, 4, 7, 9], maj7: [0, 4, 7, 11], '7': [0, 4, 7, 10], m7: [0, 3, 7, 10],
  m6: [0, 3, 7, 9], dim7: [0, 3, 6, 9], m7b5: [0, 3, 6, 10],
};
// [classe de altura (dó = 0), tipo], um acorde por compasso
const PROGRESSOES = {
  calma: [
    [[7, '6'], [4, '7'], [9, 'm7'], [2, '7'], [7, '6'], [4, '7'], [9, 'm7'], [2, '7']],
    [[7, '6'], [7, '7'], [0, '6'], [0, 'm6'], [7, '6'], [4, '7'], [9, '7'], [2, '7']],
    [[7, 'maj7'], [11, 'm7'], [10, 'dim7'], [9, 'm7'], [2, '7'], [7, '6'], [9, 'm7'], [2, '7']],
  ],
  chefe: [
    [[4, 'm6'], [11, '7'], [4, 'm6'], [4, '7'], [9, 'm6'], [4, 'm6'], [6, 'm7b5'], [11, '7']],
    [[4, 'm7'], [0, '7'], [11, '7'], [4, 'm6'], [9, 'm7'], [2, '7'], [0, 'maj7'], [11, '7']],
  ],
};
const ESCALAS = { calma: [7, 9, 11, 0, 2, 4, 6], chefe: [4, 6, 7, 9, 11, 0, 3] };
const LEVADAS = [
  [[0, 0.9], [3, 0.6], [6, 0.7], [10, 0.6], [12, 0.8]],
  [[2, 0.7], [4, 0.6], [7, 0.8], [10, 0.6], [14, 0.7]],
  [[0, 0.9], [4, 0.6], [8, 0.8], [11, 0.6], [14, 0.7]],
];
const RITMOS_MELODIA = [
  [0, 2, 3, 6, 8, 10, 12],
  [0, 1, 2, 3, 4, 6, 8, 12, 14],
  [2, 4, 7, 10, 12],
  [0, 3, 6, 8, 9, 10, 11, 12, 14],
];

const hz = (midi) => 440 * Math.pow(2, (midi - 69) / 12);
const sorte = (p) => Math.random() < p;
const um = (lista) => lista[Math.floor(Math.random() * lista.length)];

// Corda dedilhada (Karplus-Strong), com cache por contexto
function fabricaCorda(ctx) {
  const cache = new Map();
  return (f, dur, brilho) => {
    const chave = `${Math.round(f * 10)}|${dur}|${brilho}`;
    if (cache.has(chave)) return cache.get(chave);
    const sr = ctx.sampleRate;
    const n = Math.floor(sr * dur);
    const buf = ctx.createBuffer(1, n, sr);
    const d = buf.getChannelData(0);
    const p = Math.max(2, Math.round(sr / f));
    const linha = new Float32Array(p);
    for (let i = 0; i < p; i++) linha[i] = Math.random() * 2 - 1;
    const perda = 0.997 - (1 - brilho) * 0.005;
    for (let i = 0; i < n; i++) {
      const k = i % p;
      const v = linha[k];
      d[i] = v;
      linha[k] = perda * 0.5 * (v + linha[(k + 1) % p]);
    }
    // ataque suave tira o "clique" e deixa com cara de nylon
    for (let i = 0; i < Math.min(n, 64); i++) d[i] *= i / 64;
    cache.set(chave, buf);
    return buf;
  };
}

// Sala pequena: resposta ao impulso feita de ruído que decai
function sala(ctx) {
  const sr = ctx.sampleRate;
  const n = Math.floor(sr * 1.3);
  const ir = ctx.createBuffer(2, n, sr);
  for (let c = 0; c < 2; c++) {
    const d = ir.getChannelData(c);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 3.2);
  }
  const conv = ctx.createConvolver();
  conv.buffer = ir;
  return conv;
}

// Monta o regional ligado a um destino. Serve para tocar ao vivo e para gravar amostra (OfflineAudioContext).
export function criarRegional(ctx, destino) {
  const corda = fabricaCorda(ctx);
  const bus = ctx.createGain();
  bus.gain.value = 0.9;
  const quente = ctx.createBiquadFilter();
  quente.type = 'lowpass';
  quente.frequency.value = 4200;
  const seco = ctx.createGain(); seco.gain.value = 0.85;
  const molhado = ctx.createGain(); molhado.gain.value = 0.22;
  const rev = sala(ctx);
  bus.connect(quente);
  quente.connect(seco).connect(destino);
  quente.connect(rev).connect(molhado).connect(destino);
  // Percussão fica fora do filtro que esquenta as cordas, senão as platinelas somem
  const perc = ctx.createGain();
  perc.gain.value = 0.8;
  perc.connect(seco);
  perc.connect(rev);

  let ruidoBuf = null;
  const ruido = () => {
    if (ruidoBuf) return ruidoBuf;
    ruidoBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = ruidoBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return ruidoBuf;
  };

  function nota(midi, t, ganho, dur, brilho, pan = 0) {
    const src = ctx.createBufferSource();
    src.buffer = corda(hz(midi), dur, brilho);
    const g = ctx.createGain();
    g.gain.value = ganho;
    src.connect(g);
    if (ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = pan; g.connect(p).connect(bus); }
    else g.connect(bus);
    src.start(t);
  }

  function pandeiro(t, tipo) {
    if (tipo === 'grave') {
      const o = ctx.createOscillator();
      o.frequency.setValueAtTime(150, t);
      o.frequency.exponentialRampToValueAtTime(70, t + 0.12);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.11, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
      o.connect(g).connect(perc);
      o.start(t); o.stop(t + 0.18);
    }
    const src = ctx.createBufferSource();
    src.buffer = ruido();
    const f = ctx.createBiquadFilter();
    f.type = 'highpass';
    f.frequency.value = tipo === 'acento' ? 6500 : 8000;
    const g = ctx.createGain();
    const v = tipo === 'acento' ? 0.07 : tipo === 'grave' ? 0.035 : 0.022;
    const d = tipo === 'acento' ? 0.11 : 0.06;
    g.gain.setValueAtTime(v, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + d);
    const p = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
    if (p) { p.pan.value = 0.35; src.connect(f).connect(g).connect(p).connect(perc); }
    else src.connect(f).connect(g).connect(perc);
    src.start(t, Math.random() * 0.8, d + 0.02);
  }

  const st = {
    clima: 'calma', proximo: 'calma', prog: PROGRESSOES.calma[0], compasso: 0, passo: 0,
    tempo: ctx.currentTime + 0.1, melodiaLigada: false, pandeiroLigado: true, ultimaNota: 79, ritmo: RITMOS_MELODIA[0], levada: LEVADAS[0],
  };

  function novoCompasso() {
    if (st.compasso % 8 === 0) {
      // Fim de volta: troca de clima só aqui, para a mudança soar natural
      st.clima = st.proximo;
      st.prog = um(PROGRESSOES[st.clima]);
      st.melodiaLigada = st.compasso > 0 && sorte(st.clima === 'chefe' ? 0.45 : 0.6);
      st.pandeiroLigado = sorte(0.8);
    }
    st.levada = um(LEVADAS);
    st.ritmo = um(RITMOS_MELODIA);
  }

  function tocarPasso(t) {
    const [raiz, tipo] = st.prog[st.compasso % 8];
    const [raizSeg] = st.prog[(st.compasso + 1) % 8];
    const tons = TIPOS[tipo].map((i) => (raiz + i) % 12);
    const p = st.passo;
    const humano = () => (Math.random() - 0.5) * 0.012;

    // Baixo do 7 cordas: tônica, quinta e nota de passagem para o próximo acorde
    const baixo = (pc) => 40 + ((pc - 4 + 12) % 12);
    if (p === 0) nota(baixo(raiz), t + humano(), 0.42, 1.4, 0.3, -0.1);
    if (p === 8) nota(baixo((raiz + 7) % 12), t + humano(), 0.34, 1.2, 0.3, -0.1);
    if (p === 14 && sorte(0.65)) nota(baixo(raizSeg) + (sorte(0.5) ? -1 : 1), t + humano(), 0.28, 0.5, 0.3, -0.1);

    // Levada do violão: acorde arpejado rapidinho, na região média
    const hit = st.levada.find(([s]) => s === p);
    if (hit) {
      const voz = tons.map((pc) => 55 + ((pc - 7 + 12) % 12)).sort((a, b) => a - b);
      voz.forEach((m, i) => nota(m, t + i * 0.011 + humano(), 0.075 * hit[1], 0.55, 0.38, 0.15));
    }

    // Pandeiro: tum-ti-ti-tá em cada tempo
    if (st.pandeiroLigado) {
      const k = p % 4;
      pandeiro(t + humano(), k === 0 ? (p % 8 === 0 ? 'grave' : 'fraco') : k === 3 ? 'acento' : 'fraco');
    }

    // Cavaquinho: frase com notas do acorde nos tempos fortes e da escala no meio
    if (st.melodiaLigada && st.ritmo.includes(p) && !(st.compasso % 8 === 7 && p > 8)) {
      const escala = ESCALAS[st.clima];
      const forte = p % 4 === 0;
      const candidatos = [];
      for (let m = 72; m <= 88; m++) {
        const pc = m % 12;
        if (forte ? tons.includes(pc) : escala.includes(pc)) candidatos.push(m);
      }
      candidatos.sort((a, b) => Math.abs(a - st.ultimaNota) - Math.abs(b - st.ultimaNota));
      const m = um(candidatos.slice(0, 3));
      st.ultimaNota = m;
      nota(m, t + humano(), forte ? 0.2 : 0.15, 0.9, 0.6, 0.25);
    }
  }

  return {
    estado: st,
    // Agenda tudo até "ate" (segundos no relógio do contexto)
    agendar(ate) {
      if (st.tempo < ctx.currentTime) st.tempo = ctx.currentTime + 0.05;
      while (st.tempo < ate) {
        if (st.passo === 0) novoCompasso();
        tocarPasso(st.tempo);
        st.tempo += PASSO;
        st.passo = (st.passo + 1) % 16;
        if (st.passo === 0) st.compasso++;
      }
    },
    clima(c) { if (PROGRESSOES[c]) st.proximo = c; },
  };
}

// ---------- Ao vivo ----------
let regional = null;
let timer = null;
let ligada = true;
let volume = 0.4;
let abafada = false;
let nucleoFn = null;
let climaPedido = 'calma';
let interagiu = false;

function ganhoAlvo() { return ligada && !document.hidden ? volume * (abafada ? 0.35 : 1) : 0; }

function aplicarGanho() {
  if (!regional) return;
  const n = nucleoFn && nucleoFn();
  if (!n) return;
  const g = n.saidaMusica.gain;
  g.cancelScheduledValues(n.ctx.currentTime);
  g.setTargetAtTime(ganhoAlvo(), n.ctx.currentTime, 0.25);
}

function iniciar() {
  const n = nucleoFn && nucleoFn();
  if (!n || timer) return;
  if (!regional) { regional = criarRegional(n.ctx, n.saidaMusica); regional.estado.clima = regional.estado.proximo = climaPedido; regional.estado.prog = PROGRESSOES[climaPedido][0]; }
  timer = setInterval(() => regional.agendar(n.ctx.currentTime + 0.4), 120);
  aplicarGanho();
}

function parar() {
  clearInterval(timer);
  timer = null;
  aplicarGanho();
}

export const musica = {
  ligar(nucleo) {
    nucleoFn = nucleo;
    // Só começa depois do primeiro toque (regra dos navegadores de celular)
    const comecar = () => { interagiu = true; if (ligada) iniciar(); };
    document.addEventListener('pointerdown', comecar, { once: true });
    document.addEventListener('visibilitychange', () => {
      // Aba ou app em segundo plano: para de agendar, para não gastar bateria
      if (document.hidden) parar(); else if (ligada && regional) iniciar();
    });
  },
  configurar({ ligada: l, volume: v }) {
    if (l !== undefined) ligada = l;
    if (v !== undefined) volume = v;
    if (ligada && interagiu) iniciar();
    if (!ligada) parar();
    aplicarGanho();
  },
  clima(c) { climaPedido = c; if (regional) regional.clima(c); },
  abafar(sim) { abafada = sim; aplicarGanho(); },
  tocarAgora() { if (ligada) iniciar(); },
};
