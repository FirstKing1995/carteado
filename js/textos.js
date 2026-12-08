// Tradução: t('chave.dentro.do.arquivo', { n: 3 }) devolve o texto com os valores trocados.
// Hoje só há português; o inglês entra como textos/en.js com as mesmas chaves.
import pt from './textos/pt.js';

const IDIOMAS = { pt };
let atual = pt;

export function definirIdioma(codigo) { if (IDIOMAS[codigo]) atual = IDIOMAS[codigo]; }

export function t(chave, vars) {
  const v = chave.split('.').reduce((o, k) => (o == null ? undefined : o[k]), atual);
  if (v === undefined) return chave;
  if (typeof v !== 'string') return v;
  return vars ? v.replace(/\{(\w+)\}/g, (_, k) => (vars[k] ?? '')) : v;
}
