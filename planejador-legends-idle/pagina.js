// Página completa. Na extensão, acompanha o painel ao vivo. Como site, usa o arquivo salvo.
const $ = (id) => document.getElementById(id), LINHAS = 12;
let ordem = null, todas = false, contando = null, falhou = false, avaliados = {}, avaliando = false, ultimaResposta = null;
const chaveA = (a) => [PLANO.chave(a), a.faixa || '', a.preco, a.normal || ''].join('|');
const resumo = () => PLANO.analise && PLANO.analise.r;

// ---------- time
function desenhaTime() {
  const d = PLANO.dados, r = PLANO.emDia() ? resumo() : null, n = r ? r.campeoes.reduce((s, c) => s + c.trocas.length, 0) : 0, testes = r ? r.campeoes.filter((c) => c.teste).length : 0;
  $('t-time').textContent = !r ? 'Seu time' : n ? trocasTexto(n) + ' para fazer agora' : testes ? 'Nada certo para trocar, ' + (testes > 1 ? testes + ' testes' : 'um teste') + ' para fazer' : 'Seu time está completo';
  const soma = $('t-soma'); soma.replaceChildren();
  if (r && r.campeoes.length) {
    const xp = r.time.real || r.time.conta, a = r.campeoes.reduce((s, c) => s + c.g * (c.real || c.conta), 0);
    soma.append(r.time.real ? 'O time faz ' : 'Pela conta, o time faz ', el('strong', null, PLANO.curto(xp)), ' de XP por hora.');
    if (n && a > 0) soma.append(n > 1 ? ' As trocas somam uns ' : ' A troca soma uns ', el('strong', { class: 'ganho' }, PLANO.curto(a)), '.');
  }
  $('conta').hidden = contando === null && !falhou;
  $('conta').firstElementChild.textContent = falhou ? 'A conta parou. Recarregue a página para tentar de novo.' : 'Fazendo as contas. Leva de 10 segundos a 1 minuto.';
  $('conta').lastElementChild.hidden = falhou; if (contando !== null) $('conta').lastElementChild.value = contando;

  // Enquanto a conta nova não fica pronta, os cartões mostram o time de agora, sem sugestões antigas.
  const lista = r && PLANO.emDia() ? r.campeoes : Object.entries(d.campeoes).map(([nome, c]) => ({ nome, nivel: c.nivel, build: c.equipados.filter((i) => i.item && i.letra), hoje: null, trocas: [], arvores: null })).sort((a, b) => b.nivel - a.nivel);
  const foco = document.activeElement && document.activeElement.dataset ? document.activeElement.dataset.arvore : null;
  $('cartoes').replaceChildren(...lista.map((c) => {
    const s = c.conta ? selo(c) : null, L = c.build.map((i, k) => ({ i, atual: c.hoje ? c.hoje[k] : i, tipo: 'item' })); if (c.bota) L.push({ i: c.bota, atual: c.bota, tipo: 'bota' });
    const vaga = ({ i, atual, tipo }) => el('li', { class: i && i.novo ? 'novo' : null }, el('button', { type: 'button', class: 'vaga', onclick: () => EDITA.espaco(c.nome, atual, tipo) },
      i ? letra(i) : el('span', { class: 'letra', 'aria-hidden': 'true' }, '+'), el('span', null, i ? nomeRef(i) : 'Espaço vazio', i && i.novo && el('small', null, (i.sai ? 'sai ' + PLANO.nome(i.sai) : 'espaço vazio') + (deOnde(i) ? ', ' + deOnde(i) : '')))));
    if (c.hoje && !c.bota) L.push({ i: null, atual: null, tipo: 'bota' });
    return el('article', { class: 'moldura px' + (c.trocas.length ? ' troca' : '') }, el('div', { class: 'px campeao' },
      el('div', { class: 'topo' }, el('h3', { class: 'pixel' }, c.nome), el('button', { type: 'button', class: 'elo', onclick: () => EDITA.campeao(c.nome) }, 'Nível ' + (d.campeoes[c.nome] || c).nivel)),
      s && el('div', { class: 'topo' }, el('span', { class: 'calmo' }, xpHora(c) + ' de XP/h'), el('strong', { class: s.c }, s.t)),
      c.zona && el('p', { class: 'zona' }, 'Zona: ', el('strong', null, c.zona.nome), c.zona.mais === null ? '' : c.zona.mais < .05 ? ', empate com ' + c.zona.outra : ', ' + PLANO.pct(c.zona.mais) + ' sobre ' + c.zona.outra),
      el('ul', { class: 'itens' }, L.map(vaga)),
      c.trocas.length > 0 && el('button', { type: 'button', class: 'forte', onclick: async () => { await PLANO.mao.aplica(r, c.nome); mudou(); } }, 'Já troquei no jogo'),
      c.teste && el('p', { class: 'teste' }, 'Vale testar ', el('strong', null, PLANO.nome(c.teste)), c.teste.sai ? [' no lugar de ', el('strong', null, PLANO.nome(c.teste.sai))] : '', ': ' + PLANO.pct(c.teste.g) + ' na média. Cace 15 minutos com cada um.'),
      c.arvores && el('label', { class: 'talentos' }, 'Talentos', el('select', { 'data-arvore': c.nome, onchange: (e) => { PLANO.dados.arvores[c.nome] = e.target.value; PLANO.salva(); mudou(); } }, c.arvores.map((a) => el('option', { value: a, selected: a === c.arvore }, a))))));
  }));
  if (foco) { const x = document.querySelector('[data-arvore="' + CSS.escape(foco) + '"]'); if (x) x.focus(); }
}

