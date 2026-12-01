// Tela do Carteado: desenha o estado e liga os toques às ações de jogo.js.
import * as J from './jogo.js';
import { MAOS, TIPOS_MAO, SIMBOLO, rotulo, baseDaMao, maoMaisUsada } from './regras.js';
import { FREGUESES, PETISCOS, CHEFES } from './dados.js';
import { retratoDe, iniciais, CAPA, retratoChefe } from './arte.js';
import { som, vibrar as vibrarBruto, configurar as configurarSom, nucleo } from './som.js';
import { musica } from './musica.js';
import { animarJogada, animarDescarte, contar, controle } from './anima.js';

function retratoStyle(id) {
  const d = FREGUESES[id];
  const url = retratoDe(id);
  return `--cor:${d.cor};${url ? `background-image:url(${url})` : ''}`;
}
function retratoConteudo(id) { return retratoDe(id) ? '' : esc(iniciais(FREGUESES[id].nome)); }

const app = document.getElementById('app');
const modal = document.getElementById('modal');
const aviso = document.getElementById('aviso');

const CHAVE_SAVE = 'carteado.save';
const CHAVE_HIST = 'carteado.historico';
const CHAVE_PREF = 'carteado.prefs';

let est = null;
let tela = 'menu';
let prefs = { escala: 1, lembrete: 0, dicasVistas: {}, som: true, volume: 0.7, vibrar: true, rapida: false, musica: true, volMusica: 0.4 };
let ocupado = null; // controle da animação em curso (um toque pula para o fim)
let maoVista = new Set(); // cartas já mostradas, para só as novas entrarem animadas
const vibrar = (ms) => { if (prefs.vibrar) vibrarBruto(ms); };
const velocidade = () => (prefs.rapida || matchMedia('(prefers-reduced-motion: reduce)').matches ? 2.4 : 1);
let inicioSessao = Date.now();
let ultimoLembrete = Date.now();

// ---------- Armazenamento ----------
const ler = (k, padrao) => { try { return JSON.parse(localStorage.getItem(k)) ?? padrao; } catch { return padrao; } };
const gravar = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* sem espaço */ } };
function salvar() {
  if (est && est.fase !== 'fim') gravar(CHAVE_SAVE, est);
  else localStorage.removeItem(CHAVE_SAVE);
}
function carregarSave() {
  const s = ler(CHAVE_SAVE, null);
  return s && s.versao === J.VERSAO_SAVE ? s : null;
}
function registrarFim() {
  const hist = ler(CHAVE_HIST, []);
  hist.unshift(J.resumoPartida(est));
  gravar(CHAVE_HIST, hist.slice(0, 50));
  localStorage.removeItem(CHAVE_SAVE);
}
function salvarPrefs() { gravar(CHAVE_PREF, prefs); }

// ---------- Utilidades ----------
const esc = s => String(s).replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));
const fmt = J.fmt;
let timerAviso;
function avisar(msg) {
  if (!msg) return;
  aviso.textContent = msg;
  aviso.hidden = false;
  clearTimeout(timerAviso);
  timerAviso = setTimeout(() => (aviso.hidden = true), 2600);
}
function abrirModal(html) { modal.innerHTML = `<div class="caixa">${html}</div>`; modal.hidden = false; }
function fecharModal() { modal.hidden = true; modal.innerHTML = ''; }

function cartaHTML(c, extra = '', i = 0, total = 1) {
  const verm = c.naipe === 'copas' || c.naipe === 'ouros';
  const d = i - (total - 1) / 2;
  return `<button class="carta ${verm ? 'vermelha' : ''} ${extra}" data-acao="carta" data-uid="${c.uid}"
    style="--i:${i};--total:${total};--d:${d};z-index:${i + 1}"
    aria-label="${rotulo(c.v)} de ${c.naipe}">
    <span class="v">${rotulo(c.v)}${SIMBOLO[c.naipe]}</span>
    <span class="n">${SIMBOLO[c.naipe]}</span>
    <span class="v2">${rotulo(c.v)}</span></button>`;
}

function freguesHTML(f, acao = 'ver-fregues') {
  const d = FREGUESES[f.id];
  const n = d.desc(f).includes('Agora') && f.n ? `<span class="n">+${f.n}</span>` : '';
  return `<button class="fregues" style="--cor:${d.cor}" data-acao="${acao}" data-uid="${f.uid}" aria-label="${esc(d.nome)}">
    <span class="retrato" style="${retratoStyle(f.id)}">${retratoConteudo(f.id)}</span>
    <span class="nome">${esc(d.nome)}</span>${n}</button>`;
}

