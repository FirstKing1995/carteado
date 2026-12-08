// Tela do Carteado: desenha o estado e liga os toques às ações de jogo.js.
// Nomes internos antigos: "fregueses" são os curingas e "petiscos" são os selos. Todo texto vem de textos/pt.js.
import * as J from './jogo.js';
import { MAOS, TIPOS_MAO, SIMBOLO, rotulo, baseDaMao, maoMaisUsada, ehFigura } from './regras.js';
import { FREGUESES, PETISCOS, CHEFES } from './dados.js';
import { retratoDe, iniciais, retratoChefe } from './arte.js';
import { som, vibrar as vibrarBruto, configurar as configurarSom, nucleo } from './som.js';
import { musica } from './musica.js';
import { animarJogada, animarDescarte, contar, controle } from './anima.js';
import { t } from './textos.js';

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
const inicioSessao = Date.now();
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
const mostraMult = (m) => String(Math.round(m * 100) / 100).replace('.', ',');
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
const botao = (acao, texto, classe = '', extra = '') => `<button class="btn ${classe}" data-acao="${acao}" ${extra}>${texto}</button>`;

// ---------- Peças ----------
function cartaHTML(c, extra = '', i = 0, total = 1) {
  const verm = c.naipe === 'copas' || c.naipe === 'ouros';
  const d = i - (total - 1) / 2;
  const meio = ehFigura(c.v) ? `<span class="fig">${rotulo(c.v)}</span>` : SIMBOLO[c.naipe];
  return `<button class="carta ${verm ? 'vermelha' : ''} ${extra}" data-acao="carta" data-uid="${c.uid}"
    style="--d:${d};z-index:${i + 1}" aria-label="${rotulo(c.v)} ${c.naipe}">
    <span class="v">${rotulo(c.v)}<small>${SIMBOLO[c.naipe]}</small></span>
    <span class="n">${meio}</span></button>`;
}

// Carta de curinga: arte própria quando existe; sem arte, um emblema com as iniciais
function curingaHTML(f, acao, id = f.id) {
  const d = FREGUESES[id];
  const url = retratoDe(id);
  const acumulado = f && f.n ? `<span class="acum">+${f.n}</span>` : '';
  return `<button class="fregues esp raridade-${d.raridade}" style="--c:${d.cor}" data-acao="${acao}" ${f ? `data-uid="${f.uid}"` : ''} aria-label="${esc(d.nome)}">
    <span class="arte" ${url ? `style="background-image:url(${url})"` : ''}>${url ? '' : `<i>${esc(iniciais(d.nome))}</i>`}</span>
    <span class="raro">${t(`raridade.${d.raridade}`)}</span>${acumulado}</button>`;
}

function seloHTML(p, acao) {
  const d = PETISCOS[p.id];
  return `<button class="selo-carta ${d.especial ? 'especial' : ''}" data-acao="${acao}" data-uid="${p.uid}" aria-label="${esc(d.nome)}">
    <span>${d.mao ? esc(MAOS[d.mao].nome) : esc(d.nome)}</span></button>`;
}

function dica(chave) {
  if (prefs.dicasVistas[chave]) return '';
  return `<div class="dica"><span>${t(`ui.dica_${chave}`)}</span><button data-acao="dica-ok" data-chave="${chave}">${t('ui.entendi')}</button></div>`;
}

function topo() {
  const r = est.rodada;
  const meta = r ? r.meta : J.metaDaRodada(est);
  const chefe = est.rodadaIdx === 2;
  return `<div class="topo">
    <div class="meta-box ${chefe ? 'chefe' : ''}"><span class="ficha"></span>
      <div><small>${esc(J.NOMES_RODADA[est.rodadaIdx])} · ${t('ui.nivel_de', { n: est.nivel, total: est.nivelMax })}</small>
      <b>${fmt(meta)}</b></div>
      <span class="premio">+$${J.premioDaRodada(est, est.rodadaIdx)}</span></div>
    <div class="dinheiro-box"><small>${t('ui.dinheiro')}</small><b class="dinheiro">$${est.dinheiro}</b></div>
  </div>`;
}

