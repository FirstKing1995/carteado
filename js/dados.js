// Conteúdo próprio do Carteado: curingas (cartas especiais permanentes), selos (itens de uso único) e chefes.
// Os ids são internos e antigos (vêm do protótipo de boteco); nomes e textos estão em textos/pt.js.
// Nenhuma carta foi tirada de outro jogo.
import { ehFigura, pontosCarta } from './regras.js';
import { t } from './textos.js';

// Cada curinga (no código, FREGUESES): preço, raridade, tags (que mãos ele ajuda, para a rede de proteção da loja)
// e ganchos opcionais: porCarta(ctx, carta, f), fim(ctx, f), aoDescartar(est, f, cartas),
// aoVencerRodada(est, f), aoUsarPetisco(est, f), aoVenderOutro(est, f), dinheiroFim.
// "f.n" guarda o que o freguês acumulou na partida.
export const FREGUESES = {
  seu_ze: {
    cor: '#b5651d', preco: 4, raridade: 'comum', tags: ['geral'],
    fim: () => ({ mult: 4 }),
  },
  garcom: {
    cor: '#2f6f4e', preco: 5, raridade: 'comum', tags: ['geral'],
    fim: (ctx) => (ctx.primeira ? { mult: 10 } : null),
  },
  dona_neide: {
    cor: '#c0392b', preco: 5, raridade: 'comum', tags: ['geral'],
    fim: (ctx, f) => (f.n ? { mult: f.n } : null),
    aoUsarPetisco: (est, f) => { f.n += 1; },
  },
  pagodeiro: {
    cor: '#8e44ad', preco: 6, raridade: 'incomum', tags: ['trinca', 'par', 'carta_alta'],
    fim: (ctx) => (ctx.jogadas.length === 3 ? { xmult: 2 } : null),
  },
  sambista: {
    cor: '#d35400', preco: 5, raridade: 'comum', tags: ['sequencia', 'seq_naipe'],
    fim: (ctx) => (ctx.av.contem.sequencia ? { mult: 12 } : null),
  },
  torcedor: {
    cor: '#1e8449', preco: 5, raridade: 'comum', tags: ['geral'],
    porCarta: (ctx, c) => (ehFigura(c.v) ? { pts: 5, mult: 2 } : null),
  },
  pescador: {
    cor: '#2471a3', preco: 6, raridade: 'incomum', tags: ['geral'],
    fim: (ctx, f) => (f.n ? { pts: f.n } : null),
    aoDescartar: (est, f, cartas) => { f.n += cartas.reduce((s, c) => s + pontosCarta(c.v), 0); },
  },
  fofoqueira: {
    cor: '#e84393', preco: 4, raridade: 'comum', tags: ['par', 'dois_pares', 'full'],
    fim: (ctx) => (ctx.av.contem.par ? { mult: 8 } : null),
  },
  vovo_domino: {
    cor: '#7f8c8d', preco: 4, raridade: 'comum', tags: ['geral'],
    fim: (ctx) => (ctx.pontuam.length && ctx.pontuam.every(c => c.v <= 10) ? { pts: 50 } : null),
  },
  karaoke: {
    cor: '#6c3483', preco: 6, raridade: 'incomum', tags: ['geral'],
    fim: (ctx) => (ctx.anterior === ctx.tipo ? { xmult: 1.5 } : null),
  },
  taxista: {
    cor: '#f1c40f', preco: 4, raridade: 'comum', tags: ['economia'],
    dinheiroFim: 2,
  },
  contadora: {
    cor: '#16a085', preco: 5, raridade: 'comum', tags: ['economia'],
  },
  mecanico: {
    cor: '#566573', preco: 5, raridade: 'comum', tags: ['geral'],
  },
  porteiro: {
    cor: '#1a5276', preco: 8, raridade: 'raro', tags: ['geral'],
  },
  tia_bolo: {
    cor: '#e67e22', preco: 7, raridade: 'raro', tags: ['geral'],
    fim: (ctx, f) => (f.n ? { mult: f.n } : null),
    aoVencerRodada: (est, f) => { f.n += 2; },
  },
  violeiro: {
    cor: '#a04000', preco: 6, raridade: 'incomum', tags: ['carta_alta', 'geral'],
    porCarta: (ctx, c) => (c.v === 14 ? { xmult: 1.4 } : null),
  },
  cozinheiro: {
    cor: '#cb4335', preco: 6, raridade: 'incomum', tags: ['geral'],
  },
  goleiro: {
    cor: '#229954', preco: 5, raridade: 'comum', tags: ['geral'],
    porCarta: (ctx, c) => (c.v <= 5 ? { mult: 4 } : null),
  },
  gari: {
    cor: '#e59866', preco: 4, raridade: 'comum', tags: ['economia'],
    aoDescartar: (est, f, cartas) => { if (cartas.length === 5) est.dinheiro += 3; },
  },
  benzedeira: {
    cor: '#5b2c6f', preco: 6, raridade: 'incomum', tags: ['geral'],
  },
  carteiro: {
    cor: '#d4ac0d', preco: 4, raridade: 'comum', tags: ['naipe'],
    porCarta: (ctx, c) => (c.naipe === 'ouros' ? { pts: 25 } : null),
  },
  dono_banca: {
    cor: '#839192', preco: 4, raridade: 'comum', tags: ['geral'],
    fim: (ctx, f) => (f.n ? { mult: f.n } : null),
    aoVenderOutro: (est, f) => { f.n += 3; },
  },
  poeta: {
    cor: '#1f618d', preco: 5, raridade: 'comum', tags: ['naipe', 'seq_naipe'],
    fim: (ctx) => (ctx.av.contem.naipe ? { mult: 15 } : null),
  },
  bombeiro: {
    cor: '#b03a2e', preco: 5, raridade: 'comum', tags: ['trinca', 'full', 'quadra'],
    fim: (ctx) => (ctx.av.contem.trinca ? { pts: 80 } : null),
  },
  casal_forro: {
    cor: '#ca6f1e', preco: 5, raridade: 'comum', tags: ['dois_pares', 'full'],
    fim: (ctx) => (ctx.av.contem.dois_pares ? { mult: 10 } : null),
  },
};
export const IDS_FREGUESES = Object.keys(FREGUESES);
for (const id of IDS_FREGUESES) {
  Object.defineProperty(FREGUESES[id], 'nome', { get: () => t(`curingas.${id}.nome`) });
  FREGUESES[id].desc = (f) => t(`curingas.${id}.desc`, { n: f ? f.n : 0 });
}