function dica(chave, texto) {
  if (prefs.dicasVistas[chave]) return '';
  return `<div class="dica"><span>${texto}</span><button data-acao="dica-ok" data-chave="${chave}" aria-label="Entendi">OK</button></div>`;
}

function cabecalho() {
  const r = est.rodada;
  const meta = r ? r.meta : J.metaDaRodada(est);
  const pontos = r ? r.pontos : 0;
  const pct = Math.min(100, (100 * pontos) / meta);
  return `<section class="placar">
    <div class="linha"><span class="rot">Nível ${est.nivel} de ${est.nivelMax} · ${J.NOMES_RODADA[est.rodadaIdx]}</span><span class="dinheiro">$${est.dinheiro}</span></div>
    <div class="linha"><span class="pontos">${fmt(pontos)}</span><span class="meta">meta ${fmt(meta)}</span></div>
    <div class="barra"><i style="width:${pct}%"></i></div>
    ${r ? `<div class="contadores" style="margin-top:6px"><span>Jogadas <b>${r.jogadas}</b></span><span>Descartes <b>${r.descartes}</b></span>${J.chefeAtivo(est) ? `<span class="chip">${esc(CHEFES[est.chefe].nome)}</span>` : ''}</div>` : ''}
  </section>`;
}

function faixaFregueses(acao) {
  const slots = [];
  for (let i = 0; i < J.MAX_FREGUESES; i++) {
    const f = est.fregueses[i];
    slots.push(f ? freguesHTML(f, acao) : `<div class="slot">vazio</div>`);
  }
  const pets = [];
  for (let i = 0; i < J.MAX_PETISCOS; i++) {
    const p = est.petiscos[i];
    pets.push(p ? `<button class="petisco" data-acao="ver-petisco" data-uid="${p.uid}">${esc(PETISCOS[p.id].nome)}</button>` : `<div class="slot pet">petisco</div>`);
  }
  return `<div class="faixa mesa"><span class="rotulo">mesa</span>${slots.join('')}</div>
    <div class="faixa"><span class="rotulo">bolso</span><div class="petiscos-area">${pets.join('')}</div>
      <button class="btn pequeno claro" style="margin-left:auto" data-acao="colecao">Como funciona</button>
      <button class="btn pequeno" data-acao="pausar">Pausar</button></div>`;
}

// ---------- Telas ----------
function telaMenu() {
  const save = carregarSave();
  app.innerHTML = `
    <section class="lousa capa" style="margin-top:14px">
      ${CAPA ? `<div class="ilustra" style="background-image:url(${CAPA})"></div>` : ''}
      <div class="miolo">
        <h1 class="titulo-jogo">Carteado</h1>
        <p class="sub" style="text-align:center;margin:8px 0 0">Monte mãos de pôquer, chame os fregueses para a mesa e bata a meta de cada rodada.</p>
      </div>
    </section>
    <div class="menu">
      ${save ? `<button class="btn ouro" data-acao="continuar">Continuar partida<small>Nível ${save.nivel} · semente ${esc(save.semente)}</small></button>` : ''}
      <button class="btn jogar" data-acao="nova" data-modo="normal">Nova partida<small>8 níveis, 30 a 40 minutos</small></button>
      <button class="btn" data-acao="nova" data-modo="rapida">Partida rápida<small>4 níveis, uns 10 minutos</small></button>
      <button class="btn" data-acao="nova" data-modo="diario">Desafio do dia<small>A mesma partida para todo mundo hoje</small></button>
      <button class="btn claro" data-acao="semente">Jogar uma semente</button>
      <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:8px">
        <button class="btn pequeno" data-acao="historico">Histórico</button>
        <button class="btn pequeno" data-acao="colecao">Coleção</button>
        <button class="btn pequeno" data-acao="opcoes">Opções</button>
      </div>
    </div>
    <p class="rodape">Protótipo BRASA · sem anúncio e sem compra dentro do jogo</p>`;
}