function faixaCuringas(acao) {
  const cartas = [];
  for (let i = 0; i < J.MAX_FREGUESES; i++) {
    const f = est.fregueses[i];
    cartas.push(f ? curingaHTML(f, acao) : '<div class="vaga"></div>');
  }
  const selos = [];
  for (let i = 0; i < J.MAX_PETISCOS; i++) {
    const p = est.petiscos[i];
    selos.push(p ? seloHTML(p, 'ver-petisco') : '<div class="vaga selo-vaga"></div>');
  }
  return `<div class="rotulo"><span>${t('ui.curingas')}</span><span>${est.fregueses.length}/${J.MAX_FREGUESES}</span></div>
    <div class="especiais">${cartas.join('')}</div>
    <div class="linha-selos"><span class="rotulo-mini">${t('ui.selos')}</span>${selos.join('')}
      <button class="btn mini" data-acao="colecao">${t('ui.como_funciona')}</button>
      <button class="btn mini" data-acao="pausar">${t('ui.pausar')}</button></div>`;
}

// ---------- Telas ----------
function telaMenu() {
  const save = carregarSave();
  const leque = [['A', '♠', ''], ['K', '♥', 'vermelha'], ['Q', '♦', 'vermelha'], ['J', '♣', '']]
    .map(([v, n, c], i) => `<span class="carta deco ${c}" style="--i:${i}"><span class="v">${v}<small>${n}</small></span><span class="n">${n}</span></span>`).join('');
  app.innerHTML = `
    <section class="capa">
      <div class="leque">${leque}</div>
      <h1 class="logo">${t('jogo.nome')}</h1>
      <p>${t('jogo.chamada')}</p>
    </section>
    <div class="menu">
      ${save ? botao('continuar', `${t('ui.continuar')}<small>${t('ui.continuar_sub', { n: save.nivel, semente: esc(save.semente) })}</small>`, 'ouro') : ''}
      ${botao('nova', `${t('ui.nova')}<small>${t('ui.nova_sub')}</small>`, 'azul', 'data-modo="normal"')}
      ${botao('nova', `${t('ui.rapida')}<small>${t('ui.rapida_sub')}</small>`, '', 'data-modo="rapida"')}
      ${botao('nova', `${t('ui.diaria')}<small>${t('ui.diaria_sub')}</small>`, 'vermelho', 'data-modo="diario"')}
      ${botao('semente', t('ui.jogar_semente'))}
      <div class="tres">${botao('historico', t('ui.historico'), 'mini')}${botao('colecao', t('ui.colecao'), 'mini')}${botao('opcoes', t('ui.opcoes'), 'mini')}</div>
    </div>
    <p class="rodape">${t('jogo.rodape')}</p>`;
}

function telaEscolha() {
  const cards = [0, 1, 2].map(i => {
    const classe = i < est.rodadaIdx ? 'feita' : i === est.rodadaIdx ? 'atual' : '';
    return `<div class="rodada-card ${classe} ${i === 2 ? 'chefe' : ''}"><small>${esc(J.NOMES_RODADA[i])}</small><b>${fmt(J.metaDaRodada(est, i))}</b><span>+$${J.premioDaRodada(est, i)}</span></div>`;
  }).join('');
  const ch = CHEFES[est.chefe];
  const anulado = J.temFregues(est, 'benzedeira');
  const img = retratoChefe(est.chefe);
  app.innerHTML = `
    ${topo()}
    ${faixaCuringas('ver-fregues')}
    <section class="painel">
      <h2>${t('ui.nivel', { n: est.nivel })}</h2>
      <div class="rodadas">${cards}</div>
      <div class="chefe-box">
        <div class="chefe-arte" ${img ? `style="background-image:url(${img})"` : ''}></div>
        <div><small>${t('ui.chefe_do_nivel')}</small><b>${esc(ch.nome)}</b>${anulado ? ` <span class="ok">(${t('ui.anulado')})</span>` : ''}
          <p>${esc(ch.regra)}</p><p class="como">${t('ui.como_vencer')}: ${esc(ch.como)}</p></div>
      </div>
      ${!est.trocaChefeUsada ? botao('trocar-chefe', t('ui.trocar_chefe', { valor: J.PRECO_TROCA_CHEFE }), 'mini largo') : ''}
    </section>
    ${est.rodadaIdx === 2 ? dica('chefe') : ''}
    ${botao('iniciar', t('ui.comecar', { rodada: J.NOMES_RODADA[est.rodadaIdx] }), 'azul grande')}
    <p class="sub">${t('ui.semente')}: <span class="semente">${esc(est.semente)}</span></p>`;
}