// Selos (no código, PETISCOS): sobem o nível de uma mão. Segunda Chance (saideira) e Cofrinho (rapadura) são especiais.
export const PETISCOS = {
  pipoca:     { mao: 'carta_alta', preco: 3 },
  coxinha:    { mao: 'par',        preco: 3 },
  pastel:     { mao: 'dois_pares', preco: 3 },
  pao_queijo: { mao: 'trinca',     preco: 3 },
  esfiha:     { mao: 'sequencia',  preco: 3 },
  bolinho:    { mao: 'naipe',      preco: 3 },
  torresmo:   { mao: 'full',       preco: 3 },
  acaraje:    { mao: 'quadra',     preco: 4 },
  brigadeiro: { mao: 'seq_naipe',  preco: 4 },
  saideira: {
    preco: 5, especial: true, automatico: true,
  },
  rapadura: {
    preco: 4, especial: true,
  },
};
export const IDS_PETISCOS = Object.keys(PETISCOS);
for (const id of IDS_PETISCOS) {
  Object.defineProperty(PETISCOS[id], 'nome', { get: () => t(`selos.${id}.nome`) });
  Object.defineProperty(PETISCOS[id], 'desc', { get: () => t(`selos.${id}.desc`) });
}

// Chefes: toda regra tem um "como vencer" mostrado antes da rodada.
export const CHEFES = {
  fiscal:   {},
  cobrador: {},
  chuva:    {},
  vizinho:  {},
  juiz:     {},
  sogra:    {},
  dono_ponto: {},
};
export const IDS_CHEFES = Object.keys(CHEFES);
for (const id of IDS_CHEFES) {
  for (const campo of ['nome', 'regra', 'como']) Object.defineProperty(CHEFES[id], campo, { get: () => t(`chefes.${id}.${campo}`) });
}
