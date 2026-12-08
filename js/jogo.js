// Fluxo da partida do Carteado. Estado 100% serializável (vai inteiro para o salvamento).
// Ações mudam o estado e devolvem uma mensagem opcional; quem chama redesenha a tela.
import {
  baralhoInicial, embaralhar, sortear, inteiro, escolher, hashSemente, novaSemente,
  avaliar, baseDaMao, pontosCarta, maoMaisUsada, MAOS, TIPOS_MAO,
} from './regras.js';
import { FREGUESES, IDS_FREGUESES, PETISCOS, IDS_PETISCOS, CHEFES, IDS_CHEFES } from './dados.js';
import { t } from './textos.js';

export const VERSAO_SAVE = 1;
export const MAX_FREGUESES = 5;
export const MAX_PETISCOS = 2;
const TAM_MAO = 8;
const JOGADAS = 4;
const DESCARTES = 3;
const PRECO_TROCA_CHEFE = 6;

const METAS = {
  normal: [200, 700, 1800, 4500, 10000, 19000, 33000, 48000],
  rapida: [200, 1000, 4000, 11000],
};
export const NOMES_RODADA = { get 0() { return t('rodadas')[0]; }, get 1() { return t('rodadas')[1]; }, get 2() { return t('rodadas')[2]; } };

// ---------- Criação ----------
export function novaPartida({ modo = 'normal', semente } = {}) {
  const tmp = { rng: (Date.now() ^ Math.floor(Math.random() * 1e9)) >>> 0 };
  if (!semente) semente = modo === 'diario' ? sementeDoDia() : novaSemente(tmp);
  semente = String(semente).toUpperCase();
  const metas = modo === 'rapida' ? METAS.rapida : METAS.normal;
  const est = {
    versao: VERSAO_SAVE,
    modo, semente, rng: hashSemente(semente),
    metas, nivelMax: metas.length,
    nivel: 1, rodadaIdx: 0, fase: 'escolha',
    dinheiro: 4,
    baralho: baralhoInicial(),
    fregueses: [], petiscos: [], proxUid: 1000,
    niveisMao: Object.fromEntries(TIPOS_MAO.map(t => [t, 1])),
    usosMao: Object.fromEntries(TIPOS_MAO.map(t => [t, 0])),
    chefe: null, trocaChefeUsada: false,
    rodada: null, loja: null, lojasSemFregues: 0,
    stats: { maiorJogada: 0, rodadasVencidas: 0, jogadas: 0 },
    resultado: null, log: [],
  };
  est.chefe = sortearChefe(est);
  return est;
}

export function sementeDoDia(d = new Date()) {
  const p = n => String(n).padStart(2, '0');
  return `DIA${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}`;
}

function sortearChefe(est, exceto) {
  const opcoes = IDS_CHEFES.filter(id => id !== exceto);
  return escolher(est, opcoes);
}

// ---------- Consultas ----------
export const temFregues = (est, id) => est.fregueses.some(f => f.id === id);
export const chefeAtivo = (est) =>
  est.rodadaIdx === 2 && est.chefe && !temFregues(est, 'benzedeira') ? est.chefe : null;

export function metaDaRodada(est, idx = est.rodadaIdx, nivel = est.nivel) {
  const base = est.metas[Math.min(nivel, est.metas.length) - 1];
  let fator = [1, 1.5, 2][idx];
  if (idx === 2 && est.chefe === 'dono_ponto' && !temFregues(est, 'benzedeira')) fator = 2.5;
  return Math.round(base * fator);
}

export function premioDaRodada(est, idx = est.rodadaIdx) {
  let p = [3, 4, 5][idx];
  if (idx === 2 && est.chefe === 'dono_ponto' && !temFregues(est, 'benzedeira')) p += 5;
  return p;
}

export function limiteJuros(est) { return temFregues(est, 'contadora') ? 8 : 5; }
export function jogadasPorRodada(est) { return JOGADAS + (temFregues(est, 'porteiro') ? 1 : 0); }
export function descartesPorRodada(est) { return DESCARTES + (temFregues(est, 'mecanico') ? 1 : 0); }
export function tamanhoMao(est) { return TAM_MAO - (chefeAtivo(est) === 'chuva' ? 1 : 0); }
export function maxCartasJogada(est) { return chefeAtivo(est) === 'vizinho' ? 4 : 5; }

