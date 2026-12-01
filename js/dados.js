// Conteúdo próprio do Carteado: fregueses (modificadores permanentes), petiscos (itens de uso único) e chefes.
// Tudo criado para o Carteado; nenhuma carta foi tirada de outro jogo.
import { ehFigura, pontosCarta } from './regras.js';

// Cada freguês: preço, raridade, tags (que mãos ele ajuda, para a rede de proteção da loja)
// e ganchos opcionais: porCarta(ctx, carta, f), fim(ctx, f), aoDescartar(est, f, cartas),
// aoVencerRodada(est, f), aoUsarPetisco(est, f), aoVenderOutro(est, f), dinheiroFim.
// "f.n" guarda o que o freguês acumulou na partida.
export const FREGUESES = {
  seu_ze: {
    nome: 'Seu Zé do Balcão', cor: '#b5651d', preco: 4, raridade: 'comum', tags: ['geral'],
    desc: () => '+4 de multiplicador.',
    fim: () => ({ mult: 4 }),
  },
  garcom: {
    nome: 'Garçom Tião', cor: '#2f6f4e', preco: 5, raridade: 'comum', tags: ['geral'],
    desc: () => 'A primeira jogada de cada rodada ganha +10 de multiplicador.',
    fim: (ctx) => (ctx.primeira ? { mult: 10 } : null),
  },
  dona_neide: {
    nome: 'Dona Neide da Coxinha', cor: '#c0392b', preco: 5, raridade: 'comum', tags: ['geral'],
    desc: (f) => `Ganha +1 de multiplicador para cada petisco usado. Agora: +${f ? f.n : 0}.`,
    fim: (ctx, f) => (f.n ? { mult: f.n } : null),
    aoUsarPetisco: (est, f) => { f.n += 1; },
  },
  pagodeiro: {
    nome: 'Pagodeiro', cor: '#8e44ad', preco: 6, raridade: 'incomum', tags: ['trinca', 'par', 'carta_alta'],
    desc: () => 'Jogada com exatamente 3 cartas: multiplicador x2.',
    fim: (ctx) => (ctx.jogadas.length === 3 ? { xmult: 2 } : null),
  },
  sambista: {
    nome: 'Sambista', cor: '#d35400', preco: 5, raridade: 'comum', tags: ['sequencia', 'seq_naipe'],
    desc: () => '+12 de multiplicador se a jogada tiver sequência.',
    fim: (ctx) => (ctx.av.contem.sequencia ? { mult: 12 } : null),
  },
  torcedor: {
    nome: 'Torcedor Fanático', cor: '#1e8449', preco: 5, raridade: 'comum', tags: ['geral'],
    desc: () => 'Cada figura (J, Q, K) que pontua: +5 pontos e +2 de multiplicador.',
    porCarta: (ctx, c) => (ehFigura(c.v) ? { pts: 5, mult: 2 } : null),
  },
  pescador: {
    nome: 'Pescador', cor: '#2471a3', preco: 6, raridade: 'incomum', tags: ['geral'],
    desc: (f) => `Cada carta descartada soma o valor dela aos pontos dele, para sempre. Agora: +${f ? f.n : 0} pontos.`,
    fim: (ctx, f) => (f.n ? { pts: f.n } : null),
    aoDescartar: (est, f, cartas) => { f.n += cartas.reduce((s, c) => s + pontosCarta(c.v), 0); },
  },
  fofoqueira: {
    nome: 'Fofoqueira', cor: '#e84393', preco: 4, raridade: 'comum', tags: ['par', 'dois_pares', 'full'],
    desc: () => '+8 de multiplicador se a jogada tiver um par.',
    fim: (ctx) => (ctx.av.contem.par ? { mult: 8 } : null),
  },
  vovo_domino: {
    nome: 'Vovô do Dominó', cor: '#7f8c8d', preco: 4, raridade: 'comum', tags: ['geral'],
    desc: () => '+50 pontos se todas as cartas que pontuam forem de número (2 a 10).',
    fim: (ctx) => (ctx.pontuam.length && ctx.pontuam.every(c => c.v <= 10) ? { pts: 50 } : null),
  },
  karaoke: {
    nome: 'Cantor de Karaokê', cor: '#6c3483', preco: 6, raridade: 'incomum', tags: ['geral'],
    desc: () => 'Multiplicador x1,5 se você repetir a mesma mão da jogada anterior.',
    fim: (ctx) => (ctx.anterior === ctx.tipo ? { xmult: 1.5 } : null),
  },
  taxista: {
    nome: 'Taxista', cor: '#f1c40f', preco: 4, raridade: 'comum', tags: ['economia'],
    desc: () => 'Ganha $2 no fim de cada rodada vencida.',
    dinheiroFim: 2,
  },
  contadora: {
    nome: 'Contadora', cor: '#16a085', preco: 5, raridade: 'comum', tags: ['economia'],
    desc: () => 'O limite de juros sobe de $5 para $8.',
  },
  mecanico: {
    nome: 'Mecânico', cor: '#566573', preco: 5, raridade: 'comum', tags: ['geral'],
    desc: () => '+1 descarte por rodada.',
  },
  porteiro: {
    nome: 'Porteiro', cor: '#1a5276', preco: 8, raridade: 'raro', tags: ['geral'],
    desc: () => '+1 jogada por rodada.',
  },
  tia_bolo: {
    nome: 'Tia do Bolo', cor: '#e67e22', preco: 7, raridade: 'raro', tags: ['geral'],
    desc: (f) => `Ganha +2 de multiplicador a cada rodada vencida. Agora: +${f ? f.n : 0}.`,
    fim: (ctx, f) => (f.n ? { mult: f.n } : null),
    aoVencerRodada: (est, f) => { f.n += 2; },
  },
  violeiro: {
    nome: 'Violeiro', cor: '#a04000', preco: 6, raridade: 'incomum', tags: ['carta_alta', 'geral'],
    desc: () => 'Cada Ás que pontua: multiplicador x1,4.',
    porCarta: (ctx, c) => (c.v === 14 ? { xmult: 1.4 } : null),
  },
  cozinheiro: {
    nome: 'Cozinheiro', cor: '#cb4335', preco: 6, raridade: 'incomum', tags: ['geral'],
    desc: () => 'Petiscos sobem a mão 2 níveis em vez de 1.',
  },
  goleiro: {
    nome: 'Goleiro', cor: '#229954', preco: 5, raridade: 'comum', tags: ['geral'],
    desc: () => 'Cada carta de 2 a 5 que pontua: +4 de multiplicador.',
    porCarta: (ctx, c) => (c.v <= 5 ? { mult: 4 } : null),
  },
  gari: {
    nome: 'Gari', cor: '#e59866', preco: 4, raridade: 'comum', tags: ['economia'],
    desc: () => 'Descartar 5 cartas de uma vez dá $3.',
    aoDescartar: (est, f, cartas) => { if (cartas.length === 5) est.dinheiro += 3; },
  },
  benzedeira: {
    nome: 'Benzedeira', cor: '#5b2c6f', preco: 6, raridade: 'incomum', tags: ['geral'],
    desc: () => 'Enquanto ela estiver na mesa, a regra do chefe não vale.',
  },
  carteiro: {
    nome: 'Carteiro', cor: '#d4ac0d', preco: 4, raridade: 'comum', tags: ['naipe'],
    desc: () => 'Cada carta de ouros que pontua: +25 pontos.',
    porCarta: (ctx, c) => (c.naipe === 'ouros' ? { pts: 25 } : null),
  },
  dono_banca: {
    nome: 'Dono da Banca de Jornal', cor: '#839192', preco: 4, raridade: 'comum', tags: ['geral'],
    desc: (f) => `Ganha +3 de multiplicador cada vez que você vende outro freguês. Agora: +${f ? f.n : 0}.`,
    fim: (ctx, f) => (f.n ? { mult: f.n } : null),
    aoVenderOutro: (est, f) => { f.n += 3; },
  },
  poeta: {
    nome: 'Poeta de Boteco', cor: '#1f618d', preco: 5, raridade: 'comum', tags: ['naipe', 'seq_naipe'],
    desc: () => '+15 de multiplicador se a jogada for de um naipe só (5 cartas).',
    fim: (ctx) => (ctx.av.contem.naipe ? { mult: 15 } : null),
  },
  bombeiro: {
    nome: 'Bombeiro', cor: '#b03a2e', preco: 5, raridade: 'comum', tags: ['trinca', 'full', 'quadra'],
    desc: () => '+80 pontos se a jogada tiver trinca.',
    fim: (ctx) => (ctx.av.contem.trinca ? { pts: 80 } : null),
  },
  casal_forro: {
    nome: 'Casal do Forró', cor: '#ca6f1e', preco: 5, raridade: 'comum', tags: ['dois_pares', 'full'],
    desc: () => '+10 de multiplicador se a jogada tiver dois pares.',
    fim: (ctx) => (ctx.av.contem.dois_pares ? { mult: 10 } : null),
  },
};
export const IDS_FREGUESES = Object.keys(FREGUESES);

