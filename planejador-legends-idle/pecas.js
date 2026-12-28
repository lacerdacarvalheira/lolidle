// Pedaços de tela usados no painel e na página. Todo texto entra como texto, nunca como HTML.
const el = (tag, attrs, ...filhos) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k === 'class') e.className = v; else if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else e.setAttribute(k, v === true ? '' : v);
  }
  e.append(...filhos.flat().filter((f) => f !== null && f !== undefined && f !== false)); return e;
};
const letra = (i) => el('span', { class: 'letra', 'data-l': i.letra, 'aria-hidden': 'true' }, i.letra);
const nomeRef = (i) => [i.item, el('span', { class: 'so-leitor' }, ' ' + i.letra), i.refino ? [' ', el('span', { class: 'refino' }, '+' + i.refino)] : null].flat();
const QUANTAS = ['Nenhuma', 'Uma', 'Duas', 'Três', 'Quatro', 'Cinco', 'Seis', 'Sete', 'Oito', 'Nove', 'Dez'];
const trocasTexto = (n) => (QUANTAS[n] || n) + (n > 1 ? ' trocas' : ' troca');
const xpHora = (c) => PLANO.curto(c.real || c.conta);
const selo = (c) => (c.trocas.length ? { t: PLANO.pct(c.g), c: 'ganho' } : c.teste ? { t: 'Testar', c: 'ganho' } : { t: 'Completo', c: 'calmo' });
const deOnde = (i) => (i.vem && i.vem !== 'Mochila' ? 'vem de ' + i.vem : '');