function placarHTML() {
  const r = est.rodada;
  const sel = J.cartasSelecionadas(est);
  const pct = Math.min(100, (100 * r.pontos) / r.meta);
  const res = sel.length ? J.calcularJogada(est, sel) : null;
  let nome = '&nbsp;', pts = 0, mult = 0, total = '', rodape = '';
  if (res) {
    const falta = r.meta - r.pontos;
    nome = `${esc(res.nome)} <i>${t('ui.nivel', { n: est.niveisMao[res.tipo] })}</i>`;
    pts = fmt(res.pts); mult = mostraMult(res.mult); total = fmt(res.total);
    rodape = `<span class="${res.total >= falta ? 'ok' : ''}">${res.total >= falta ? t('ui.bate_meta') : t('ui.ainda_faltam', { n: fmt(falta - res.total) })}</span>
      <button class="btn mini" data-acao="detalhe">${t('ui.ver_conta')}</button>`;
  } else {
    const mais = maoMaisUsada(est.usosMao);
    rodape = `<span>${r.ultimaJogada ? t('ui.ultima', { mao: esc(r.ultimaJogada.nome), total: fmt(r.ultimaJogada.total) }) : t('ui.escolha_cartas', { n: J.maxCartasJogada(est) })}</span>
      ${mais && J.chefeAtivo(est) === 'juiz' ? `<span class="aviso-chefe">${t('ui.juiz_corta', { mao: esc(MAOS[mais].nome) })}</span>` : ''}`;
  }
  return `<section class="placar previa">
    <div class="linha"><span class="pontos">${fmt(r.pontos)}</span><span class="nome-mao">${nome}</span></div>
    <div class="barra"><i style="width:${pct}%"></i></div>
    <div class="conta"><span class="pts">${pts}</span><span class="x">×</span><span class="mult">${mult}</span><span class="tot">${total}</span></div>
    <div class="cont">
      <div class="j"><small>${t('ui.maos')}</small><b>${r.jogadas}</b></div>
      <div class="d"><small>${t('ui.descartes')}</small><b>${r.descartes}</b></div>
      <div class="rod">${rodape}</div>
    </div>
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
    ${topo()}
    ${placarHTML()}
    ${faixaCuringas('ver-fregues')}
    ${dica('rodada')}
    <div class="mesa">
      <div class="mao ${mao.length > 7 ? 'apertada' : ''}">${cartas}</div>
      <div class="acoes">
        ${botao('jogar', `${t('ui.jogar_mao')}<small>${t('ui.restantes', { n: r.jogadas })}</small>`, 'azul', !sel.length ? 'disabled' : '')}
        <div class="ordenar">${botao('ordenar', t('ui.valor'), 'mini', 'data-por="valor"')}${botao('ordenar', t('ui.naipe'), 'mini', 'data-por="naipe"')}</div>
        ${botao('descartar', `${t('ui.descartar')}<small>${t('ui.restantes', { n: r.descartes })}</small>`, 'vermelho', !sel.length || !r.descartes ? 'disabled' : '')}
      </div>
      <p class="sub">${t('ui.semente')}: <span class="semente">${esc(est.semente)}</span> · ${t('ui.baralho', { n: r.pilha.length })}</p>
    </div>`;
}