// ---------- item novo e mercado
function motivo(a) {
  const v = a.v, p = a.por[0];
  if (a.erro) return a.erro[0].toUpperCase() + a.erro.slice(1) + '.';
  if (!v.para) return !p ? 'Nenhum campeão seu pode usar.' : p.g < .005 ? 'Nenhum campeão seu melhora com ele.' : 'O melhor caso é ' + PLANO.pct(p.g) + ' em ' + p.nome + (Math.round(100 * p.g) < 2 ? ', dentro da margem da conta.' : ', e ele perde em muitos cenários.');
  const partes = [v.para + ' ganha ' + PLANO.pct(v.g).replace('+', '') + (v.sai ? ' no lugar de ' + PLANO.nome(v.sai) : '') + '.'];
  if (v.titulo === 'Incerto') partes.push('O ganho aparece na média, mas falha em vários cenários.');
  if (v.acima !== null && v.acima > .1) partes.push('O preço está ' + PLANO.pct(v.acima).replace('+', '') + ' acima do normal.');
  if (v.horas) partes.push('Custa ' + PLANO.tempo(v.horas) + ' de caçada do time.');
  if (PLANO.dados.ouro && a.preco > PLANO.dados.ouro) partes.push('Faltam ' + PLANO.curto(a.preco - PLANO.dados.ouro) + ' de ouro.');
  return partes.join(' ');
}
const corJuizo = (v) => (v.tipo === 'sim' ? 'ganho' : v.tipo === 'espere' ? 'alerta' : 'calmo');
function desenhaResposta() {
  const a = ultimaResposta; if (!a) { $('resposta').replaceChildren(); return; }
  if (a.texto) { $('resposta').replaceChildren(el('p', { class: 'calmo' }, a.texto)); return; }
  $('resposta').replaceChildren(
    el('div', { class: 'juizo' }, el('strong', { class: corJuizo(a.v) }, a.v.titulo), el('span', null, motivo(a))),
    el('ul', { class: 'ranking' }, a.por.map((p, k) => el('li', { class: k === 0 ? 'primeiro' : null }, el('strong', null, p.nome), el('span', null, (p.sai ? 'sai ' + PLANO.nome(p.sai) : 'espaço vazio') + (p.falta ? ', a partir do nível ' + p.falta : '')), el('strong', { class: p.g >= .015 && p.vence >= .8 ? 'ganho' : 'calmo' }, PLANO.pct(p.g))))));
}
function desenhaMercado() {
  const d = PLANO.dados, r = resumo(), M = [...d.mercado].sort((a, b) => new Date(b.lido_em) - new Date(a.lido_em)).slice(0, 60);
  $('ouro').textContent = d.ouro ? 'Você tem ' + PLANO.curto(d.ouro) + ' de ouro' : '';
  const prontos = M.map((a) => avaliados[chaveA(a)]).filter((a) => a && a.v), nota = { sim: 0, espere: 1, nao: 2 };
  prontos.sort((a, b) => nota[a.v.tipo] - nota[b.v.tipo] || (a.v.custo ?? 99) - (b.v.custo ?? 99) || b.v.g - a.v.g);
  const partes = [];
  if (!M.length) partes.push(el('p', { class: 'calmo' }, PLANO.EXT ? 'Abra um item no Mercado do jogo com o painel ligado. O preço entra aqui sozinho. Também dá para digitar em Item novo.' : 'Os preços que você viu no jogo vêm no arquivo. Também dá para digitar um em Item novo.'));
  else partes.push(el('div', null, el('h3', null, 'Anúncios que você viu'), el('ul', { class: 'lista' }, prontos.slice(0, 8).map((a) => el('li', null,
    el('button', { type: 'button', class: 'elo', onclick: () => { mostraAnuncio(a); $('novo').scrollIntoView({ block: 'nearest' }); } }, a.item, ' ', PLANO.nota(a)), el('b', null, PLANO.br(a.preco)), el('small', null, motivo(a)), el('b', { class: corJuizo(a.v) }, a.v.titulo)))),
    prontos.length < M.length && el('p', { class: 'calmo' }, avaliando ? 'Avaliando ' + (M.length - prontos.length) + '.' : '')));
  const vende = r ? r.tabela.filter((t) => t.destino === 'Pode vender') : [];
  if (vende.length) {
    const L = vende.map((t) => ({ t, p: d.mercado.filter((a) => PLANO.chave(a) === PLANO.chave(t)).map((a) => a.preco).sort((a, b) => a - b)[0] })).sort((a, b) => (b.p || 0) - (a.p || 0) || PLANO.LETRAS.indexOf(b.t.letra) - PLANO.LETRAS.indexOf(a.t.letra));
    const com = L.filter((x) => x.p).slice(0, 6), sem = L.filter((x) => !x.p).map((x) => PLANO.nome(x.t));
    partes.push(el('div', null, el('h3', null, 'Pode vender'), el('p', { class: 'calmo' }, 'Nenhum campeão seu melhora com estes, nem 10 níveis à frente. O jogo fica com 5% da venda.'),
      com.length > 0 && el('ul', { class: 'lista' }, com.map(({ t, p }) => el('li', null, el('b', null, PLANO.nome(t)), el('b', null, PLANO.br(p)), el('small', null, 'Menor preço que você viu'), el('small', null, 'recebe ' + PLANO.br(Math.floor(p * .95)))))),
      sem.length > 0 && el('p', { class: 'soltos' }, sem.join(', ') + '.')));
  }
  $('anuncios').replaceChildren(...partes);
}
function mostraAnuncio(a) {
  $('f-item').value = a.item; $('f-letra').value = a.letra; $('f-refino').value = String(a.refino || 0); $('f-faixa').value = [20, 50, 100, 150].includes(a.faixa) ? String(a.faixa) : '0'; $('f-preco').value = a.preco ? PLANO.br(a.preco) : '';
  ultimaResposta = a; desenhaResposta();
}
async function avaliaMercado() {
  const r = resumo(); if (!r || avaliando || !PLANO.emDia()) return;
  const M = [...PLANO.dados.mercado].sort((a, b) => new Date(b.lido_em) - new Date(a.lido_em)).slice(0, 60).filter((a) => !avaliados[chaveA(a)]); if (!M.length) return;
  avaliando = true; const k = PLANO.analise.chave;
  try { for (const a of M) { const [x] = await PLANO.avaliar(r, [a]); if (!PLANO.analise || PLANO.analise.chave !== k) break; avaliados[chaveA(a)] = x; desenhaMercado(); } } catch (e) { /* tenta de novo na próxima mudança */ }
  avaliando = false; desenhaMercado();
  // Começa mostrando o último anúncio visto, para a área de avaliação já ter um caso real.
  if (!ultimaResposta && !$('f-item').value) { const u = PLANO.dados.mercado[PLANO.dados.mercado.length - 1], a = u && avaliados[chaveA(u)]; if (a && a.v) mostraAnuncio(a); }
  if (PLANO.analise && PLANO.analise.chave !== k) avaliaMercado();
}