function cartaPorUid(est, uid) { return est.baralho.find(c => c.uid === uid); }
export function cartasDaMao(est) { return est.rodada ? est.rodada.mao.map(u => cartaPorUid(est, u)) : []; }
export function cartasSelecionadas(est) {
  if (!est.rodada) return [];
  // Mantém a ordem em que aparecem na mão.
  return est.rodada.mao.filter(u => est.rodada.sel.includes(u)).map(u => cartaPorUid(est, u));
}

// ---------- Pontuação (prévia e jogada usam a mesma conta) ----------
export function calcularJogada(est, cartas) {
  const av = avaliar(cartas);
  if (!av) return null;
  const chefe = chefeAtivo(est);
  let pontuam = av.pontuam;
  if (chefe === 'fiscal') pontuam = pontuam.filter(c => c.naipe !== 'copas');

  const tipo = av.tipo;
  const base = baseDaMao(tipo, est.niveisMao[tipo]);
  let { pts, mult } = base;
  const passos = [{ fonte: t('msg.fonte_mao', { mao: MAOS[tipo].nome, n: est.niveisMao[tipo] }), pts, mult }];
  if (chefe === 'juiz' && tipo === maoMaisUsada(est.usosMao)) {
    mult = Math.max(1, Math.floor(mult / 2));
    passos.push({ fonte: t('msg.fonte_juiz'), mult: -(base.mult - mult) });
  }

  const ctx = {
    est, jogadas: cartas, av, tipo, pontuam,
    primeira: est.rodada ? est.rodada.feitas === 0 : true,
    anterior: est.rodada ? est.rodada.ultimaMao : null,
  };
  // sequencia: a mesma conta, passo a passo e na ordem real, para a tela animar
  const sequencia = [{ tipo: 'mao', pts, mult }];
  if (mult !== base.mult) sequencia.push({ tipo: 'chefe', mult: mult - base.mult });
  const aplicar = (r, fonte, fuid) => {
    if (!r) return;
    if (r.pts) pts += r.pts;
    if (r.mult) mult += r.mult;
    if (r.xmult) mult *= r.xmult;
    passos.push({ fonte, ...r });
    sequencia.push({ tipo: 'fregues', fuid, pts: r.pts || 0, mult: r.mult || 0, xmult: r.xmult || 0 });
  };

  for (const c of pontuam) {
    const v = pontosCarta(c.v) + (c.bonus || 0);
    pts += v;
    sequencia.push({ tipo: 'carta', uid: c.uid, pts: v });
    for (const f of est.fregueses) {
      const def = FREGUESES[f.id];
      if (def.porCarta) aplicar(def.porCarta(ctx, c, f), def.nome, f.uid);
    }
  }
  passos.splice(1, 0, { fonte: t('msg.fonte_cartas'), pts: pontuam.reduce((s, c) => s + pontosCarta(c.v) + (c.bonus || 0), 0) });
  for (const f of est.fregueses) {
    const def = FREGUESES[f.id];
    if (def.fim) aplicar(def.fim(ctx, f), def.nome, f.uid);
  }
  mult = Math.round(mult * 100) / 100;
  const total = Math.floor(pts * mult);
  return { tipo, nome: MAOS[tipo].nome, pts, mult, total, pontuam: pontuam.map(c => c.uid), passos, sequencia };
}

// ---------- Rodada ----------
export function iniciarRodada(est) {
  if (est.fase !== 'escolha') return;
  const pilha = embaralhar(est, est.baralho.map(c => c.uid));
  est.rodada = {
    meta: metaDaRodada(est), pontos: 0,
    jogadas: jogadasPorRodada(est), descartes: descartesPorRodada(est),
    pilha, mao: [], sel: [], feitas: 0, ultimaMao: null, ultimaJogada: null, saideiraUsada: false,
  };
  comprar(est);
  est.fase = 'rodada';
}

function comprar(est) {
  const r = est.rodada;
  while (r.mao.length < tamanhoMao(est) && r.pilha.length) r.mao.push(r.pilha.shift());
}

export function alternarSelecao(est, uid) {
  const r = est.rodada;
  if (!r || est.fase !== 'rodada') return;
  const i = r.sel.indexOf(uid);
  if (i >= 0) r.sel.splice(i, 1);
  else if (r.sel.length < maxCartasJogada(est)) r.sel.push(uid);
  else return t('msg.max_cartas', { n: maxCartasJogada(est) });
}

