/* Carteado · passe de acesso da BRASA
   No endereço de venda (*.obrasa.com.br) o jogo só abre para quem tem o Carteado
   na biblioteca da BRASA. O botão Jogar da biblioteca abre o jogo com #brasa=<passe>;
   o passe fica guardado neste aparelho e é conferido na BRASA uma vez por dia.
   Sem internet, um passe conferido nos últimos 7 dias continua valendo.
   Em qualquer outro endereço (teste no GitHub Pages, localhost) o jogo abre livre. */
(function () {
  'use strict';
  var PRODUTO = 'carteado';
  var API = 'https://script.google.com/macros/s/AKfycbwYKNFZ3p5aLAUWiOKdCXCmlkWLGzMvPu9st4gQgpfCldQqgx425UWtisZflOouFajLXg/exec';
  var LOJA = 'https://obrasa.com.br/jogos.html';
  var CHAVE = 'brasa_passe_' + PRODUTO, OK = CHAVE + '_ok';
  var DIA = 864e5;

  var venda = /(^|\.)obrasa\.com\.br$/i.test(location.hostname) || /[?&]passe=1/.test(location.search);
  function ler(k) { try { return localStorage.getItem(k) || ''; } catch (e) { return ''; } }
  function gravar(k, v) { try { if (v) localStorage.setItem(k, v); else localStorage.removeItem(k); } catch (e) {} }

  // o passe chega no endereço: guarda e tira da barra (não fica no histórico nem em print)
  var m = /[#&]brasa=([^&]+)/.exec(location.hash);
  if (m) {
    var novo = decodeURIComponent(m[1]);
    if (novo !== ler(CHAVE)) gravar(OK, '');
    gravar(CHAVE, novo);
    var resto = location.hash.replace(/[#&]brasa=[^&]+/, '').replace(/^&/, '#');
    try { history.replaceState(null, '', location.pathname + location.search + (resto && resto !== '#' ? resto : '')); } catch (e) {}
  }
  if (!venda) return;

  var passe = ler(CHAVE), visto = Number(ler(OK)) || 0;
  if (passe && Date.now() - visto < DIA) return; // conferido hoje

  // trava a tela enquanto confere
  var veu = document.createElement('div');
  veu.setAttribute('role', 'dialog');
  veu.setAttribute('aria-modal', 'true');
  veu.style.cssText = 'position:fixed;inset:0;z-index:2147483000;display:grid;place-items:center;padding:24px;background:#100b07;color:#f0e6d2;font:16px/1.5 system-ui,sans-serif;text-align:center';
  function pintar(html) { veu.innerHTML = '<div style="max-width:420px;display:flex;flex-direction:column;gap:14px;align-items:center">' + html + '</div>'; }
  function botao(href, txt, cheio) {
    return '<a href="' + href + '" style="display:block;width:100%;padding:13px 18px;border-radius:4px;text-decoration:none;font-weight:700;' +
      (cheio ? 'background:#e2a72e;color:#1a1206' : 'border:1px solid rgba(226,167,46,.5);color:#f4c55a') + '">' + txt + '</a>';
  }
  pintar('<div style="width:34px;height:34px;border:3px solid rgba(226,167,46,.25);border-top-color:#e2a72e;border-radius:50%;animation:bp 0.9s linear infinite"></div><style>@keyframes bp{to{transform:rotate(360deg)}}</style><p>Conferindo o seu acesso na BRASA…</p>');
  (document.body || document.documentElement).appendChild(veu);
  if (!document.body) document.addEventListener('DOMContentLoaded', function () { document.body.appendChild(veu); });

  function liberar() { gravar(OK, String(Date.now())); veu.remove(); }
  function barrar(r) {
    r = r || {};
    var loja = r.store_url || LOJA + '#/jogo/' + PRODUTO, bib = r.library_url || LOJA + '#/biblioteca';
    pintar('<h1 style="font-size:1.6rem;margin:0;color:#f0e6d2">Carteado está na loja da BRASA</h1>' +
      '<p style="margin:0;color:#bba98c">Para jogar, o Carteado precisa estar na sua biblioteca. Se você já comprou, abra a biblioteca e toque em Jogar.</p>' +
      botao(bib, 'Abrir minha biblioteca', true) + botao(loja, 'Ver o jogo na loja', false) +
      (r.demo_url ? botao(r.demo_url, 'Jogar a demo grátis', false) : ''));
  }
  // mesmo sem passe pergunta à BRASA: a resposta traz os endereços certos da loja e da biblioteca
  fetch(API, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ action: 'gameAccess', product: PRODUTO, pass: passe }), redirect: 'follow' })
    .then(function (r) { return r.json(); })
    .then(function (res) {
      var d = res && res.ok ? res.data : null;
      if (d && d.access) liberar();
      else { gravar(OK, ''); if (d) gravar(CHAVE, ''); barrar(d); }
    }, function () {
      // sem internet: vale um passe conferido nos últimos 7 dias
      if (visto && Date.now() - visto < 7 * DIA) veu.remove();
      else pintar('<p>Não deu para conferir o seu acesso agora. Verifique a internet e tente de novo.</p><a href="" style="color:#f4c55a">Tentar de novo</a>');
    });
})();