// ---------- tabela
function desenhaTabela() {
  const r = resumo(); if (!r) { $('itens').hidden = true; return; } $('itens').hidden = !r.tabela.length;
  const C = r.campeoes.map((c) => c.nome); if (ordem && !C.includes(ordem)) ordem = null;
  const L = ordem ? [...r.tabela].sort((a, b) => (b.por[ordem].g ?? -9) - (a.por[ordem].g ?? -9)) : r.tabela, mostra = todas ? L : L.slice(0, LINHAS);
  const cel = (p) => {
    if (p.g === null) return el('td', null, el('small', null, p.motivo));
    const g = Math.round(100 * p.g), f = p.vence >= .8 && g >= 1 ? (g >= 4 ? 'f3' : g >= 2 ? 'f2' : 'f1') : null;
    return el('td', { class: f }, el('b', null, PLANO.pct(p.g)), el('small', null, p.sai ? 'sai ' + p.sai : 'espaço vazio'));
  };
  $('tabela').replaceChildren(
    el('thead', null, el('tr', null, el('th', { scope: 'col', class: 'fixo' }, 'Item na Mochila'), C.map((n) => el('th', { scope: 'col', 'aria-sort': ordem === n ? 'descending' : null }, el('button', { type: 'button', 'data-ordem': n, title: 'Ordenar por ' + n, onclick: () => { ordem = ordem === n ? null : n; desenhaTabela(); const b = document.querySelector('[data-ordem="' + CSS.escape(n) + '"]'); if (b) b.focus(); } }, n, ordem === n ? ' \u2193' : ''))), el('th', { scope: 'col', class: 'fixo' }, 'Destino'))),
    el('tbody', null, mostra.map((t) => el('tr', null, el('th', { scope: 'row' }, el('button', { type: 'button', class: 'elo', onclick: () => EDITA.daMochila(t) }, PLANO.nome(t)), t.qtd > 1 && el('span', { class: 'qtd' }, ' \u00d7' + t.qtd)), C.map((n) => cel(t.por[n])), el('td', { class: 'fim' + (C.includes(t.destino) ? ' dono' : t.destino === 'Pode vender' ? ' solta' : '') }, t.destino)))));
  const m = $('mais'); m.hidden = L.length <= LINHAS; m.textContent = todas ? 'Mostrar só os ' + LINHAS + ' primeiros' : 'Mostrar os ' + L.length + ' itens';
}