export function ordenarMao(est, por) {
  const r = est.rodada;
  if (!r) return;
  const ordemNaipe = { espadas: 0, copas: 1, paus: 2, ouros: 3 };
  r.mao.sort((a, b) => {
    const A = cartaPorUid(est, a), B = cartaPorUid(est, b);
    if (por === 'naipe') return ordemNaipe[A.naipe] - ordemNaipe[B.naipe] || B.v - A.v;
    return B.v - A.v || ordemNaipe[A.naipe] - ordemNaipe[B.naipe];
  });
  est.ordem = por;
}

export function jogar(est) {
  const r = est.rodada;
  if (!r || est.fase !== 'rodada' || !r.sel.length || r.jogadas <= 0) return;
  const cartas = cartasSelecionadas(est);
  const res = calcularJogada(est, cartas);
  if (chefeAtivo(est) === 'cobrador') est.dinheiro = Math.max(0, est.dinheiro - 1);

  r.pontos += res.total;
  r.jogadas -= 1;
  r.feitas += 1;
  r.ultimaMao = res.tipo;
  r.ultimaJogada = { ...res, sequencia: undefined };
  est.usosMao[res.tipo] += 1;
  est.stats.jogadas += 1;
  est.stats.maiorJogada = Math.max(est.stats.maiorJogada, res.total);

  r.mao = r.mao.filter(u => !r.sel.includes(u));
  r.sel = [];
  comprar(est);
  if (est.ordem) ordenarMao(est, est.ordem);

  if (r.pontos >= r.meta) return vencerRodada(est, res);
  if (r.jogadas <= 0) {
    const i = est.petiscos.findIndex(p => p.id === 'saideira');
    if (i >= 0 && !r.saideiraUsada) {
      est.petiscos.splice(i, 1);
      r.saideiraUsada = true;
      r.jogadas = 1;
      return t('msg.segunda_chance', { mao: res.nome, total: fmt(res.total) });
    }
    return perder(est);
  }
  return t('msg.pontos_mao', { mao: res.nome, total: fmt(res.total) });
}

export function descartar(est) {
  const r = est.rodada;
  if (!r || est.fase !== 'rodada' || !r.sel.length) return;
  if (r.descartes <= 0) return t('msg.sem_descartes');
  if (chefeAtivo(est) === 'sogra') {
    if (est.dinheiro < 1) return t('msg.avarenta_sem_dinheiro');
    est.dinheiro -= 1;
  }
  const cartas = cartasSelecionadas(est);
  r.descartes -= 1;
  r.mao = r.mao.filter(u => !r.sel.includes(u));
  r.sel = [];
  for (const f of est.fregueses) FREGUESES[f.id].aoDescartar?.(est, f, cartas);
  comprar(est);
  if (est.ordem) ordenarMao(est, est.ordem);
}

function vencerRodada(est, res) {
  const r = est.rodada;
  est.stats.rodadasVencidas += 1;
  for (const f of est.fregueses) FREGUESES[f.id].aoVencerRodada?.(est, f);

  const premio = premioDaRodada(est);
  const sobras = r.jogadas;
  const juros = Math.min(Math.floor(est.dinheiro / 5), limiteJuros(est));
  const extra = est.fregueses.reduce((s, f) => s + (FREGUESES[f.id].dinheiroFim || 0), 0);
  est.dinheiro += premio + sobras + juros + extra;
  est.ultimoPagamento = { premio, sobras, juros, extra, total: premio + sobras + juros + extra };

  const ultimaDoJogo = est.rodadaIdx === 2 && est.nivel >= est.nivelMax;
  est.rodada = null;
  if (ultimaDoJogo) {
    est.fase = 'fim';
    est.resultado = 'vitoria';
    return t('msg.venceu_partida', { mao: res.nome, total: fmt(res.total) });
  }
  abrirLoja(est);
  return t('msg.venceu_rodada', { mao: res.nome, total: fmt(res.total), valor: est.ultimoPagamento.total });
}

function perder(est) {
  est.fase = 'fim';
  est.resultado = 'derrota';
  return t('msg.perdeu');
}