function telaEscolha() {
  const cards = [0, 1, 2].map(i => {
    const classe = i < est.rodadaIdx ? 'feita' : i === est.rodadaIdx ? 'atual' : '';
    return `<div class="rodada-card ${classe}"><span>${J.NOMES_RODADA[i]}</span><b>${fmt(J.metaDaRodada(est, i))}</b><span class="ouro">+$${J.premioDaRodada(est, i)}</span></div>`;
  }).join('');
  const ch = CHEFES[est.chefe];
  const anulado = J.temFregues(est, 'benzedeira');
  app.innerHTML = `
    ${cabecalho()}
    ${faixaFregueses('ver-fregues')}
    <section class="lousa coluna">
      <h2>Nível ${est.nivel}</h2>
      <div class="rodadas">${cards}</div>
      <div class="chefe-box">
        ${retratoChefe(est.chefe) ? `<img class="chefe-retrato" src="${retratoChefe(est.chefe)}" alt="">` : ''}
        <div><b>Chefe deste nível: ${esc(ch.nome)}</b>${anulado ? ' <span class="ok">(anulado pela Benzedeira)</span>' : ''}</div>
        <div>${esc(ch.regra)}</div>
        <div class="como">Como vencer: ${esc(ch.como)}</div>
      </div>
      ${!est.trocaChefeUsada ? `<button class="btn pequeno" data-acao="trocar-chefe">Trocar de chefe por $${J.PRECO_TROCA_CHEFE} (uma vez por partida)</button>` : ''}
    </section>
    ${est.rodadaIdx === 2 ? dica('chefe', 'Todo chefe tem uma regra que atrapalha e um jeito de vencer, mostrado acima. Se não gostar dele, dá para trocar uma vez por partida.') : ''}
    <button class="btn jogar" data-acao="iniciar">Começar ${J.NOMES_RODADA[est.rodadaIdx].toLowerCase()}</button>
    <p class="sub">Semente: <span class="semente">${esc(est.semente)}</span></p>`;
}

function previaHTML() {
  const sel = J.cartasSelecionadas(est);
  const r = est.rodada;
  if (!sel.length) {
    const mais = maoMaisUsada(est.usosMao);
    return `<section class="lousa previa"><div class="sub" style="text-align:center">Escolha até ${J.maxCartasJogada(est)} cartas. A lousa mostra quanto a jogada vale antes de você confirmar.</div>
      ${r.ultimaJogada ? `<div class="sub" style="text-align:center">Última: ${esc(r.ultimaJogada.nome)}, ${fmt(r.ultimaJogada.total)}</div>` : ''}
      ${mais && J.chefeAtivo(est) === 'juiz' ? `<div class="sub ouro" style="text-align:center">O Juiz corta: ${esc(MAOS[mais].nome)}</div>` : ''}</section>`;
  }
  const res = J.calcularJogada(est, sel);
  const falta = r.meta - r.pontos;
  const bate = res.total >= falta;
  return `<section class="lousa previa">
    <div class="linha"><b>${esc(res.nome)}</b><span class="sub">nível ${est.niveisMao[res.tipo]}</span></div>
    <div class="conta"><span class="pts">${fmt(res.pts)}</span>x<span class="mult">${res.mult}</span>=<span>${fmt(res.total)}</span></div>
    <div class="total ${bate ? 'ok' : ''}">${bate ? 'Esta jogada bate a meta.' : `Depois dela ainda faltam ${fmt(falta - res.total)}.`}
      <button class="btn pequeno claro" data-acao="detalhe" style="margin-left:6px">Ver a conta</button></div>
  </section>`;
}

function telaRodada() {
  const r = est.rodada;
  const mao = J.cartasDaMao(est);
  const sel = J.cartasSelecionadas(est);
  const res = sel.length ? J.calcularJogada(est, sel) : null;
  const pont = new Set(res ? res.pontuam : []);
  let k = 0;
  const cartas = mao.map((c, i) => {
    const nova = !maoVista.has(c.uid);
    const h = cartaHTML(c, `${r.sel.includes(c.uid) ? 'sel' : ''} ${r.sel.includes(c.uid) && pont.has(c.uid) ? 'pontua' : ''} ${nova ? 'chegando' : ''}`, i, mao.length);
    return nova ? h.replace('style="', `style="--k:${k++};`) : h;
  }).join('');
  maoVista = new Set(mao.map(c => c.uid));
  if (k) som.embaralhar(Math.min(k, 8));
  app.innerHTML = `
    ${cabecalho()}
    ${faixaFregueses('ver-fregues')}
    ${dica('rodada', 'Toque nas cartas para escolher. Jogar soma pontos; descartar troca cartas sem gastar jogada. As cartas com borda verde são as que pontuam.')}
    ${previaHTML()}
    <div class="mao ${mao.length > 7 ? 'apertada' : ''}">${cartas}</div>
    <div class="acoes">
      <button class="btn descartar" data-acao="descartar" ${!sel.length || !r.descartes ? 'disabled' : ''}>Descartar<small>${r.descartes} restantes</small></button>
      <div class="ordenar">
        <button class="btn pequeno" data-acao="ordenar" data-por="valor">Valor</button>
        <button class="btn pequeno" data-acao="ordenar" data-por="naipe">Naipe</button>
      </div>
      <button class="btn jogar" data-acao="jogar" ${!sel.length ? 'disabled' : ''}>Jogar<small>${r.jogadas} restantes</small></button>
    </div>
    <p class="sub">Semente: <span class="semente">${esc(est.semente)}</span> · Baralho: ${r.pilha.length} cartas</p>`;
}