// ---------- histórico e dados
function desenhaHistorico() {
  const d = PLANO.dados, H = d.cacadas.filter((c) => c.duracao_s).slice(-10).reverse(), nv = (n) => (d.campeoes[n] || { nivel: 0 }).nivel, N = [...new Set(H.flatMap((c) => c.campeoes.map((x) => x.nome)))].sort((a, b) => nv(b) - nv(a)).slice(0, 6), h = (v, c) => (v ? PLANO.curto(v * 3600 / c.duracao_s) : '');
  desenhaGrafico($('grafico'), d.niveis);
  $('cacadas').replaceChildren(...(H.length ? [
    el('caption', { class: 'so-leitor' }, 'XP e ouro por hora em cada caçada'),
    el('thead', null, el('tr', null, ['Caçada', 'Duração', 'Ouro/h', ...N.map((n) => n + ', XP/h')].map((t) => el('th', { scope: 'col' }, t)))),
    el('tbody', null, H.map((c) => el('tr', null, el('td', null, PLANO.hora(c.lido_em)), el('td', null, PLANO.tempo(c.duracao_s / 3600)), el('td', null, h(c.ouro, c)), N.map((n) => { const x = c.campeoes.find((y) => y.nome === n); return el('td', null, x ? h(x.xp, c) : ''); }))))] : [el('tbody', null, el('tr', null, el('td', null, 'Abra o Relatório da caçada no jogo com o painel ligado para guardar XP e ouro.')))]));
}
function desenhaDados() {
  const d = PLANO.dados, r = resumo(), n = Object.keys(d.campeoes).length, m = d.mochila ? d.mochila.itens.length : 0, s = r ? r.fora.filter((i) => !i.item || !i.letra).length : 0;
  $('d-texto').textContent = `${n} ${n === 1 ? 'campeão' : 'campeões'}, ${m} itens na Mochila, ${d.cacadas.length} ${d.cacadas.length === 1 ? 'caçada' : 'caçadas'} e ${d.mercado.length} ${d.mercado.length === 1 ? 'preço' : 'preços'}. ${window.claude ? 'O computador e o celular mostram os mesmos dados.' : 'Tudo fica neste navegador.'}` + (s ? ` ${s} ${s === 1 ? 'item ficou' : 'itens ficaram'} sem nome e fora da conta. Abra cada um no jogo com o painel ligado para ele aprender.` : '') + (PLANO.aviso ? ' ' + PLANO.aviso : '');
}

