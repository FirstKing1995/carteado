// Regras puras do Carteado: baralho, sorteio com semente, avaliação de mãos e pontuação.
// Sem DOM: roda no navegador e no Node (testes e simulador).

export const NAIPES = ['copas', 'ouros', 'espadas', 'paus'];
export const SIMBOLO = { copas: '♥', ouros: '♦', espadas: '♠', paus: '♣' };
export const NOME_VALOR = { 11: 'J', 12: 'Q', 13: 'K', 14: 'A' };

export function rotulo(v) { return NOME_VALOR[v] || String(v); }
export function ehFigura(v) { return v >= 11 && v <= 13; }

// Pontos que cada carta soma quando pontua.
export function pontosCarta(v) {
  if (v === 14) return 11;
  if (v >= 11) return 10;
  return v;
}

// ---------- Sorteio com semente (mulberry32) ----------
export function hashSemente(texto) {
  let h = 1779033703 ^ texto.length;
  for (let i = 0; i < texto.length; i++) {
    h = Math.imul(h ^ texto.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  return (h >>> 0) || 1;
}

// Avança o estado do sorteio guardado em obj.rng e devolve um número entre 0 e 1.
export function sortear(obj) {
  let t = (obj.rng = (obj.rng + 0x6D2B79F5) >>> 0);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
export function inteiro(obj, n) { return Math.floor(sortear(obj) * n); }
export function escolher(obj, lista) { return lista[inteiro(obj, lista.length)]; }
export function embaralhar(obj, lista) {
  const a = lista.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = inteiro(obj, i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function novaSemente(obj) {
  const letras = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let s = '';
  for (let i = 0; i < 7; i++) s += letras[inteiro(obj, letras.length)];
  return s;
}

// ---------- Baralho ----------
export function baralhoInicial() {
  const cartas = [];
  let uid = 1;
  for (const naipe of NAIPES) {
    for (let v = 2; v <= 14; v++) cartas.push({ uid: uid++, v, naipe, bonus: 0 });
  }
  return cartas;
}

// ---------- Mãos ----------
// Valores próprios do Carteado (pontos base x multiplicador base) e quanto sobem por nível.
export const MAOS = {
  carta_alta:     { nome: 'Carta alta',          pts: 5,   mult: 1, sobe: [10, 1], ordem: 0 },
  par:            { nome: 'Par',                 pts: 12,  mult: 2, sobe: [15, 1], ordem: 1 },
  dois_pares:     { nome: 'Dois pares',          pts: 22,  mult: 2, sobe: [20, 1], ordem: 2 },
  trinca:         { nome: 'Trinca',              pts: 30,  mult: 3, sobe: [20, 2], ordem: 3 },
  sequencia:      { nome: 'Sequência',           pts: 35,  mult: 4, sobe: [30, 2], ordem: 4 },
  naipe:          { nome: 'Naipe',               pts: 38,  mult: 4, sobe: [25, 2], ordem: 5 },
  full:           { nome: 'Full house',          pts: 45,  mult: 4, sobe: [25, 2], ordem: 6 },
  quadra:         { nome: 'Quadra',              pts: 70,  mult: 6, sobe: [30, 3], ordem: 7 },
  seq_naipe:      { nome: 'Sequência de naipe',  pts: 110, mult: 8, sobe: [40, 4], ordem: 8 },
};
export const TIPOS_MAO = Object.keys(MAOS);

export function baseDaMao(tipo, nivel) {
  const m = MAOS[tipo];
  const n = Math.max(1, nivel || 1) - 1;
  return { pts: m.pts + m.sobe[0] * n, mult: m.mult + m.sobe[1] * n };
}

function ehSequencia(valores) {
  if (valores.length !== 5) return false;
  const u = [...new Set(valores)].sort((a, b) => a - b);
  if (u.length !== 5) return false;
  if (u[4] - u[0] === 4) return true;
  // Ás baixo: A-2-3-4-5
  return u.join(',') === '2,3,4,5,14';
}

// Avalia as cartas jogadas (1 a 5). Devolve o tipo, as cartas que pontuam e o que a mão contém.
export function avaliar(cartas) {
  if (!cartas.length) return null;
  const porValor = new Map();
  for (const c of cartas) {
    if (!porValor.has(c.v)) porValor.set(c.v, []);
    porValor.get(c.v).push(c);
  }
  const grupos = [...porValor.values()].sort((a, b) => b.length - a.length || b[0].v - a[0].v);
  const tam = grupos.map(g => g.length);
  const naipe = cartas.length === 5 && cartas.every(c => c.naipe === cartas[0].naipe);
  const seq = ehSequencia(cartas.map(c => c.v));

  let tipo, pontuam;
  if (seq && naipe) { tipo = 'seq_naipe'; pontuam = cartas; }
  else if (tam[0] === 4) { tipo = 'quadra'; pontuam = grupos[0]; }
  else if (tam[0] === 3 && tam[1] === 2) { tipo = 'full'; pontuam = cartas; }
  else if (naipe) { tipo = 'naipe'; pontuam = cartas; }
  else if (seq) { tipo = 'sequencia'; pontuam = cartas; }
  else if (tam[0] === 3) { tipo = 'trinca'; pontuam = grupos[0]; }
  else if (tam[0] === 2 && tam[1] === 2) { tipo = 'dois_pares'; pontuam = [...grupos[0], ...grupos[1]]; }
  else if (tam[0] === 2) { tipo = 'par'; pontuam = grupos[0]; }
  else {
    tipo = 'carta_alta';
    const maior = cartas.reduce((a, b) => (b.v > a.v ? b : a));
    pontuam = [maior];
  }

  const contem = {
    par: tam[0] >= 2,
    dois_pares: (tam[0] >= 2 && tam[1] >= 2),
    trinca: tam[0] >= 3,
    sequencia: seq,
    naipe,
  };
  // Mantém a ordem em que as cartas foram jogadas (da esquerda para a direita).
  const ids = new Set(pontuam.map(c => c.uid));
  return { tipo, pontuam: cartas.filter(c => ids.has(c.uid)), contem };
}

// Mão mais jogada da partida (empate fica com a de maior ordem).
export function maoMaisUsada(usos) {
  let melhor = null, n = 0;
  for (const t of TIPOS_MAO) {
    const u = (usos && usos[t]) || 0;
    if (u > 0 && u >= n) { melhor = t; n = u; }
  }
  return melhor;
}
