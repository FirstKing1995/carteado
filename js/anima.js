// Animações do Carteado. A conta da jogada passa carta por carta e freguês por freguês,
// com som em cada passo. Um toque na tela durante a animação pula para o fim.

export function controle() {
  return { pular: false, acordar: null };
}

function esperar(ms, ctl) {
  return new Promise((ok) => {
    if (ctl.pular || ms <= 0) return ok();
    const t = setTimeout(ok, ms);
    ctl.acordar = () => { clearTimeout(t); ok(); };
  });
}

function reiniciarAnim(el, classe) {
  if (!el) return;
  el.classList.remove(classe);
  void el.offsetWidth; // força o navegador a recomeçar a animação
  el.classList.add(classe);
}

// Etiqueta que sobe do elemento e some ("+11", "+4 mult", "x2").
export function flutuar(el, texto, tipo = 'pts') {
  if (!el) return;
  const r = el.getBoundingClientRect();
  const s = document.createElement('span');
  s.className = `flutua ${tipo}`;
  s.textContent = texto;
  s.style.left = `${r.left + r.width / 2}px`;
  s.style.top = `${r.top + Math.min(24, r.height / 3)}px`;
  s.style.setProperty('--giro', `${(Math.random() * 10 - 5).toFixed(1)}deg`);
  document.body.appendChild(s);
  setTimeout(() => s.remove(), 900);
}

// Conta um número de "de" até "ate" dentro do elemento.
export function contar(el, de, ate, ms, fmt, aoPasso) {
  return new Promise((ok) => {
    if (!el || de === ate || ms <= 0) { if (el) el.textContent = fmt(ate); return ok(); }
    const t0 = performance.now();
    let ultimo = 0;
    const passo = (t) => {
      const p = Math.min(1, (t - t0) / ms);
      const e = 1 - Math.pow(1 - p, 3);
      el.textContent = fmt(Math.round(de + (ate - de) * e));
      if (aoPasso && t - ultimo > 55 && p < 1) { ultimo = t; aoPasso(); }
      if (p < 1) requestAnimationFrame(passo); else ok();
    };
    requestAnimationFrame(passo);
  });
}

const mostraMult = (m) => String(Math.round(m * 100) / 100).replace('.', ',');

export async function animarJogada(res, rodada, { app, fmt, som, vibrar, ctl, velocidade = 1 }) {
  const lousa = app.querySelector('.previa');
  const elPts = lousa && lousa.querySelector('.conta .pts');
  const elMult = lousa && lousa.querySelector('.conta .mult');
  const elTotal = lousa && lousa.querySelector('.conta span:last-child');
  const mao = app.querySelector('.mao');
  const dur = (ms) => (ctl.pular ? 0 : ms / velocidade);

  if (lousa) lousa.classList.add('ao-vivo');
  if (elTotal) elTotal.textContent = '?';
  if (mao) mao.classList.add('jogando-mao');
  app.querySelectorAll('.carta.sel').forEach((c) => c.classList.add('jogando'));
  som.embaralhar(3);
  await esperar(dur(280), ctl);

  let pts = 0;
  let mult = 0;
  let notaCarta = 0;
  let i = 0;
  for (const e of res.sequencia) {
    if (e.tipo === 'mao') {
      pts = e.pts; mult = e.mult;
      if (elPts) { elPts.textContent = fmt(pts); reiniciarAnim(elPts, 'pula'); }
      if (elMult) { elMult.textContent = mostraMult(mult); reiniciarAnim(elMult, 'pula'); }
      if (!ctl.pular) som.toque();
      await esperar(dur(260), ctl);
      continue;
    }
    let alvo = null;
    if (e.tipo === 'carta') {
      alvo = app.querySelector(`.carta[data-uid="${e.uid}"]`);
      pts += e.pts;
      if (!ctl.pular) { reiniciarAnim(alvo, 'conta-carta'); flutuar(alvo, `+${e.pts}`, 'pts'); som.pontoCarta(notaCarta); }
      notaCarta++;
    } else if (e.tipo === 'chefe') {
      alvo = elMult;
      mult += e.mult;
      if (!ctl.pular) { flutuar(alvo, `${e.mult} mult`, 'mult'); som.erro(); }
    } else {
      alvo = app.querySelector(`.fregues[data-uid="${e.fuid}"]`);
      if (e.pts) pts += e.pts;
      if (e.mult) mult += e.mult;
      if (e.xmult) mult *= e.xmult;
      if (!ctl.pular) {
        reiniciarAnim(alvo, 'balanca');
        if (e.xmult) { flutuar(alvo, `x${mostraMult(e.xmult)}`, 'xmult'); som.vezesMult(); vibrar(15); }
        else if (e.mult) { flutuar(alvo, `${e.mult > 0 ? '+' : ''}${e.mult} mult`, 'mult'); som.maisMult(); }
        else if (e.pts) { flutuar(alvo, `${e.pts > 0 ? '+' : ''}${e.pts}`, 'pts'); som.maisPontos(); }
      }
    }
    if (elPts) { elPts.textContent = fmt(pts); if (e.pts && !ctl.pular) reiniciarAnim(elPts, 'pula'); }
    if (elMult) { elMult.textContent = mostraMult(mult); if ((e.mult || e.xmult) && !ctl.pular) reiniciarAnim(elMult, 'pula'); }
    // Começa calmo e acelera, para jogadas com muitos passos não cansarem.
    await esperar(dur(Math.max(120, 330 * Math.pow(0.88, i))), ctl);
    i++;
  }
  if (elPts) elPts.textContent = fmt(res.pts);
  if (elMult) elMult.textContent = mostraMult(res.mult);

  // Total: conta subindo, carimbo e rasqueado
  const falta = rodada.meta - rodada.pontos;
  await contar(elTotal, 0, res.total, dur(420), fmt, () => som.contagem());
  if (lousa) reiniciarAnim(lousa.querySelector('.conta'), 'carimbo');
  som.total(res.total >= falta);
  vibrar(res.total >= falta ? [20, 40, 30] : 20);

  // Placar sobe junto com a barra
  const placar = app.querySelector('.placar .pontos');
  const barra = app.querySelector('.placar .barra i');
  if (barra) barra.style.width = `${Math.min(100, (100 * (rodada.pontos + res.total)) / rodada.meta)}%`;
  await contar(placar, rodada.pontos, rodada.pontos + res.total, dur(480), fmt);
  await esperar(dur(380), ctl);
}

// Cartas descartadas voam para fora antes da mão ser redesenhada.
export async function animarDescarte(app, ctl, velocidade = 1) {
  const sel = [...app.querySelectorAll('.carta.sel')];
  sel.forEach((c, k) => { c.style.setProperty('--k', k); c.classList.add('saindo'); });
  await esperar(ctl.pular ? 0 : (260 + sel.length * 40) / velocidade, ctl);
}