// ---------- tudo
let pronto = false;
function desenha() {
  if (!pronto) return;
  const tem = Object.keys(PLANO.dados.campeoes).length > 0;
  $('vazio').hidden = tem; $('cheio').hidden = !tem; $('menu').hidden = !tem;
  $('lido').textContent = tem && PLANO.dados.lido_em ? 'Atualizado ' + PLANO.quando(PLANO.dados.lido_em) : '';
  $('vazio-texto').textContent = PLANO.EXT ? 'Abra o Legends Idle, clique no ícone do Planejador e aperte a tecla I para abrir a Mochila. O time aparece aqui sozinho. Se você já tem um arquivo salvo, abra ele.' : 'Abra o arquivo que o painel salvou no seu computador, ou monte o time à mão.';
  if (!tem) return;
  desenhaTime(); desenhaMercado(); desenhaTabela(); desenhaHistorico(); desenhaDados(); desenhaResposta();
}
let relogio = 0;
// Uma mudança feita à mão refaz a conta. Se outra estava rodando, ela para e começa a nova.
function mudou() { if (PLANO.dados.mercado) ultimaResposta = null; desenha(); clearTimeout(relogio); if (contando !== null) PLANO.cancela(); relogio = setTimeout(contar, 900); }
async function contar() {
  if (!Object.keys(PLANO.dados.campeoes).length || PLANO.emDia() || contando !== null) { avaliaMercado(); return; }
  contando = 0; falhou = false; desenhaTime();
  try { await PLANO.conta((p) => { contando = p; $('conta').lastElementChild.value = p; }); avaliados = {}; ultimaResposta = null; } catch (e) { if (e.message !== 'cancelada') falhou = true; }
  contando = null; desenha();
  if (!falhou) { if (PLANO.emDia()) avaliaMercado(); else { clearTimeout(relogio); relogio = setTimeout(contar, 2500); } }
}