// Petiscos: sobem o nível de uma mão. Saideira e Rapadura são especiais.
export const PETISCOS = {
  pipoca:     { nome: 'Pipoca',              mao: 'carta_alta', preco: 3 },
  coxinha:    { nome: 'Coxinha',             mao: 'par',        preco: 3 },
  pastel:     { nome: 'Pastel',              mao: 'dois_pares', preco: 3 },
  pao_queijo: { nome: 'Pão de queijo',       mao: 'trinca',     preco: 3 },
  esfiha:     { nome: 'Esfiha',              mao: 'sequencia',  preco: 3 },
  bolinho:    { nome: 'Bolinho de bacalhau', mao: 'naipe',      preco: 3 },
  torresmo:   { nome: 'Torresmo',            mao: 'full',       preco: 3 },
  acaraje:    { nome: 'Acarajé',             mao: 'quadra',     preco: 4 },
  brigadeiro: { nome: 'Brigadeiro',          mao: 'seq_naipe',  preco: 4 },
  saideira: {
    nome: 'Saideira', preco: 5, especial: true, automatico: true,
    desc: 'Se a rodada estiver perdida, você ganha mais uma jogada. Funciona sozinha, uma vez.',
  },
  rapadura: {
    nome: 'Rapadura', preco: 4, especial: true,
    desc: 'Dobra o seu dinheiro (no máximo +$10).',
  },
};
export const IDS_PETISCOS = Object.keys(PETISCOS);