function telaLoja() {
  const L = est.loja;
  const pg = est.ultimoPagamento;
  const itens = L.itens.map((it, i) => {
    const d = it.tipo === 'fregues' ? FREGUESES[it.id] : PETISCOS[it.id];
    const desc = it.tipo === 'fregues' ? d.desc() : d.mao ? `Sobe ${MAOS[d.mao].nome} em 1 nível.` : d.desc;
    return `<div class="item ${it.comprado ? 'comprado' : ''}">
      ${it.garantido ? '<span class="selo">Escolhido para a sua mão</span>' : ''}
      ${it.tipo === 'fregues' ? `<div class="retrato-loja fregues" style="${retratoStyle(it.id)};border-radius:0;box-shadow:none"><span class="retrato" style="${retratoStyle(it.id)}">${retratoConteudo(it.id)}</span></div>` : ''}
      <div class="topo ${it.tipo === 'petisco' ? 'pet' : ''}" style="--cor:${d.cor || '#555'}">${esc(d.nome)}</div>
      <div>${esc(desc)}</div>
      <button class="btn pequeno ouro" data-acao="comprar" data-i="${i}" ${it.comprado || est.dinheiro < it.preco ? 'disabled' : ''}>${it.comprado ? 'Comprado' : `Comprar $${it.preco}`}</button>
    </div>`;
  }).join('');
  app.innerHTML = `
    <section class="lousa">
      <div class="linha"><h2>Loja do boteco</h2><span class="grande ouro">$${est.dinheiro}</span></div>
      ${pg ? `<div class="sub">Você recebeu $${pg.total}: prêmio $${pg.premio}, jogadas que sobraram $${pg.sobras}, juros $${pg.juros}${pg.extra ? `, fregueses $${pg.extra}` : ''}.</div>` : ''}
    </section>
    ${faixaFregueses('vender-fregues')}
    ${dica('loja', 'Fregueses ficam na mesa e mudam a pontuação de toda jogada. Petiscos sobem o nível de uma mão. Toque num freguês da mesa para vender. Dá para desfazer a venda enquanto a loja estiver aberta. Guardar dinheiro rende juros: $1 a cada $5.')}
    <div class="itens">${itens}</div>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">
      <button class="btn" data-acao="trocar-loja" ${est.dinheiro < L.precoTroca ? 'disabled' : ''}>Trocar a loja<small>$${L.precoTroca}</small></button>
      <button class="btn claro" data-acao="desfazer" ${!L.vendidos.length ? 'disabled' : ''}>Desfazer venda</button>
    </div>
    <button class="btn jogar" data-acao="sair-loja">Próxima rodada</button>`;
}

function telaFim() {
  const venceu = est.resultado === 'vitoria';
  const mais = maoMaisUsada(est.usosMao);
  app.innerHTML = `
    <section class="lousa coluna" style="margin-top:20px;padding:16px">
      <h1 class="titulo-jogo" style="font-size:2rem">${venceu ? 'Mesa ganha!' : 'Fim de partida'}</h1>
      <table class="tabela">
        <tr><td>Chegou até</td><td>Nível ${est.nivel}, ${J.NOMES_RODADA[est.rodadaIdx].toLowerCase()}</td></tr>
        <tr><td>Maior jogada</td><td>${fmt(est.stats.maiorJogada)}</td></tr>
        <tr><td>Mão mais usada</td><td>${mais ? MAOS[mais].nome : '-'}</td></tr>
        <tr><td>Rodadas vencidas</td><td>${est.stats.rodadasVencidas}</td></tr>
        <tr><td>Semente</td><td class="semente">${esc(est.semente)}</td></tr>
      </table>
      <div class="sub">Fregueses na mesa: ${est.fregueses.map(f => esc(FREGUESES[f.id].nome)).join(', ') || 'nenhum'}</div>
    </section>
    <button class="btn jogar" data-acao="nova" data-modo="${est.modo}">Jogar de novo</button>
    <button class="btn claro" data-acao="repetir">Repetir esta semente</button>
    <button class="btn" data-acao="menu">Menu</button>`;
}