function telaLoja() {
  const L = est.loja;
  const pg = est.ultimoPagamento;
  const itens = L.itens.map((it, i) => {
    const ehCuringa = it.tipo === 'fregues';
    const d = ehCuringa ? FREGUESES[it.id] : PETISCOS[it.id];
    const desc = ehCuringa ? d.desc() : d.mao ? t('selo_sobe', { mao: MAOS[d.mao].nome }) : d.desc;
    const carta = ehCuringa ? curingaHTML(null, 'nada', it.id) : `<div class="selo-carta grande ${d.especial ? 'especial' : ''}"><span>${d.mao ? esc(MAOS[d.mao].nome) : esc(d.nome)}</span></div>`;
    return `<div class="item ${it.comprado ? 'comprado' : ''}">
      ${it.garantido ? `<span class="selo-tag">${t('ui.escolhido')}</span>` : ''}
      ${carta}
      <div class="info"><b>${esc(d.nome)}</b><p>${esc(desc)}</p>
      <button class="btn mini ouro" data-acao="comprar" data-i="${i}" ${it.comprado || est.dinheiro < it.preco ? 'disabled' : ''}>${it.comprado ? t('ui.comprado') : t('ui.comprar', { valor: it.preco })}</button></div>
    </div>`;
  }).join('');
  const extra = pg && pg.extra ? t('ui.recebeu_extra', { n: pg.extra }) : '';
  app.innerHTML = `
    <section class="painel loja-topo">
      <div class="linha"><h2>${t('ui.loja')}</h2><b class="dinheiro grande">$${est.dinheiro}</b></div>
      ${pg ? `<p class="sub">${t('ui.recebeu', { total: pg.total, premio: pg.premio, sobras: pg.sobras, juros: pg.juros, extra })}</p>` : ''}
    </section>
    ${faixaCuringas('vender-fregues')}
    ${dica('loja')}
    <div class="itens">${itens}</div>
    <div class="dois">
      ${botao('trocar-loja', `${t('ui.trocar_loja')}<small>$${L.precoTroca}</small>`, 'vermelho', est.dinheiro < L.precoTroca ? 'disabled' : '')}
      ${botao('desfazer', t('ui.desfazer_venda'), '', !L.vendidos.length ? 'disabled' : '')}
    </div>
    ${botao('sair-loja', t('ui.proxima_rodada'), 'azul grande')}`;
}

function telaFim() {
  const venceu = est.resultado === 'vitoria';
  const mais = maoMaisUsada(est.usosMao);
  app.innerHTML = `
    <section class="painel fim">
      <h1 class="logo">${venceu ? t('ui.venceu') : t('ui.fim_partida')}</h1>
      <table class="tabela">
        <tr><td>${t('ui.chegou_ate')}</td><td>${t('ui.nivel', { n: est.nivel })}, ${esc(J.NOMES_RODADA[est.rodadaIdx])}</td></tr>
        <tr><td>${t('ui.maior_mao')}</td><td>${fmt(est.stats.maiorJogada)}</td></tr>
        <tr><td>${t('ui.mao_mais_usada')}</td><td>${mais ? MAOS[mais].nome : '-'}</td></tr>
        <tr><td>${t('ui.rodadas_vencidas')}</td><td>${est.stats.rodadasVencidas}</td></tr>
        <tr><td>${t('ui.semente')}</td><td class="semente">${esc(est.semente)}</td></tr>
      </table>
      <p class="sub">${t('ui.curingas_na_mesa', { lista: est.fregueses.map(f => esc(FREGUESES[f.id].nome)).join(', ') || t('ui.nenhum') })}</p>
    </section>
    ${botao('nova', t('ui.jogar_de_novo'), 'azul grande', `data-modo="${est.modo}"`)}
    ${botao('repetir', t('ui.repetir_semente'))}
    ${botao('menu', t('ui.menu'), 'mini')}`;
}

function telaHistorico() {
  const hist = ler(CHAVE_HIST, []);
  const linhas = hist.map(h => `<div><b>${h.resultado === 'vitoria' ? t('ui.hist_venceu') : t('ui.hist_parou', { n: h.nivel })}</b> · ${t(`ui.modos.${h.modo}`)} · ${new Date(h.data).toLocaleDateString()}<br>
    <span class="sub">${t('ui.hist_linha', { maior: fmt(h.maiorJogada), mao: h.maoMaisUsada ? MAOS[h.maoMaisUsada].nome : '-' })} <span class="semente">${esc(h.semente)}</span></span></div>`).join('');
  app.innerHTML = `<section class="painel"><h2>${t('ui.hist_titulo')}</h2><p class="sub">${t('ui.hist_sub')}</p></section>
    <div class="lista-hist">${linhas || `<div>${t('ui.hist_vazio')}</div>`}</div>
    ${botao('menu', t('ui.voltar'))}`;
}