// Chefes: toda regra tem um "como vencer" mostrado antes da rodada.
export const CHEFES = {
  fiscal:   { nome: 'O Fiscal', regra: 'Cartas de copas não pontuam.', como: 'Monte as jogadas com ouros, espadas e paus. A Benzedeira anula.' },
  cobrador: { nome: 'O Cobrador', regra: 'Cada jogada custa $1.', como: 'Use os descartes para montar jogadas fortes e jogue menos vezes.' },
  chuva:    { nome: 'A Chuva', regra: 'Você segura uma carta a menos na mão.', como: 'Jogadas de 3 ou 4 cartas (trinca, dois pares, quadra) cabem bem.' },
  vizinho:  { nome: 'O Vizinho Barulhento', regra: 'No máximo 4 cartas por jogada.', como: 'Trinca, dois pares e quadra cabem em 4 cartas. Evite depender de sequência e naipe.' },
  juiz:     { nome: 'O Juiz Ladrão', regra: 'A mão que você mais jogou na partida vale metade do multiplicador base.', como: 'Varie: use outra mão nesta rodada, ou suba o nível dela antes.' },
  sogra:    { nome: 'A Sogra', regra: 'Cada descarte custa $1.', como: 'Guarde dinheiro antes, ou jogue direto o que vier.' },
  dono_ponto: { nome: 'O Dono do Ponto', regra: 'A meta é 2,5 vezes a da rodada pequena, mas ele paga $5 a mais.', como: 'Vale a pena se a sua mesa já estiver forte. Se não estiver, troque de chefe.' },
};
export const IDS_CHEFES = Object.keys(CHEFES);