function telaHistorico() {
  const hist = ler(CHAVE_HIST, []);
  const linhas = hist.map(h => `<div><b>${h.resultado === 'vitoria' ? 'Venceu' : `Parou no nível ${h.nivel}`}</b> · ${h.modo} · ${new Date(h.data).toLocaleDateString('pt-BR')}<br>
    <span class="sub">Maior jogada ${fmt(h.maiorJogada)} · ${h.maoMaisUsada ? MAOS[h.maoMaisUsada].nome : '-'} · semente <span class="semente">${esc(h.semente)}</span></span></div>`).join('');
  app.innerHTML = `<section class="lousa"><h2>Histórico</h2><p class="sub">As últimas 50 partidas.</p></section>
    <div class="lista-hist">${linhas || '<div>Nenhuma partida terminada ainda.</div>'}</div>
    <button class="btn" data-acao="menu">Voltar</button>`;
}

function telaColecao() {
  const maos = TIPOS_MAO.map(t => {
    const n = est ? est.niveisMao[t] : 1;
    const b = baseDaMao(t, n);
    return `<tr><td>${MAOS[t].nome}${est ? ` (nível ${n})` : ''}</td><td>${b.pts} x ${b.mult}</td></tr>`;
  }).join('');
  const fregs = Object.entries(FREGUESES).map(([id, d]) => `<tr><td><b>${esc(d.nome)}</b> · $${d.preco}<br><span class="sub">${esc(d.desc())}</span></td></tr>`).join('');
  const chefes = Object.values(CHEFES).map(c => `<tr><td><b>${esc(c.nome)}</b>: ${esc(c.regra)}<br><span class="sub">${esc(c.como)}</span></td></tr>`).join('');
  const pets = Object.values(PETISCOS).map(p => `<tr><td><b>${esc(p.nome)}</b>: ${p.mao ? `sobe ${MAOS[p.mao].nome}` : esc(p.desc)}</td></tr>`).join('');
  abrirModal(`<h3>Como funciona</h3>
    <p>Cada jogada vale <b>pontos x multiplicador</b>. Os pontos vêm da mão e das cartas que pontuam (2 a 10 pelo número, figuras 10, Ás 11). Fregueses somam pontos, somam multiplicador ou multiplicam tudo. Bata a meta antes de acabarem as jogadas.</p>
    <h3>Mãos</h3><table class="tabela">${maos}</table>
    <h3 style="margin-top:12px">Fregueses</h3><table class="tabela">${fregs}</table>
    <h3 style="margin-top:12px">Petiscos</h3><table class="tabela">${pets}</table>
    <h3 style="margin-top:12px">Chefes</h3><table class="tabela">${chefes}</table>
    <div class="botoes"><button class="btn" data-acao="fechar">Fechar</button></div>`);
}

function telaOpcoes() {
  abrirModal(`<h3>Opções</h3>
    <label>Tamanho do texto e das cartas: <b id="esc-val">${Math.round(prefs.escala * 100)}%</b>
      <input type="range" min="0.85" max="1.4" step="0.05" value="${prefs.escala}" data-acao="escala"></label>
    <p style="margin-top:14px">Som e vibração:</p>
    <div class="botoes" style="justify-content:flex-start">
      <button class="btn pequeno ${prefs.som ? 'ouro' : ''}" data-acao="som-liga">Som ${prefs.som ? 'ligado' : 'desligado'}</button>
      <button class="btn pequeno ${prefs.vibrar ? 'ouro' : ''}" data-acao="vibrar-liga">Vibração ${prefs.vibrar ? 'ligada' : 'desligada'}</button>
      <button class="btn pequeno ${prefs.rapida ? 'ouro' : ''}" data-acao="rapida-liga">Conta ${prefs.rapida ? 'rápida' : 'normal'}</button>
    </div>
    <label>Volume dos efeitos <input type="range" min="0" max="1" step="0.05" value="${prefs.volume}" data-acao="volume" ${prefs.som ? '' : 'disabled'}></label>
    <div class="botoes" style="justify-content:flex-start;margin-top:8px">
      <button class="btn pequeno ${prefs.musica ? 'ouro' : ''}" data-acao="musica-liga">Música ${prefs.musica ? 'ligada' : 'desligada'}</button>
    </div>
    <label>Volume da música <input type="range" min="0" max="1" step="0.05" value="${prefs.volMusica}" data-acao="volume-musica" ${prefs.musica ? '' : 'disabled'}></label>
    <p style="margin-top:14px">Lembrete de tempo de jogo:</p>
    <div class="botoes">
      ${[0, 30, 60].map(m => `<button class="btn pequeno ${prefs.lembrete === m ? 'ouro' : ''}" data-acao="lembrete" data-min="${m}">${m ? `${m} min` : 'Desligado'}</button>`).join('')}
    </div>
    <p class="sub" style="color:#6b5a45">A partida fica salva a cada jogada. Pode fechar o jogo a qualquer momento.</p>
    <div class="botoes"><button class="btn" data-acao="reset-dicas">Mostrar as dicas de novo</button><button class="btn jogar" data-acao="fechar">Fechar</button></div>`);
}