for (const e of document.querySelectorAll('.arquivo')) e.addEventListener('change', async () => {
  const f = e.files[0]; e.value = ''; if (!f) return;
  const aviso = e.closest('section, .cartao').querySelector('.erro'); aviso.hidden = true;
  try { if (f.size > 5e6) throw new Error('Este arquivo é grande demais para ser do Planejador.'); await PLANO.abrir(await f.text()); avaliados = {}; ultimaResposta = null; $('d-aviso').hidden = true; desenha(); scrollTo(0, 0); contar(); }
  catch (x) { aviso.textContent = x.message; aviso.hidden = false; }
});
$('salvar').addEventListener('click', async () => { let t; try { t = 'Salvo nos downloads como ' + await PLANO.baixar() + '.'; } catch (e) { t = 'O arquivo não foi salvo.'; } $('d-aviso').hidden = false; $('d-aviso').textContent = t; });
let confirma = 0;
$('apagar').addEventListener('click', async () => {
  if (Date.now() - confirma > 5000) { confirma = Date.now(); $('apagar').textContent = 'Clique de novo para apagar'; setTimeout(() => { $('apagar').textContent = 'Apagar tudo'; }, 5000); return; }
  confirma = 0; $('apagar').textContent = 'Apagar tudo'; avaliados = {}; ultimaResposta = null; await PLANO.apaga(); desenha();
});
$('mais').addEventListener('click', () => { todas = !todas; desenhaTabela(); });
$('form').addEventListener('submit', async (ev) => {
  ev.preventDefault();
  const plano = (t) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, ''), q = plano($('f-item').value), nomes = [...$('lista-itens').children].map((o) => o.value), item = nomes.find((n) => plano(n) === q) || (q.length > 3 && nomes.filter((n) => plano(n).includes(q)).length === 1 ? nomes.find((n) => plano(n).includes(q)) : null);
  if (!item) { ultimaResposta = { texto: 'Item desconhecido. Escolha um nome da lista.' }; desenhaResposta(); return; }
  if (!resumo() || !PLANO.emDia()) { ultimaResposta = { texto: 'A conta do time ainda está rodando. Tente de novo quando ela acabar.' }; desenhaResposta(); return; }
  $('f-item').value = item;
  const preco = Number($('f-preco').value.replace(/\D/g, '')) || null, a = { item, letra: $('f-letra').value, refino: Number($('f-refino').value), faixa: Number($('f-faixa').value) || null, preco };
  const visto = PLANO.dados.mercado.find((x) => PLANO.chave(x) === PLANO.chave(a) && x.normal); if (visto) a.normal = visto.normal;
  const b = ev.submitter || $('form').querySelector('button'); b.disabled = true; ultimaResposta = { texto: 'Avaliando.' }; desenhaResposta();
  try { [ultimaResposta] = await PLANO.avaliar(resumo(), [a]); if (preco) { avaliados[chaveA(a)] = ultimaResposta; PLANO.anuncio(a); PLANO.salva(); desenhaMercado(); desenhaDados(); } } catch (e) { ultimaResposta = { texto: 'A conta parou. Tente de novo.' }; }
  b.disabled = false; desenhaResposta();
});

let largura = 0;
new ResizeObserver(() => { const w = $('grafico').clientWidth; if (w && w !== largura) { largura = w; desenhaGrafico($('grafico'), PLANO.dados.niveis); } }).observe($('grafico'));
for (const [b, f] of [['b-campeao', 'novoCampeao'], ['b-item', 'novoItem'], ['b-cacada', 'cacada'], ['b-comecar', 'novoCampeao']]) $(b).addEventListener('click', () => EDITA[f]());
PLANO.aoMudar((o) => { if (o === 'aviso') { desenhaDados(); return; } desenha(); if (o === 'dados') { clearTimeout(relogio); relogio = setTimeout(contar, 2500); } else avaliaMercado(); });
// Quando a página publicada recebe uma versão nova, o que estava digitado volta.
const CAMPOS = ['f-item', 'f-letra', 'f-refino', 'f-faixa', 'f-preco'], hot = window.claude && window.claude.hot;
async function inicia(antes) {
  for (const l of [...PLANO.LETRAS].reverse()) $('f-letra').append(el('option', { value: l, selected: l === 'B' }, l));
  for (let k = 0; k <= 10; k++) $('f-refino').append(el('option', { value: k }, k ? '+' + k : 'Sem'));
  for (const f of [0, 20, 50, 100, 150]) $('f-faixa').append(el('option', { value: f }, f ? String(f) : 'Não sei'));
  if (antes && antes.campos) CAMPOS.forEach((c, k) => { $(c).value = antes.campos[k]; });
  const nomes = EDITA.liga({ depois: mudou, ocupado: () => contando !== null }); await PLANO.carrega(); $('carrega').hidden = true; pronto = true; desenha(); contar();
  $('lista-itens').append(...(await nomes).map((n) => el('option', { value: n })));
}
if (hot && hot.snapshot) hot.snapshot(() => ({ campos: CAMPOS.map((c) => $(c).value) }));
if (hot && hot.ready) hot.ready(inicia); else inicia(hot && hot.data);
