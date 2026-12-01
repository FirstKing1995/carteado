// Quais ilustrações já existem em site/img. Atualizar quando entrar arte nova.
export const RETRATOS = new Set(['seu_ze', 'garcom', 'dona_neide', 'pagodeiro', 'sambista', 'torcedor', 'pescador', 'fofoqueira', 'vovo_domino', 'karaoke', 'taxista', 'contadora', 'mecanico', 'porteiro', 'tia_bolo', 'violeiro', 'cozinheiro', 'goleiro', 'gari', 'benzedeira', 'carteiro', 'dono_banca', 'poeta', 'bombeiro', 'casal_forro']);
export const CAPA = 'img/capa.webp';
export const retratoDe = (id) => (RETRATOS.has(id) ? `img/fregueses/${id}.webp` : null);
export const iniciais = (nome) => nome.split(/\s+/).filter(p => p.length > 2 || /^[A-ZÀ-Ú]/.test(p)).slice(0, 2).map(p => p[0]).join('').toUpperCase();
export const CHEFES_ARTE = new Set(['fiscal', 'sogra', 'cobrador', 'chuva', 'vizinho', 'juiz', 'dono_ponto']);
export const retratoChefe = (id) => (CHEFES_ARTE.has(id) ? `img/chefes/${id}.webp` : null);