function desenhar() {
  document.documentElement.style.setProperty('--escala', prefs.escala);
  // Rodada de chefe (e a tela que a anuncia) puxa a música para o tom menor
  const tenso = est && tela !== 'menu' && ((est.fase === 'rodada' && J.chefeAtivo(est)) || (est.fase === 'escolha' && est.rodadaIdx === 2));
  musica.clima(tenso ? 'chefe' : 'calma');
  if (tela === 'historico') return telaHistorico();
  if (!est || tela === 'menu') return telaMenu();
  if (est.fase === 'escolha') return telaEscolha();
  if (est.fase !== 'rodada') maoVista = new Set();
  if (est.fase === 'rodada') return telaRodada();
  if (est.fase === 'loja') return telaLoja();
  if (est.fase === 'fim') return telaFim();
}

// ---------- Ações ----------
function depois(msg) {
  if (est && est.fase === 'fim' && !est.registrado) { est.registrado = true; registrarFim(); }
  salvar();
  desenhar();
  avisar(msg);
  verificarLembrete();
}

function verificarLembrete() {
  if (!prefs.lembrete) return;
  const min = (Date.now() - ultimoLembrete) / 60000;
  if (min >= prefs.lembrete) {
    ultimoLembrete = Date.now();
    const total = Math.round((Date.now() - inicioSessao) / 60000);
    abrirModal(`<h3>Uma pausa?</h3><p>Você está jogando há ${total} minutos. A partida está salva: dá para parar agora e continuar depois de onde parou.</p>
      <div class="botoes"><button class="btn" data-acao="menu-fechar">Parar por agora</button><button class="btn jogar" data-acao="fechar">Mais uma rodada</button></div>`);
  }
}

function mostrarDetalhe() {
  const res = J.calcularJogada(est, J.cartasSelecionadas(est));
  const linhas = res.passos.map(p => {
    const partes = [];
    if (p.pts) partes.push(`${p.pts > 0 ? '+' : ''}${p.pts} pontos`);
    if (p.mult) partes.push(`${p.mult > 0 ? '+' : ''}${p.mult} mult`);
    if (p.xmult) partes.push(`x${p.xmult} mult`);
    return `<tr><td>${esc(p.fonte)}</td><td>${partes.join(', ')}</td></tr>`;
  }).join('');
  abrirModal(`<h3>De onde vem cada ponto</h3><table class="tabela">${linhas}
    <tr><td><b>Total</b></td><td><b>${fmt(res.pts)} x ${res.mult} = ${fmt(res.total)}</b></td></tr></table>
    <div class="botoes"><button class="btn" data-acao="fechar">Fechar</button></div>`);
}