function telaColecao() {
  const maos = TIPOS_MAO.map(tp => {
    const n = est ? est.niveisMao[tp] : 1;
    const b = baseDaMao(tp, n);
    return `<tr><td>${MAOS[tp].nome}${est ? ` (${t('ui.nivel', { n })})` : ''}</td><td>${b.pts} × ${b.mult}</td></tr>`;
  }).join('');
  const curingas = Object.entries(FREGUESES).map(([id, d]) => `<tr><td><b>${esc(d.nome)}</b> · $${d.preco}<br><span class="sub">${esc(d.desc())}</span></td></tr>`).join('');
  const chefes = Object.values(CHEFES).map(c => `<tr><td><b>${esc(c.nome)}</b>: ${esc(c.regra)}<br><span class="sub">${esc(c.como)}</span></td></tr>`).join('');
  const selos = Object.values(PETISCOS).map(p => `<tr><td><b>${esc(p.nome)}</b>${p.mao ? '' : `: ${esc(p.desc)}`}</td></tr>`).join('');
  abrirModal(`<h3>${t('ui.como_funciona')}</h3>
    <p>${t('ui.colecao_intro')}</p>
    <h3>${t('ui.maos')}</h3><table class="tabela">${maos}</table>
    <h3>${t('ui.curingas')}</h3><table class="tabela">${curingas}</table>
    <h3>${t('ui.selos')}</h3><table class="tabela">${selos}</table>
    <h3>${t('rodadas')[2]}</h3><table class="tabela">${chefes}</table>
    <div class="botoes">${botao('fechar', t('ui.fechar'))}</div>`);
}

function telaOpcoes() {
  const liga = (acao, nome, ligado, f = false) => botao(acao, `${nome} ${ligado ? t(f ? 'ui.ligada' : 'ui.ligado') : t(f ? 'ui.desligada' : 'ui.desligado')}`, `mini ${ligado ? 'ouro' : ''}`);
  abrirModal(`<h3>${t('ui.opcoes')}</h3>
    <label>${t('ui.opcoes_texto')} <b id="esc-val">${Math.round(prefs.escala * 100)}%</b>
      <input type="range" min="0.85" max="1.4" step="0.05" value="${prefs.escala}" data-acao="escala"></label>
    <p>${t('ui.som_vibracao')}</p>
    <div class="botoes esquerda">
      ${liga('som-liga', t('ui.som'), prefs.som)}${liga('vibrar-liga', t('ui.vibracao'), prefs.vibrar, true)}
      ${botao('rapida-liga', `${t('ui.conta')} ${prefs.rapida ? t('ui.conta_rapida') : t('ui.conta_normal')}`, `mini ${prefs.rapida ? 'ouro' : ''}`)}
    </div>
    <label>${t('ui.vol_efeitos')} <input type="range" min="0" max="1" step="0.05" value="${prefs.volume}" data-acao="volume" ${prefs.som ? '' : 'disabled'}></label>
    <div class="botoes esquerda">${liga('musica-liga', t('ui.musica'), prefs.musica, true)}</div>
    <label>${t('ui.vol_musica')} <input type="range" min="0" max="1" step="0.05" value="${prefs.volMusica}" data-acao="volume-musica" ${prefs.musica ? '' : 'disabled'}></label>
    <p>${t('ui.lembrete')}</p>
    <div class="botoes esquerda">
      ${[0, 30, 60].map(m => botao('lembrete', m ? t('ui.minutos', { n: m }) : t('ui.lembrete_off'), `mini ${prefs.lembrete === m ? 'ouro' : ''}`, `data-min="${m}"`)).join('')}
    </div>
    <p class="sub">${t('ui.salvo')}</p>
    <div class="botoes">${botao('reset-dicas', t('ui.dicas_de_novo'), 'mini')}${botao('fechar', t('ui.fechar'), 'azul')}</div>`);
}

function desenhar() {
  document.documentElement.style.setProperty('--escala', prefs.escala);
  // Rodada de chefe (e a tela que a anuncia) deixa a música mais tensa
  const tenso = est && tela !== 'menu' && ((est.fase === 'rodada' && J.chefeAtivo(est)) || (est.fase === 'escolha' && est.rodadaIdx === 2));
  musica.clima(tenso ? 'chefe' : 'calma');
  document.body.classList.toggle('modo-chefe', !!tenso);
  if (tela === 'historico') return telaHistorico();
  if (!est || tela === 'menu') return telaMenu();
  if (est.fase !== 'rodada') maoVista = new Set();
  if (est.fase === 'escolha') return telaEscolha();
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
    abrirModal(`<h3>${t('ui.pausa_lembrete_titulo')}</h3><p>${t('ui.pausa_lembrete', { n: total })}</p>
      <div class="botoes">${botao('menu-fechar', t('ui.parar'))}${botao('fechar', t('ui.mais_uma'), 'azul')}</div>`);
  }
}

