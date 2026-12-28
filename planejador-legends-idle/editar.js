// Atualizar o time pelo toque: trocar item, mudar nível, guardar, vender e anotar caçada.
// Muda só a cópia guardada aqui. O jogo não é tocado.
const EDITA = (() => {
  const F = () => document.getElementById('folha'), plano = (t) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');
  let itens = [], botas = [], nomes = [], depois = () => {}, ocupado = () => false;
  function abre(titulo, ...corpo) {
    const f = F(); f.querySelector('h2').textContent = titulo; f.querySelector('.miolo').replaceChildren(...corpo.flat().filter(Boolean)); f.querySelector('.miolo').scrollTop = 0;
    if (!f.open) f.showModal();
  }
  const fecha = () => { if (F().open) F().close(); };
  const feito = async (p) => { fecha(); await p; depois(); };
  const lerNumero = (t) => { const m = String(t).trim().match(/^([\d.,]+)\s*(mil|milh\w*|mi|k|m)?$/i); if (!m) return null; if (!m[2]) return Number(m[1].replace(/\D/g, '')) || null; return Math.round(Number(m[1].replace(',', '.')) * (/^(mil|k)$/i.test(m[2]) ? 1e3 : 1e6)) || null; };
  const campo = (rotulo, controle, larga) => el('label', { class: larga ? 'largo' : null }, rotulo, controle);
  const opcoes = (L, v) => L.map(([a, b]) => el('option', { value: a, selected: String(a) === String(v) }, b));

  // Formulário de um item: nome, letra, refino e nível pedido.
  function formItem({ nome = '', letra: l = 'B', refino = 0, faixa = 0 }, texto, usa, { fixo = false, lista = itens } = {}) {
    const id = 'l' + Math.random().toString(36).slice(2, 8), erro = el('p', { class: 'alerta', role: 'alert', hidden: true }), n = fixo ? null : el('input', { list: id, value: nome, placeholder: 'Comece a digitar o nome', enterkeyhint: 'next' });
    const L = el('select', null, opcoes([...PLANO.LETRAS].reverse().map((x) => [x, x]), l)), R = el('select', null, opcoes(Array.from({ length: 11 }, (_, k) => [k, k ? '+' + k : 'Sem']), refino)), X = el('select', null, opcoes([0, 20, 50, 100, 150].map((x) => [x, x || 'Não sei']), faixa));
    return el('form', { class: 'form', autocomplete: 'off', novalidate: true, onsubmit: (e) => {
      e.preventDefault(); let item = nome;
      if (n) { const q = plano(n.value), perto = q.length > 3 ? lista.filter((x) => plano(x).includes(q)) : []; item = lista.find((x) => plano(x) === q) || (perto.length === 1 ? perto[0] : null); if (!item) { erro.textContent = 'Escolha um nome da lista.'; erro.hidden = false; n.focus(); return; } }
      const x = { item, letra: L.value, refino: Number(R.value) }; if (Number(X.value)) x.faixa = Number(X.value); usa(x);
    } }, n && [campo('Item', n, true), el('datalist', { id }, lista.map((x) => el('option', { value: x })))], campo('Letra', L), campo('Refino', R), campo('Pede nível', X), erro, el('button', { type: 'submit', class: 'forte largo' }, texto));
  }
  const secao = (t, ...c) => el('section', null, el('h3', null, t), ...c);
  const parte = (t, ...c) => el('details', null, el('summary', null, t), ...c);

  // ---------- toque num item do campeão
  let vez = 0;
  async function espaco(quem, atual, tipo = 'item') {
    const eu = ++vez, usados = PLANO.dados.campeoes[quem].equipados.map((i) => i.item);
    const B = tipo === 'bota' ? [] : [...new Map(((PLANO.dados.mochila || {}).itens || []).filter((i) => i.item && i.letra && itens.includes(i.item) && (!usados.includes(i.item) || (atual && i.item === atual.item))).map((i) => [PLANO.chave(i), i])).values()];
    const mostra = (g) => {
      const v = (i) => (g && PLANO.chave(i) in g ? g[PLANO.chave(i)] : null); B.sort((a, b) => (v(b) ?? -9) - (v(a) ?? -9) || PLANO.LETRAS.indexOf(b.letra) - PLANO.LETRAS.indexOf(a.letra));
      abre(atual ? PLANO.nome(atual) : 'Espaço vazio',
        el('p', { class: 'calmo' }, atual ? 'Está com ' + quem + '. O que sair volta para a Mochila.' : 'Está com ' + quem + '.'),
        B.length > 0 && secao(atual ? 'Trocar por um da Mochila' : 'Pôr um da Mochila', el('ul', { class: 'escolhas' }, B.map((i) => el('li', null, el('button', { type: 'button', onclick: () => feito(PLANO.mao.poe(quem, atual, i, true)) }, letra(i), el('span', null, nomeRef(i)), v(i) !== null && el('strong', { class: v(i) >= .015 ? 'ganho' : 'calmo' }, PLANO.pct(v(i)))))))),
        (B.length ? parte : secao)(tipo === 'bota' ? 'Pôr outras botas' : 'Pôr outro item', formItem({}, 'Pôr em ' + quem, (x) => feito(PLANO.mao.poe(quem, atual, x, false)), { lista: tipo === 'bota' ? botas : itens })),
        atual && parte('Corrigir letra ou refino', formItem({ nome: atual.item, ...atual }, 'Salvar', (x) => feito(PLANO.mao.corrige(quem, atual, x)), { fixo: true })));
    };
    // Compara os itens neste espaço antes de mostrar a lista. Se a conta do time estiver ocupando, mostra sem números.
    if (!B.length || ocupado()) { mostra(null); return; }
    abre(atual ? PLANO.nome(atual) : 'Espaço vazio', el('p', { class: 'calmo', role: 'status' }, 'Comparando com os itens da Mochila.'));
    const g = await Promise.race([PLANO.espaco(quem, atual).catch(() => null), new Promise((r) => setTimeout(() => r(null), 8000))]);
    if (eu === vez && F().open) mostra(g);
  }

  // ---------- nível e campeões
  function campeao(quem) {
    const c = PLANO.dados.campeoes[quem], n = el('input', { type: 'number', inputmode: 'numeric', min: 1, max: 600, value: c.nivel, 'aria-label': 'Nível' }), soma = (d) => { n.value = Math.max(1, (Number(n.value) || c.nivel) + d); };
    let certo = false; const tira = el('button', { type: 'button', onclick: () => { if (certo) feito(PLANO.mao.sai(quem)); else { certo = true; tira.textContent = 'Toque de novo para tirar'; } } }, 'Tirar do time');
    abre(quem, el('form', { class: 'form', novalidate: true, onsubmit: (e) => { e.preventDefault(); const v = Math.round(Number(n.value)); if (v >= 1 && v <= 600) feito(PLANO.mao.nivel(quem, v)); } },
      el('div', { class: 'passo largo' }, el('button', { type: 'button', 'aria-label': 'Menos um nível', onclick: () => soma(-1) }, '\u2212'), n, el('button', { type: 'button', 'aria-label': 'Mais um nível', onclick: () => soma(1) }, '+')), el('button', { type: 'submit', class: 'forte largo' }, 'Salvar nível')),
      el('p', { class: 'calmo' }, 'Ao tirar do time, os itens voltam para a Mochila.'), tira);
  }
  function novoCampeao() {
    const L = nomes.filter((n) => !PLANO.dados.campeoes[n]), s = el('select', null, opcoes(L.map((n) => [n, n]))), n = el('input', { type: 'number', inputmode: 'numeric', min: 1, max: 600, value: 1 });
    abre('Novo campeão', el('form', { class: 'form', novalidate: true, onsubmit: (e) => { e.preventDefault(); const v = Math.round(Number(n.value)); if (s.value && v >= 1 && v <= 600) feito(PLANO.mao.campeao(s.value, v)); } }, campo('Campeão', s, true), campo('Nível', n, true), el('button', { type: 'submit', class: 'forte largo' }, 'Pôr no time')));
  }

  // ---------- Mochila
  function daMochila(t) {
    const i = ((PLANO.dados.mochila || {}).itens || []).find((x) => x.item && PLANO.chave(x) === PLANO.chave(t)); if (!i) return;
    abre(PLANO.nome(i), el('div', { class: 'botoes' }, el('button', { type: 'button', onclick: () => feito(PLANO.mao.tira(i)) }, 'Vendi ou descartei')), secao('Corrigir', formItem({ nome: i.item, ...i }, 'Salvar', (x) => feito(PLANO.mao.corrige(null, i, x)), { fixo: true })));
  }
  const novoItem = () => abre('Peguei um item', el('p', { class: 'calmo' }, 'Ele entra na Mochila e a conta do time é refeita.'), formItem({}, 'Guardar na Mochila', (x) => feito(PLANO.mao.guarda(x))));

  // ---------- caçada
  function cacada() {
    const N = Object.keys(PLANO.dados.campeoes).sort((a, b) => PLANO.dados.campeoes[b].nivel - PLANO.dados.campeoes[a].nivel), min = el('input', { inputmode: 'numeric', placeholder: 'Ex.: 44' }), ouro = el('input', { placeholder: 'Ex.: 415.132' }), X = N.map(() => el('input', { placeholder: 'Ex.: 690,6 mil' })), erro = el('p', { class: 'alerta', role: 'alert', hidden: true });
    abre('Anotar caçada', el('p', { class: 'calmo' }, 'Copie do Relatório da caçada. Com o XP de verdade, os números do time ficam certos.'), el('form', { class: 'form dois', novalidate: true, onsubmit: (e) => {
      e.preventDefault(); const m = Number(min.value.replace(',', '.')), L = N.map((nome, k) => ({ nome, nivel: PLANO.dados.campeoes[nome].nivel, xp: lerNumero(X[k].value) })).filter((c) => c.xp);
      if (!(m >= 5) || !L.length) { erro.textContent = !(m >= 5) ? 'Anote uma caçada de pelo menos 5 minutos.' : 'Preencha o XP de pelo menos um campeão.'; erro.hidden = false; return; }
      feito(PLANO.mao.cacada({ duracao_s: Math.round(m * 60), ouro: lerNumero(ouro.value), abates: null, campeoes: L }));
    } }, campo('Minutos', min), campo('Ouro', ouro), N.map((n, k) => campo('XP de ' + n, X[k])), erro, el('button', { type: 'submit', class: 'forte largo' }, 'Guardar caçada')));
  }

  return {
    espaco, campeao, novoCampeao, daMochila, novoItem, cacada,
    async liga(o) {
      depois = o.depois; ocupado = o.ocupado; const f = F();
      f.querySelector('.fechar').addEventListener('click', fecha); f.addEventListener('click', (e) => { if (e.target === f) fecha(); });
      [itens, botas, nomes] = await Promise.all([PLANO.itens(), PLANO.botas(), PLANO.campeoes()]); return itens;
    },
  };
})();