const acoes = {
  nova: (el) => { est = J.novaPartida({ modo: el.dataset.modo }); tela = 'jogo'; depois(est.modo === 'diario' ? `Desafio do dia: ${est.semente}` : null); },
  continuar: () => { est = carregarSave(); tela = 'jogo'; depois('Partida retomada de onde parou.'); },
  repetir: () => { est = J.novaPartida({ modo: est.modo, semente: est.semente }); tela = 'jogo'; depois(); },
  semente: () => abrirModal(`<h3>Jogar uma semente</h3><p>Mesma semente, mesmas cartas e mesma loja. Bom para desafiar amigos.</p>
    <input class="campo" id="campo-semente" maxlength="20" placeholder="Ex.: K7QX2MA">
    <div class="botoes"><button class="btn" data-acao="fechar">Cancelar</button><button class="btn jogar" data-acao="semente-ok">Jogar</button></div>`),
  'semente-ok': () => {
    const s = document.getElementById('campo-semente').value.trim();
    if (!s) return;
    fecharModal(); est = J.novaPartida({ semente: s }); tela = 'jogo'; depois();
  },
  menu: () => { tela = 'menu'; fecharModal(); depois(); },
  'menu-fechar': () => { tela = 'menu'; fecharModal(); depois(); },
  pausar: () => abrirModal(`<h3>Pausa</h3><p>A partida está salva. Pode fechar o jogo e voltar depois.</p>
    <div class="botoes"><button class="btn" data-acao="menu-fechar">Ir para o menu</button><button class="btn" data-acao="opcoes">Opções</button><button class="btn jogar" data-acao="fechar">Voltar ao jogo</button></div>`),
  historico: () => { tela = 'historico'; desenhar(); },
  colecao: () => telaColecao(),
  opcoes: () => telaOpcoes(),
  fechar: () => fecharModal(),
  'dica-ok': (el) => { prefs.dicasVistas[el.dataset.chave] = true; salvarPrefs(); desenhar(); },
  'reset-dicas': () => { prefs.dicasVistas = {}; salvarPrefs(); fecharModal(); desenhar(); },
  lembrete: (el) => { prefs.lembrete = Number(el.dataset.min); ultimoLembrete = Date.now(); salvarPrefs(); telaOpcoes(); },
  iniciar: () => { if (est.rodadaIdx === 2) som.chefe(); J.iniciarRodada(est); if (est.ordem) J.ordenarMao(est, est.ordem); depois(); },
  'trocar-chefe': () => depois(J.trocarChefe(est)),
  carta: (el) => {
    const antes = est.rodada.sel.length;
    const msg = J.alternarSelecao(est, Number(el.dataset.uid));
    if (msg) som.erro(); else som.carta(est.rodada.sel.length > antes);
    avisar(msg); salvar(); desenhar();
  },
  ordenar: (el) => { J.ordenarMao(est, el.dataset.por); depois(); },
  jogar: async () => {
    const sel = J.cartasSelecionadas(est);
    if (!sel.length || !est.rodada.jogadas) return;
    const res = J.calcularJogada(est, sel);
    const antes = { fase: est.fase, dinheiro: est.dinheiro };
    ocupado = controle();
    musica.abafar(true);
    try { await animarJogada(res, est.rodada, { app, fmt, som, vibrar, ctl: ocupado, velocidade: velocidade() }); }
    finally { ocupado = null; musica.abafar(false); }
    depois(J.jogar(est));
    aposJogada(antes);
  },
  descartar: async () => {
    const r = est.rodada;
    if (!r.sel.length || !r.descartes || (J.chefeAtivo(est) === 'sogra' && est.dinheiro < 1)) { som.erro(); return depois(J.descartar(est)); }
    ocupado = controle();
    som.embaralhar(r.sel.length);
    try { await animarDescarte(app, ocupado, velocidade()); } finally { ocupado = null; }
    depois(J.descartar(est));
  },
  detalhe: () => mostrarDetalhe(),
  comprar: (el) => { som.comprar(); depois(J.comprarItem(est, Number(el.dataset.i))); },
  'trocar-loja': () => { som.embaralhar(6); depois(J.trocarLoja(est)); },
  desfazer: () => { som.moeda(); depois(J.desfazerVenda(est)); },
  'sair-loja': () => depois(J.sairDaLoja(est)),
  'ver-fregues': (el) => {
    const f = est.fregueses.find(x => x.uid === Number(el.dataset.uid));
    const d = FREGUESES[f.id];
    abrirModal(`<div class="retrato-grande fregues" style="${retratoStyle(f.id)}"><span class="retrato" style="${retratoStyle(f.id)}">${retratoConteudo(f.id)}</span></div>
      <h3>${esc(d.nome)}</h3><p>${esc(d.desc(f))}</p><p class="sub">Para vender, toque nele na loja.</p>
      <div class="botoes"><button class="btn" data-acao="fechar">Fechar</button></div>`);
  },
  'vender-fregues': (el) => {
    const f = est.fregueses.find(x => x.uid === Number(el.dataset.uid));
    const d = FREGUESES[f.id];
    abrirModal(`<div class="retrato-grande fregues" style="${retratoStyle(f.id)}"><span class="retrato" style="${retratoStyle(f.id)}">${retratoConteudo(f.id)}</span></div>
      <h3>${esc(d.nome)}</h3><p>${esc(d.desc(f))}</p>
      <div class="botoes"><button class="btn" data-acao="fechar">Fechar</button>
      <button class="btn descartar" data-acao="vender-ok" data-uid="${f.uid}">Vender por $${J.precoVenda(f)}</button></div>`);
  },
  'vender-ok': (el) => { fecharModal(); som.vender(); depois(J.venderFregues(est, Number(el.dataset.uid))); },
  'ver-petisco': (el) => {
    const p = est.petiscos.find(x => x.uid === Number(el.dataset.uid));
    const d = PETISCOS[p.id];
    const desc = d.mao ? `Sobe ${MAOS[d.mao].nome} do nível ${est.niveisMao[d.mao]} para o ${est.niveisMao[d.mao] + (J.temFregues(est, 'cozinheiro') ? 2 : 1)}.` : d.desc;
    abrirModal(`<h3>${esc(d.nome)}</h3><p>${esc(desc)}</p>
      <div class="botoes"><button class="btn" data-acao="fechar">Fechar</button>
      ${est.fase === 'loja' ? `<button class="btn descartar" data-acao="vender-pet" data-uid="${p.uid}">Vender por $${J.precoVenda(p)}</button>` : ''}
      ${d.automatico ? '' : `<button class="btn jogar" data-acao="usar-pet" data-uid="${p.uid}">Usar</button>`}</div>`);
  },
  'usar-pet': (el) => { fecharModal(); som.maisMult(); depois(J.usarPetisco(est, Number(el.dataset.uid))); },
  'vender-pet': (el) => { fecharModal(); som.vender(); depois(J.venderPetisco(est, Number(el.dataset.uid))); },
  'som-liga': () => { prefs.som = !prefs.som; aplicarSom(); salvarPrefs(); telaOpcoes(); if (prefs.som) som.total(); },
  'musica-liga': () => { prefs.musica = !prefs.musica; aplicarSom(); salvarPrefs(); telaOpcoes(); },
  'vibrar-liga': () => { prefs.vibrar = !prefs.vibrar; salvarPrefs(); telaOpcoes(); vibrar(30); },
  'rapida-liga': () => { prefs.rapida = !prefs.rapida; salvarPrefs(); telaOpcoes(); },
};

