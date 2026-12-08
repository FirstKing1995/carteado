// Arte do realinhamento (07/12/2026): Gemini, folhas em arte-bruta/ (curingas-1..3, viloes-4).
// Quais ilustrações já existem em site/img. Atualizar quando entrar arte nova.
// A arte antiga (cordel de boteco) fica em img/fregueses e img/chefes, fora de uso desde o realinhamento de 07/12.
export const RETRATOS = new Set(['benzedeira', 'bombeiro', 'carteiro', 'casal_forro', 'contadora', 'cozinheiro', 'dona_neide', 'dono_banca', 'fofoqueira', 'garcom', 'gari', 'goleiro', 'karaoke', 'mecanico', 'pagodeiro', 'pescador', 'poeta', 'porteiro', 'sambista', 'seu_ze', 'taxista', 'tia_bolo', 'torcedor', 'violeiro', 'vovo_domino']);
export const retratoDe = (id) => (RETRATOS.has(id) ? `img/curingas/${id}.webp` : null);
export const iniciais = (nome) => nome.replace(/^(O|A|Os|As)\s+/i, '').split(/\s+/).slice(0, 2).map(p => p[0]).join('').toUpperCase();
export const CHEFES_ARTE = new Set(['chuva', 'cobrador', 'dono_ponto', 'fiscal', 'juiz', 'sogra', 'vizinho']);
export const retratoChefe = (id) => (CHEFES_ARTE.has(id) ? `img/viloes/${id}.webp` : null);