function mostrarDetalhe() {
  const res = J.calcularJogada(est, J.cartasSelecionadas(est));
  const linhas = res.passos.map(p => {
    const partes = [];
    if (p.pts) partes.push(t('ui.pontos_n', { n: `${p.pts > 0 ? '+' : ''}${p.pts}` }));
    if (p.mult) partes.push(t('ui.mult_n', { n: `${p.mult > 0 ? '+' : ''}${p.mult}` }));
    if (p.xmult) partes.push(t('ui.xmult_n', { n: mostraMult(p.xmult) }));
    return `<tr><td>${esc(p.fonte)}</td><td>${partes.join(', ')}</td></tr>`;
  }).join('');
  abrirModal(`<h3>${t('ui.conta_titulo')}</h3><table class="tabela">${linhas}
    <tr><td><b>${t('ui.total')}</b></td><td><b>${fmt(res.pts)} × ${mostraMult(res.mult)} = ${fmt(res.total)}</b></td></tr></table>
    <div class="botoes">${botao('fechar', t('ui.fechar'))}</div>`);
}

function modalCuringa(f, vender) {
  const d = FREGUESES[f.id];
  abrirModal(`<div class="curinga-grande">${curingaHTML(f, 'nada')}</div>
    <h3>${esc(d.nome)}</h3><p>${esc(d.desc(f))}</p>${vender ? '' : `<p class="sub">${t('ui.vender_na_loja')}</p>`}
    <div class="botoes">${botao('fechar', t('ui.fechar'))}${vender ? botao('vender-ok', t('ui.vender_por', { valor: J.precoVenda(f) }), 'vermelho', `data-uid="${f.uid}"`) : ''}</div>`);
}

const acoes = {
  nada: () => {},
  nova: (el) => { est = J.novaPartida({ modo: el.dataset.modo }); tela = 'jogo'; depois(est.modo === 'diario' ? t('ui.desafio_do_dia', { semente: est.semente }) : null); },
  continuar: () => { est = carregarSave(); tela = 'jogo'; depois(t('ui.retomada')); },
  repetir: () => { est = J.novaPartida({ modo: est.modo, semente: est.semente }); tela = 'jogo'; depois(); },
  semente: () => abrirModal(`<h3>${t('ui.semente_titulo')}</h3><p>${t('ui.semente_texto')}</p>
    <input class="campo" id="campo-semente" maxlength="20" placeholder="${t('ui.semente_ex')}">
    <div class="botoes">${botao('fechar', t('ui.cancelar'))}${botao('semente-ok', t('ui.jogar'), 'azul')}</div>`),
  'semente-ok': () => {
    const s = document.getElementById('campo-semente').value.trim();
    if (!s) return;
    fecharModal(); est = J.novaPartida({ semente: s }); tela = 'jogo'; depois();
  },
  menu: () => { tela = 'menu'; fecharModal(); depois(); },
  'menu-fechar': () => { tela = 'menu'; fecharModal(); depois(); },
  pausar: () => abrirModal(`<h3>${t('ui.pausa_titulo')}</h3><p>${t('ui.pausa_texto')}</p>
    <div class="botoes">${botao('menu-fechar', t('ui.ir_menu'))}${botao('opcoes', t('ui.opcoes'))}${botao('fechar', t('ui.voltar_jogo'), 'azul')}</div>`),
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
  'ver-fregues': (el) => modalCuringa(est.fregueses.find(x => x.uid === Number(el.dataset.uid)), false),
  'vender-fregues': (el) => modalCuringa(est.fregueses.find(x => x.uid === Number(el.dataset.uid)), true),
  'vender-ok': (el) => { fecharModal(); som.vender(); depois(J.venderFregues(est, Number(el.dataset.uid))); },
  'ver-petisco': (el) => {
    const p = est.petiscos.find(x => x.uid === Number(el.dataset.uid));
    const d = PETISCOS[p.id];
    const desc = d.mao ? t('selo_detalhe', { mao: MAOS[d.mao].nome, de: est.niveisMao[d.mao], para: est.niveisMao[d.mao] + (J.temFregues(est, 'cozinheiro') ? 2 : 1) }) : d.desc;
    abrirModal(`<h3>${esc(d.nome)}</h3><p>${esc(desc)}</p>
      <div class="botoes">${botao('fechar', t('ui.fechar'))}
      ${est.fase === 'loja' ? botao('vender-pet', t('ui.vender_por', { valor: J.precoVenda(p) }), 'vermelho', `data-uid="${p.uid}"`) : ''}
      ${d.automatico ? '' : botao('usar-pet', t('ui.usar'), 'azul', `data-uid="${p.uid}"`)}</div>`);
  },
  'usar-pet': (el) => { fecharModal(); som.maisMult(); depois(J.usarPetisco(est, Number(el.dataset.uid))); },
  'vender-pet': (el) => { fecharModal(); som.vender(); depois(J.venderPetisco(est, Number(el.dataset.uid))); },
  'som-liga': () => { prefs.som = !prefs.som; aplicarSom(); salvarPrefs(); telaOpcoes(); if (prefs.som) som.total(); },
  'musica-liga': () => { prefs.musica = !prefs.musica; aplicarSom(); salvarPrefs(); telaOpcoes(); },
  'vibrar-liga': () => { prefs.vibrar = !prefs.vibrar; salvarPrefs(); telaOpcoes(); vibrar(30); },
  'rapida-liga': () => { prefs.rapida = !prefs.rapida; salvarPrefs(); telaOpcoes(); },
};

