// Música de fundo do Carteado, gerada na hora (nunca repete igual e não depende de licença de terceiros).
// Loop eletrônico hipnótico: pad de sintetizador respirando, baixo andando em oitavas, arpejo com eco
// e batida leve. Clima "calma" (lá menor) e "chefe" (mi frígio, mais escuro e com bumbo reto).

const PASSOS = 16; // semicolcheias por compasso
const TIPOS = { m9: [0, 3, 7, 10, 14], maj7: [0, 4, 7, 11], maj9: [0, 4, 7, 11, 14], m7: [0, 3, 7, 10], sus: [0, 5, 7, 10], m: [0, 3, 7], maj: [0, 4, 7] };
// [nota MIDI da fundamental, tipo], um acorde por compasso
const PROGRESSOES = {
  calma: [
    [[45, 'm9'], [41, 'maj7'], [48, 'maj9'], [43, 'sus']],
    [[45, 'm9'], [50, 'm7'], [41, 'maj9'], [40, 'sus']],
    [[45, 'm7'], [43, 'maj'], [41, 'maj7'], [43, 'sus']],
  ],
  chefe: [
    [[40, 'm'], [41, 'maj'], [40, 'm'], [38, 'm7']],
    [[40, 'm7'], [41, 'maj7'], [43, 'maj'], [41, 'maj']],
  ],
};
const BPM = { calma: 96, chefe: 88 };
const ARPEJOS = [
  [0, 1, 2, 3, 2, 1, 0, 1, 2, 3, 4, 3, 2, 1, 2, 3],
  [0, 2, 1, 3, 2, 4, 3, 1, 0, 2, 1, 3, 2, 4, 3, 2],
  [0, -1, 1, -1, 2, -1, 3, 2, 0, -1, 1, -1, 2, 3, 4, -1],
];
// baixo: [passo, oitava acima?]
const BAIXOS = {
  calma: [[[0, 0], [3, 1], [6, 0], [8, 1], [10, 0], [12, 1], [14, 0]], [[0, 0], [4, 1], [6, 0], [8, 0], [11, 1], [14, 1]]],
  chefe: [[[0, 0], [2, 0], [4, 0], [6, 1], [8, 0], [10, 0], [12, 0], [14, 1]]],
};

const hz = (midi) => 440 * Math.pow(2, (midi - 69) / 12);
const sorte = (p) => Math.random() < p;
const um = (lista) => lista[Math.floor(Math.random() * lista.length)];

