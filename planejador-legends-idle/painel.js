// Painel ao lado do jogo. Enquanto está aberto, pede ao leitor para olhar a tela a cada segundo
// e meio, guarda o que mudou e mostra o que trocar em cada campeão.
// Nada sai do computador: não há nenhum pedido de rede neste arquivo.
const JOGO = 'https://legendsidle.lol/', INTERVALO = 1500, ESPERA = 2500;
const $ = (id) => document.getElementById(id);
let tela = { jogo: false, mochila: false, cacada: false, mercado: false }, erro = false, ocupado = false, aberto = null, contando = null, relogio = 0, falhou = false;

async function aba() { const [a] = await chrome.tabs.query({ active: true, lastFocusedWindow: true }); return a && a.url && a.url.startsWith(JOGO) ? a : null; }
async function ler() {
  if (ocupado) return;
  ocupado = true;
  try {
    const a = await aba();
    tela = { jogo: !!a, mochila: false, cacada: false, mercado: false };
    if (a) {
      const [r] = await chrome.scripting.executeScript({ target: { tabId: a.id }, files: ['itens.js', 'leitor.js'] }), l = r && r.result;
      erro = !l;
      if (l) {
        tela.mochila = !!l.mochila; tela.cacada = !!l.cacada; tela.mercado = !!l.mercado;
        if (PLANO.junta(l)) {
          // Abrir um campeão no jogo abre o mesmo campeão aqui.
          if (l.mochila && l.mochila.campeao.nome !== aberto) aberto = l.mochila.campeao.nome;
          await PLANO.salva(); agenda();
        } else if (l.mochila && l.mochila.campeao.nome !== ultimo) aberto = l.mochila.campeao.nome;
        ultimo = l.mochila ? l.mochila.campeao.nome : ultimo;
      }
    }
  } catch (e) { erro = true; }
  ocupado = false; desenha();
}
let ultimo = null;

// Espera a pessoa terminar de passar pelos campeões antes de refazer a conta.
function agenda(ms = ESPERA) { clearTimeout(relogio); relogio = setTimeout(contar, ms); }
async function contar() {
  if (!Object.keys(PLANO.dados.campeoes).length || !PLANO.dados.mochila || PLANO.emDia() || contando !== null) return;
  contando = 0; falhou = false; desenha();
  try { await PLANO.conta((p) => { contando = p; const b = document.querySelector('#campeao progress'); if (b) b.value = p; }); } catch (e) { falhou = true; }
  contando = null; desenha(); if (!falhou && !PLANO.emDia()) agenda();
}

function passo() {
  const d = PLANO.dados, n = Object.keys(d.campeoes).length, m = d.mochila;
  if (erro && tela.jogo) return ['Recarregue a página do jogo', 'O painel perdeu o contato com ela. Aperte F5 no jogo e abra a Mochila de novo.'];
  if (!n) return tela.jogo ? ['Abra a Mochila', 'Aperte a tecla I no jogo. O campeão que aparecer é lido na hora.'] : ['Abra o Legends Idle', 'Deixe a aba do jogo na frente. O painel lê o que aparece na tela.'];
  if (tela.mochila && m && m.total && m.itens.length < m.total) return [m.itens.length + ' de ' + m.total + ' itens lidos', 'Tire os filtros da Mochila para ler o resto.'];
  if (n === 1) return ['Passe pelos seus campeões', 'Use as setas ao lado do nome, na Mochila.'];
  return null;
}