document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-acao]');
  if (ocupado) { ocupado.pular = true; if (ocupado.acordar) ocupado.acordar(); return; }
  if (!el || el.disabled) return;
  if (e.target === modal) return fecharModal();
  const fn = acoes[el.dataset.acao];
  if (!SOM_PROPRIO.has(el.dataset.acao)) som.toque();
  if (fn) fn(el);
});
modal.addEventListener('click', (e) => { if (e.target === modal) fecharModal(); });
const SOM_PROPRIO = new Set(['carta', 'jogar', 'descartar', 'comprar', 'trocar-loja', 'desfazer', 'vender-ok', 'usar-pet', 'vender-pet', 'iniciar', 'som-liga']);

function aplicarSom() {
  configurarSom({ som: prefs.som, vol: prefs.volume });
  musica.configurar({ ligada: prefs.musica, volume: prefs.volMusica });
}

// Depois da jogada: som de rodada ganha ou perdida e o dinheiro da loja subindo.
function aposJogada(antes) {
  if (est.fase === 'loja' && antes.fase === 'rodada') {
    som.rodadaGanha(); vibrar([30, 50, 70]);
    const el = app.querySelector('.lousa .grande.ouro');
    if (el) setTimeout(() => contar(el, antes.dinheiro, est.dinheiro, 700, (n) => `$${n}`, () => som.moeda()), 450);
    const lousa = app.querySelector('.lousa');
    if (lousa) lousa.classList.add('carimbo');
  } else if (est.fase === 'fim') {
    if (est.resultado === 'vitoria') { som.partidaGanha(); vibrar([40, 60, 40, 60, 120]); } else { som.derrota(); vibrar(120); }
  }
}

document.addEventListener('input', (e) => {
  if (e.target.dataset.acao === 'volume-musica') {
    prefs.volMusica = Number(e.target.value); aplicarSom(); salvarPrefs();
    return;
  }
  if (e.target.dataset.acao === 'volume') {
    prefs.volume = Number(e.target.value); aplicarSom(); salvarPrefs(); som.moeda();
    return;
  }
  if (e.target.dataset.acao === 'escala') {
    prefs.escala = Number(e.target.value);
    document.documentElement.style.setProperty('--escala', prefs.escala);
    const v = document.getElementById('esc-val');
    if (v) v.textContent = `${Math.round(prefs.escala * 100)}%`;
    salvarPrefs();
  }
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') fecharModal();
});

prefs = { ...prefs, ...ler(CHAVE_PREF, {}) };
musica.ligar(nucleo);
aplicarSom();
desenhar();