// ---------- Escolha antes da rodada ----------
export function trocarChefe(est) {
  if (est.fase !== 'escolha' || est.trocaChefeUsada) return t('msg.ja_trocou_chefe');
  if (est.dinheiro < PRECO_TROCA_CHEFE) return t('msg.troca_chefe_custa', { valor: PRECO_TROCA_CHEFE });
  est.dinheiro -= PRECO_TROCA_CHEFE;
  est.trocaChefeUsada = true;
  const antigo = est.chefe;
  est.chefe = sortearChefe(est, antigo);
  return t('msg.chefe_trocado', { antigo: CHEFES[antigo].nome, novo: CHEFES[est.chefe].nome });
}
export { PRECO_TROCA_CHEFE };

// ---------- Loja ----------
function precoTroca(est) { return est.nivel <= 2 ? 3 : 5; }
export function precoTrocaLoja(est) { return est.loja ? est.loja.precoTroca : precoTroca(est); }

function freguesesDisponiveis(est) {
  const tenho = new Set(est.fregueses.map(f => f.id));
  return IDS_FREGUESES.filter(id => !tenho.has(id));
}

function sortearFregues(est, lista, excluir = []) {
  const opcoes = lista.filter(id => !excluir.includes(id));
  if (!opcoes.length) return null;
  // Raridade: comum 70%, incomum 25%, raro 5%.
  const x = sortear(est);
  const rar = x < 0.7 ? 'comum' : x < 0.95 ? 'incomum' : 'raro';
  const daRaridade = opcoes.filter(id => FREGUESES[id].raridade === rar);
  return escolher(est, daRaridade.length ? daRaridade : opcoes);
}

function sortearPetisco(est) {
  const x = sortear(est);
  if (x < 0.07) return 'saideira';
  if (x < 0.13) return 'rapadura';
  const comuns = IDS_PETISCOS.filter(id => !PETISCOS[id].especial);
  // Metade das vezes, puxa o petisco da mão que o jogador mais usa.
  const mais = maoMaisUsada(est.usosMao);
  if (mais && sortear(est) < 0.5) return comuns.find(id => PETISCOS[id].mao === mais);
  return escolher(est, comuns);
}

function gerarItens(est, garantir) {
  const itens = [];
  const disp = freguesesDisponiveis(est);
  const usados = [];
  for (let i = 0; i < 2; i++) {
    let id = null;
    if (i === 0 && garantir) id = freguesUtil(est, disp);
    if (!id) id = sortearFregues(est, disp, usados);
    if (id) { usados.push(id); itens.push({ tipo: 'fregues', id, preco: FREGUESES[id].preco, comprado: false, garantido: i === 0 && garantir }); }
  }
  for (let i = 0; i < 2; i++) {
    const id = sortearPetisco(est);
    itens.push({ tipo: 'petisco', id, preco: PETISCOS[id].preco, comprado: false });
  }
  return itens;
}

// Rede de proteção da sorte: um freguês que ajuda a mão que o jogador mais usa.
function freguesUtil(est, disp) {
  const mais = maoMaisUsada(est.usosMao);
  const casam = disp.filter(id => mais && FREGUESES[id].tags.includes(mais));
  const gerais = disp.filter(id => FREGUESES[id].tags.includes('geral') && (FREGUESES[id].fim || FREGUESES[id].porCarta));
  const lista = casam.length ? casam : gerais;
  return lista.length ? escolher(est, lista) : null;
}

function abrirLoja(est) {
  const garantir = est.lojasSemFregues >= 2;
  est.loja = { itens: gerarItens(est, garantir), precoTroca: precoTroca(est), vendidos: [], comprouFregues: false, garantiu: garantir };
  est.fase = 'loja';
}

export function comprarItem(est, i) {
  const it = est.loja?.itens[i];
  if (!it || it.comprado) return;
  if (est.dinheiro < it.preco) return t('msg.sem_dinheiro');
  if (it.tipo === 'fregues') {
    if (est.fregueses.length >= MAX_FREGUESES) return t('msg.curingas_cheio', { n: MAX_FREGUESES });
    est.fregueses.push({ id: it.id, uid: est.proxUid++, n: 0 });
    est.loja.comprouFregues = true;
  } else {
    if (est.petiscos.length >= MAX_PETISCOS) return t('msg.selos_cheio', { n: MAX_PETISCOS });
    est.petiscos.push({ id: it.id, uid: est.proxUid++ });
  }
  est.dinheiro -= it.preco;
  it.comprado = true;
}