export function criarRegional(ctx, destino) {
  // Cadeia: tudo passa por um passa-baixa que "respira"; o arpejo manda uma parte para o eco.
  const filtro = ctx.createBiquadFilter();
  filtro.type = 'lowpass'; filtro.frequency.value = 2600; filtro.Q.value = 0.7;
  filtro.connect(destino);
  const lfo = ctx.createOscillator(); lfo.frequency.value = 0.05;
  const lfoG = ctx.createGain(); lfoG.gain.value = 900;
  lfo.connect(lfoG).connect(filtro.frequency); lfo.start();

  const eco = ctx.createDelay(1.5);
  const ecoVolta = ctx.createGain(); ecoVolta.gain.value = 0.42;
  const ecoFil = ctx.createBiquadFilter(); ecoFil.type = 'lowpass'; ecoFil.frequency.value = 1800;
  eco.connect(ecoFil).connect(ecoVolta).connect(eco);
  ecoFil.connect(filtro);

  const bateria = ctx.createGain(); bateria.gain.value = 0.9; bateria.connect(destino);

  const n = ctx.sampleRate;
  const bufRuido = ctx.createBuffer(1, n, n);
  const dr = bufRuido.getChannelData(0);
  for (let i = 0; i < n; i++) dr[i] = Math.random() * 2 - 1;

  const st = {
    clima: 'calma', proximo: 'calma', compasso: 0, passo: 0, tempo: 0,
    prog: PROGRESSOES.calma[0], arpejo: ARPEJOS[0], baixo: BAIXOS.calma[0],
    arpejoLigado: true, bateriaLigada: true, padLigado: true,
  };
  const passoSeg = () => 60 / BPM[st.clima] / 4;
  eco.delayTime.value = passoSeg() * 3;

  function env(g, t, ataque, pico, dur) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(pico, t + ataque);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  }

  function pad(notas, t, dur) {
    for (const m of notas) {
      const g = ctx.createGain();
      env(g, t, dur * 0.35, 0.03, dur + 0.4);
      for (const des of [-9, 9]) {
        const o = ctx.createOscillator(); o.type = 'sawtooth';
        o.frequency.value = hz(m); o.detune.value = des;
        o.connect(g); o.start(t); o.stop(t + dur + 0.5);
      }
      g.connect(filtro);
    }
  }

  function baixo(m, t, dur, sujo) {
    const g = ctx.createGain();
    env(g, t, 0.01, sujo ? 0.2 : 0.24, dur);
    const o = ctx.createOscillator(); o.type = sujo ? 'sawtooth' : 'triangle'; o.frequency.value = hz(m);
    const s = ctx.createOscillator(); s.type = 'sine'; s.frequency.value = hz(m - 12);
    const sg = ctx.createGain(); sg.gain.value = 0.9;
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.setValueAtTime(sujo ? 1400 : 900, t); f.frequency.exponentialRampToValueAtTime(220, t + dur);
    o.connect(f).connect(g); s.connect(sg).connect(g);
    g.connect(destino);
    o.start(t); s.start(t); o.stop(t + dur + 0.05); s.stop(t + dur + 0.05);
  }

  function arp(m, t, ganho) {
    const g = ctx.createGain();
    env(g, t, 0.004, ganho, 0.22);
    const o = ctx.createOscillator(); o.type = 'square'; o.frequency.value = hz(m);
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = 4;
    f.frequency.setValueAtTime(3200, t); f.frequency.exponentialRampToValueAtTime(600, t + 0.18);
    o.connect(f).connect(g);
    g.connect(filtro); g.connect(eco);
    o.start(t); o.stop(t + 0.26);
  }

  function bumbo(t, ganho = 0.5) {
    const o = ctx.createOscillator(); const g = ctx.createGain();
    o.frequency.setValueAtTime(140, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.2);
    env(g, t, 0.003, ganho, 0.26);
    o.connect(g).connect(bateria); o.start(t); o.stop(t + 0.3);
  }
  function chimbal(t, ganho = 0.05, dur = 0.04) {
    const src = ctx.createBufferSource(); src.buffer = bufRuido;
    const f = ctx.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 8000;
    const g = ctx.createGain(); env(g, t, 0.002, ganho, dur);
    src.connect(f).connect(g).connect(bateria);
    src.start(t, Math.random() * 0.5, dur + 0.02);
  }
  function palma(t, ganho = 0.1) {
    for (const d of [0, 0.011, 0.022]) {
      const src = ctx.createBufferSource(); src.buffer = bufRuido;
      const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1300; f.Q.value = 1;
      const g = ctx.createGain(); env(g, t + d, 0.002, ganho, 0.09);
      src.connect(f).connect(g).connect(bateria); src.start(t + d, Math.random() * 0.5, 0.12);
    }
  }

  function acordeAtual() {
    const [raiz, tipo] = st.prog[st.compasso % st.prog.length];
    return { raiz, tons: TIPOS[tipo] };
  }

  function novoCompasso(t) {
    // A cada 8 compassos: troca clima pedido, progressão e quais camadas tocam (a música "respira")
    if (st.compasso % 8 === 0) {
      st.clima = st.proximo;
      st.prog = um(PROGRESSOES[st.clima]);
      st.arpejo = um(ARPEJOS);
      st.baixo = um(BAIXOS[st.clima]);
      eco.delayTime.setValueAtTime(passoSeg() * 3, t);
      st.arpejoLigado = st.compasso === 0 ? false : sorte(0.8);
      st.bateriaLigada = st.clima === 'chefe' || sorte(0.75);
    }
    if (st.padLigado) {
      const { raiz, tons } = acordeAtual();
      pad(tons.slice(0, 4).map((x) => raiz + 12 + x), t, passoSeg() * PASSOS);
    }
  }

  function tocarPasso(t) {
    const p = st.passo;
    const chefe = st.clima === 'chefe';
    const { raiz, tons } = acordeAtual();
    const hit = st.baixo.find(([s]) => s === p);
    if (hit) baixo(raiz + (hit[1] ? 12 : 0), t, passoSeg() * 1.8, chefe);
    if (st.arpejoLigado) {
      const i = st.arpejo[p];
      if (i >= 0) {
        const oit = Math.floor(i / tons.length);
        arp(raiz + 24 + tons[i % tons.length] + oit * 12, t, p % 4 === 0 ? 0.05 : 0.035);
      }
    }
    if (st.bateriaLigada) {
      if (chefe ? p % 4 === 0 : p === 0 || p === 10) bumbo(t, chefe ? 0.5 : 0.42);
      if (p === 4 || p === 12) palma(t, chefe ? 0.09 : 0.06);
      if (p % 4 === 2) chimbal(t, 0.05, 0.05);
      else if (p % 2 === 1 && sorte(0.5)) chimbal(t, 0.022);
    }
  }

  return {
    estado: st,
    // Agenda tudo até "ate" (segundos no relógio do contexto)
    agendar(ate) {
      if (st.tempo < ctx.currentTime) st.tempo = ctx.currentTime + 0.05;
      while (st.tempo < ate) {
        if (st.passo === 0) novoCompasso(st.tempo);
        tocarPasso(st.tempo);
        st.tempo += passoSeg();
        st.passo = (st.passo + 1) % PASSOS;
        if (st.passo === 0) st.compasso++;
      }
    },
    clima(c) { if (PROGRESSOES[c]) st.proximo = c; },
    // Começa já no clima pedido, sem esperar o fim do bloco de 8 compassos
    climaInicial(c) { if (PROGRESSOES[c]) { st.clima = st.proximo = c; st.prog = PROGRESSOES[c][0]; st.baixo = BAIXOS[c][0]; } },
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
  if (!regional) { regional = criarRegional(n.ctx, n.saidaMusica); regional.climaInicial(climaPedido); }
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