const SOM_PROPRIO = new Set(['carta', 'jogar', 'descartar', 'comprar', 'trocar-loja', 'desfazer', 'vender-ok', 'usar-pet', 'vender-pet', 'iniciar', 'som-liga', 'nada']);

document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-acao]');
  if (ocupado) { ocupado.pular = true; if (ocupado.acordar) ocupado.acordar(); return; }
  if (!el || el.disabled) return;
  const fn = acoes[el.dataset.acao];
  if (!SOM_PROPRIO.has(el.dataset.acao)) som.toque();
  if (fn) fn(el);
});
modal.addEventListener('click', (e) => { if (e.target === modal) fecharModal(); });

function aplicarSom() {
  configurarSom({ som: prefs.som, vol: prefs.volume });
  musica.configurar({ ligada: prefs.musica, volume: prefs.volMusica });
}

// Depois da mão: som de rodada ganha ou perdida e o dinheiro da loja subindo.
function aposJogada(antes) {
  if (est.fase === 'loja' && antes.fase === 'rodada') {
    som.rodadaGanha(); vibrar([30, 50, 70]);
    const el = app.querySelector('.loja-topo .dinheiro');
    if (el) setTimeout(() => contar(el, antes.dinheiro, est.dinheiro, 700, (n) => `$${n}`, () => som.moeda()), 450);
    const topoLoja = app.querySelector('.loja-topo');
    if (topoLoja) topoLoja.classList.add('carimbo');
  } else if (est.fase === 'fim') {
    if (est.resultado === 'vitoria') { som.partidaGanha(); vibrar([40, 60, 40, 60, 120]); } else { som.derrota(); vibrar(120); }
  }
}

document.addEventListener('input', (e) => {
  const acao = e.target.dataset.acao;
  if (acao === 'volume-musica') { prefs.volMusica = Number(e.target.value); aplicarSom(); salvarPrefs(); return; }
  if (acao === 'volume') { prefs.volume = Number(e.target.value); aplicarSom(); salvarPrefs(); som.moeda(); return; }
  if (acao === 'escala') {
    prefs.escala = Number(e.target.value);
    document.documentElement.style.setProperty('--escala', prefs.escala);
    const v = document.getElementById('esc-val');
    if (v) v.textContent = `${Math.round(prefs.escala * 100)}%`;
    salvarPrefs();
  }
});
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') fecharModal(); });

document.documentElement.lang = 'pt-BR';
document.title = t('jogo.nome');
prefs = { ...prefs, ...ler(CHAVE_PREF, {}) };
musica.ligar(nucleo);
aplicarSom();
desenhar();