export function trocarLoja(est) {
  if (!est.loja) return;
  if (est.dinheiro < est.loja.precoTroca) return t('msg.troca_loja_custa', { valor: est.loja.precoTroca });
  est.dinheiro -= est.loja.precoTroca;
  est.loja.precoTroca += 1;
  // Trocar a loja também conta para a rede de proteção.
  est.loja.itens = gerarItens(est, est.lojasSemFregues >= 1 && !est.loja.comprouFregues);
}

export function precoVenda(item) {
  const def = FREGUESES[item.id] || PETISCOS[item.id];
  return Math.max(1, Math.floor(def.preco / 2));
}

export function venderFregues(est, uid) {
  const i = est.fregueses.findIndex(f => f.uid === uid);
  if (i < 0 || est.fase !== 'loja') return;
  const [f] = est.fregueses.splice(i, 1);
  const valor = precoVenda(f);
  est.dinheiro += valor;
  for (const o of est.fregueses) FREGUESES[o.id].aoVenderOutro?.(est, o);
  est.loja.vendidos.push({ tipo: 'fregues', item: f, valor, pos: i });
  return t('msg.curinga_vendido', { nome: FREGUESES[f.id].nome, valor });
}

export function venderPetisco(est, uid) {
  const i = est.petiscos.findIndex(p => p.uid === uid);
  if (i < 0 || est.fase !== 'loja') return;
  const [p] = est.petiscos.splice(i, 1);
  const valor = precoVenda(p);
  est.dinheiro += valor;
  est.loja.vendidos.push({ tipo: 'petisco', item: p, valor, pos: i });
  return t('msg.selo_vendido', { nome: PETISCOS[p.id].nome, valor });
}

// Desfaz a última venda (devolve o dinheiro e o item no mesmo lugar).
export function desfazerVenda(est) {
  const v = est.loja?.vendidos.pop();
  if (!v) return;
  if (est.dinheiro < v.valor) { est.loja.vendidos.push(v); return t('msg.venda_gasta'); }
  est.dinheiro -= v.valor;
  if (v.tipo === 'fregues') {
    est.fregueses.splice(v.pos, 0, v.item);
    for (const o of est.fregueses) if (o !== v.item && FREGUESES[o.id].aoVenderOutro) o.n = Math.max(0, o.n - 3);
  } else est.petiscos.splice(v.pos, 0, v.item);
  return t('msg.venda_desfeita');
}

export function sairDaLoja(est) {
  if (est.fase !== 'loja') return;
  est.lojasSemFregues = est.loja.comprouFregues ? 0 : est.lojasSemFregues + 1;
  est.loja = null;
  if (est.rodadaIdx === 2) {
    est.nivel += 1;
    est.rodadaIdx = 0;
    est.chefe = sortearChefe(est);
  } else est.rodadaIdx += 1;
  est.fase = 'escolha';
}

// ---------- Petiscos ----------
export function usarPetisco(est, uid) {
  const i = est.petiscos.findIndex(p => p.uid === uid);
  if (i < 0) return;
  const p = est.petiscos[i];
  const def = PETISCOS[p.id];
  if (def.automatico) return t('msg.automatico', { nome: def.nome });
  let msg;
  if (def.mao) {
    const n = temFregues(est, 'cozinheiro') ? 2 : 1;
    est.niveisMao[def.mao] += n;
    msg = t('msg.mao_subiu', { mao: MAOS[def.mao].nome, n: est.niveisMao[def.mao] });
  } else if (p.id === 'rapadura') {
    const ganho = Math.min(est.dinheiro, 10);
    est.dinheiro += ganho;
    msg = t('msg.cofrinho', { valor: ganho });
  }
  est.petiscos.splice(i, 1);
  for (const f of est.fregueses) FREGUESES[f.id].aoUsarPetisco?.(est, f);
  return msg;
}

// ---------- Resumo para o histórico ----------
export function resumoPartida(est) {
  return {
    data: new Date().toISOString(),
    modo: est.modo, semente: est.semente,
    resultado: est.resultado,
    nivel: est.nivel, rodada: NOMES_RODADA[est.rodadaIdx],
    maiorJogada: est.stats.maiorJogada,
    maoMaisUsada: maoMaisUsada(est.usosMao),
    fregueses: est.fregueses.map(f => f.id),
  };
}

export function fmt(n) { return Math.floor(n).toLocaleString('pt-BR'); }