let retrato = '';
function desenha() {
  const d = PLANO.dados, r = PLANO.analise && PLANO.analise.r, p = passo(), nomes = Object.keys(d.campeoes).sort((a, b) => d.campeoes[b].nivel - d.campeoes[a].nivel);
  const estado = !tela.jogo ? (d.lido_em ? 'Lido ' + PLANO.quando(d.lido_em) : 'Jogo fora da tela') : tela.mochila ? 'Lendo a Mochila' : tela.mercado ? 'Lendo o Mercado' : tela.cacada ? 'Lendo o relatório' : d.lido_em ? 'Lido ' + PLANO.quando(d.lido_em) : 'Jogo aberto';
  if (!nomes.includes(aberto)) aberto = nomes[0] || null;
  // Redesenha só quando algo mudou, para não tirar o foco de quem usa o teclado.
  const novo = JSON.stringify([estado, p, aberto, contando !== null, falhou, d.campeoes, PLANO.analise && PLANO.analise.chave, PLANO.emDia()]); if (novo === retrato) return; retrato = novo;
  $('estado').textContent = estado;
  $('proximo').hidden = !p; if (p) { $('proximo-titulo').textContent = p[0]; $('proximo-texto').textContent = p[1]; }
  $('salvar').disabled = !nomes.length;
  const foco = document.activeElement && document.activeElement.dataset ? document.activeElement.dataset.nome : null;
  $('abas').hidden = nomes.length < 2;
  $('abas').replaceChildren(...nomes.map((n) => { const c = r && r.campeoes.find((x) => x.nome === n), s = c ? selo(c).t : 'Nível ' + d.campeoes[n].nivel; return el('button', { type: 'button', 'data-nome': n, 'aria-pressed': String(n === aberto), onclick: () => { aberto = n; desenha(); } }, n, el('small', null, s)); }));
  if (foco) { const b = [...$('abas').children].find((x) => x.dataset.nome === foco); if (b) b.focus(); }
  if (!aberto) { $('campeao').replaceChildren(); return; }

  const lido = d.campeoes[aberto], c = r && r.campeoes.find((x) => x.nome === aberto && x.nivel >= lido.nivel - 3), itens = c ? [...c.build.filter(Boolean), ...(c.bota ? [c.bota] : [])] : lido.equipados.filter((i) => i.item && i.letra);
  const cab = el('div', { class: 'topo' }, el('h2', { class: 'pixel' }, aberto), el('span', null, 'Nível ' + lido.nivel + (c ? ', ' + xpHora(c) + ' de XP/h' : '')));
  const lista = el('ul', { class: 'itens' }, itens.map((i) => el('li', { class: i.novo ? 'novo' : null }, letra(i), el('span', null, nomeRef(i)))));
  let corpo, borda = '';
  if (contando !== null) corpo = [el('div', { class: 'linha' }, el('h3', null, 'Fazendo as contas')), el('progress', { max: 1, value: contando, 'aria-label': 'Andamento da conta' }), el('p', null, 'Leva uns 15 segundos. Pode continuar jogando.')];
  else if (falhou) corpo = [el('h3', null, 'A conta parou'), el('p', null, 'Seus dados estão salvos.'), el('button', { type: 'button', onclick: () => contar() }, 'Tentar de novo')];
  else if (!c) corpo = [el('h3', null, d.mochila ? 'Lido' : 'Falta a Mochila'), el('p', null, 'A conta começa quando você parar de trocar de campeão.')];
  else {
    const s = selo(c); borda = c.trocas.length || c.teste ? ' troca' : '';
    corpo = [el('div', { class: 'linha' }, el('h3', null, c.trocas.length ? trocasTexto(c.trocas.length) : c.teste ? 'Vale testar' : 'Build completa'), el('strong', { class: s.c }, c.trocas.length ? s.t : c.teste ? PLANO.pct(c.teste.g) : ''))];
    if (c.trocas.length) corpo.push(el('ul', null, c.trocas.map((i) => el('li', null, 'Ponha ', el('strong', null, PLANO.nome(i)), i.sai ? ' no lugar de ' + PLANO.nome(i.sai) : ' no espaço vazio', deOnde(i) ? ', que ' + deOnde(i) + '.' : '.'))));
    else if (c.teste) corpo.push(el('p', null, 'Troque ', el('strong', null, c.teste.sai ? PLANO.nome(c.teste.sai) : 'o espaço vazio'), ' por ', el('strong', null, PLANO.nome(c.teste)), '. Cace 15 minutos com cada um e fique com o que der mais XP por hora.'));
    else corpo.push(el('p', null, 'Nenhum item seu melhora esta build agora.'));
  }
  $('campeao').replaceChildren(cab, c && c.zona ? el('p', { class: 'zona' }, 'Zona: ', el('strong', null, c.zona.nome), c.zona.mais !== null && c.zona.mais < .05 ? ', empate com ' + c.zona.outra : '') : '', lista, el('div', { class: 'moldura px' + borda }, el('div', { class: 'px conselho' }, corpo)));
}

$('salvar').addEventListener('click', async () => { const n = await PLANO.baixar(); $('aviso').hidden = false; $('aviso').textContent = 'Salvo nos downloads como ' + n + '.'; });
PLANO.aoMudar((o) => { desenha(); if (o === 'dados') agenda(); });
(async () => { await PLANO.carrega(); desenha(); agenda(200); await ler(); setInterval(ler, INTERVALO); })();
