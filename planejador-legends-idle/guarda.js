// Guarda os dados, junta leituras, abre e salva o arquivo e chama a conta.
// Serve ao painel e à página. Dentro da extensão usa chrome.storage; como site, o navegador;
// publicado no Claude, o banco da própria página, para o celular e o computador verem o mesmo time.
const PLANO = (() => {
  const EXT = typeof chrome !== 'undefined' && !!(chrome.storage && chrome.storage.local), VERSAO = 'c14';
  const LETRAS = ['D', 'C', 'B', 'A', 'S', 'SS', 'SSS'], FAIXAS = [1, 20, 50, 100, 150, 200, 250, 300, 350, 400, 450, 500];
  const vazio = () => ({ campeoes: {}, mochila: null, cacadas: [], niveis: {}, mercado: [], arvores: {}, ouro: null, nomes: {}, lido_em: null });
  let dados = vazio(), analise = null;

  // ---------- armazenamento
  const canon = (v) => (Array.isArray(v) ? '[' + v.map(canon).join() + ']' : v && typeof v === 'object' ? '{' + Object.keys(v).sort().filter((k) => v[k] !== undefined).map((k) => k + ':' + canon(v[k])).join() + '}' : JSON.stringify(v ?? null));
  let nuvem = null, leu = false, gravando = false, fila = null, ouve = null, aviso = '';
  // Uma gravação por vez. Se algo mudar no meio, vai a versão mais nova.
  async function sobe() {
    if (!nuvem || !leu || gravando || !fila) return;
    gravando = true;
    while (fila) { const v = fila; fila = null; try { await nuvem.set(v); aviso = ''; } catch (e) { aviso = 'A última mudança ainda não foi salva. Ela continua neste aparelho.'; } }
    gravando = false; if (aviso && ouve) ouve('aviso');
  }
  async function ligaNuvem() {
    if (EXT || !(window.claude && window.claude.use)) return;
    const prazo = (p, ms) => Promise.race([p, new Promise((r) => setTimeout(() => r(null), ms))]);
    const db = await prazo(window.claude.use('db').catch(() => null), 10000);
    if (!db) { aviso = 'O time salvo não respondeu. O que você mudar fica só neste aparelho.'; return; }
    nuvem = db.doc('estado/dados');
    await prazo(new Promise((pronto) => {
      nuvem.onSnapshot((s) => {
        if (!s.exists) { if (!(s.metadata && s.metadata.fromCache)) { leu = true; pronto(); } return; }
        const novo = { ...vazio(), ...JSON.parse(JSON.stringify(s.data())) }; leu = true;
        if (!gravando && !fila && canon(novo) !== canon(dados)) { dados = novo; if (ouve) ouve('dados'); }
        pronto();
      }, () => { aviso = 'O time salvo não respondeu. O que você mudar fica só neste aparelho.'; pronto(); });
    }), 10000);
  }
  const le = async (k) => { if (EXT) return (await chrome.storage.local.get(k))[k]; try { return JSON.parse(localStorage.getItem('planejador.' + k)); } catch (e) { return null; } };
  const grava = async (k, v) => { if (EXT) return chrome.storage.local.set({ [k]: v }); try { localStorage.setItem('planejador.' + k, JSON.stringify(v)); } catch (e) { /* sem espaço ou bloqueado: vale só nesta visita */ } };
  const salva = () => { if (nuvem && leu) { fila = JSON.parse(JSON.stringify(dados)); sobe(); } return grava('dados', dados); };
  function aoMudar(f) {
    ouve = f;
    const muda = (k, v) => { if (k === 'dados') { const novo = v || vazio(); if (canon(novo) === canon(dados)) return; dados = novo; f('dados'); } else if (k === 'analise') { analise = v || null; f('analise'); } };
    if (EXT) chrome.storage.onChanged.addListener((m) => { for (const k of Object.keys(m)) muda(k, m[k].newValue); });
    else addEventListener('storage', (e) => { if (e.key && e.key.startsWith('planejador.')) { try { muda(e.key.slice(11), JSON.parse(e.newValue)); } catch (x) { /* ignora */ } } });
  }

  // ---------- datas e números
  const agora = (d = new Date()) => { const z = -d.getTimezoneOffset(), p = (n) => String(Math.floor(Math.abs(n))).padStart(2, '0'); return new Date(d.getTime() + z * 6e4).toISOString().slice(0, 19) + (z < 0 ? '-' : '+') + p(z / 60) + ':' + p(z % 60); };
  const br = (n, casas = 0) => Number(n).toLocaleString('pt-BR', { minimumFractionDigits: casas, maximumFractionDigits: casas });
  const curto = (n) => (n >= 1e6 ? br(n / 1e6, 2) + ' mi' : n >= 1e4 ? br(n / 1e3) + ' mil' : br(n));
  const pct = (x) => { const v = Math.round(100 * x); return v > 0 ? '+' + v + '%' : v < 0 ? '\u2212' + Math.abs(v) + '%' : '0%'; };
  const hora = (t) => { const d = new Date(t), h = d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }); return d.toDateString() === new Date().toDateString() ? h : d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }) + ', ' + h; };
  const quando = (t) => { const h = hora(t); return (h.includes(',') ? 'em ' : 'às ') + h; };
  const tempo = (h) => { const m = Math.round(h * 60); return m < 60 ? m + ' min' : Math.floor(m / 60) + ' h' + (m % 60 ? ' ' + (m % 60) + ' min' : ''); };
  const nota = (i) => i.letra + (i.refino ? '+' + i.refino : '');
  const nome = (i) => i.item + ' ' + nota(i);

  // ---------- juntar uma leitura do jogo
  const chave = (i) => [i.item, i.letra, i.refino || 0].join('|');
  const igual = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  function junta(l) {
    const antes = JSON.stringify(dados), t = agora(), m = l.mochila, c = l.cacada, k = l.mercado;
    if (m) {
      // O item aberto ensina o nome de um ícone que o leitor não conhecia e a faixa do item.
      const faixas = {};
      for (const i of dados.mochila ? dados.mochila.itens : []) if (i.faixa) faixas[chave(i)] = i.faixa;
      for (const d of m.detalhes) { for (const a of d.arquivos) dados.nomes[a] = d.item; if (d.item && d.letra && d.faixa) faixas[chave(d)] = d.faixa; }
      const arruma = (i) => {
        const { travado, ...x } = i;
        if (!x.item && x.pista) { const a = x.pista.arquivos.find((y) => dados.nomes[y]); if (a) x.item = dados.nomes[a]; }
        if (x.item && x.letra) delete x.pista;
        const f = Math.max(faixas[chave(x)] || 0, travado ? FAIXAS.find((y) => y > m.campeao.nivel) || 0 : 0); if (f) x.faixa = f;
        return x;
      };
      const { nome: quem, ...resto } = m.campeao, corpo = { ...resto, equipados: resto.equipados.map(arruma) }, velho = dados.campeoes[quem];
      if (corpo.equipados.length || !velho) { const { lido_em, ...b } = velho || {}; if (!velho || !igual(b, corpo)) dados.campeoes[quem] = { ...corpo, lido_em: t }; }
      nivel(quem, corpo.nivel, t);
      const itens = m.mochila.itens.map(arruma), v = dados.mochila;
      // Com um filtro ligado, a lista vem menor: guarda a leitura mais completa enquanto o total for o mesmo.
      if (!v || v.total !== m.mochila.total || itens.length > v.itens.length || (itens.length === v.itens.length && !igual(v.itens, itens))) dados.mochila = { ...m.mochila, itens, lido_em: t };
    }
    if (c && c.campeoes.length && c.duracao_s) {
      const id = (x) => [x.duracao_s, x.ouro, x.abates].join('|');
      if (!dados.cacadas.some((x) => id(x) === id(c))) { dados.cacadas = [...dados.cacadas, { ...c, lido_em: t }].slice(-300); for (const x of c.campeoes) if (x.nivel) nivel(x.nome, x.nivel, t); }
    }
    if (k) { if (k.ouro) dados.ouro = k.ouro; for (const a of k.anuncios) anuncio({ refino: 0, ...a }, t); }
    if (JSON.stringify(dados) === antes) return false;
    dados.lido_em = t; return true;
  }
  function nivel(quem, n, t) { const L = dados.niveis[quem] || (dados.niveis[quem] = []), u = L[L.length - 1]; if (!u || u.nivel !== n) { L.push({ t, nivel: n }); if (L.length > 500) L.shift(); } }
  function anuncio(a, t = agora()) {
    const id = (x) => chave(x) + '|' + (x.faixa || ''), j = dados.mercado.findIndex((x) => id(x) === id(a)), v = j >= 0 ? dados.mercado[j] : {};
    if (j >= 0 && v.preco === a.preco && (!a.normal || v.normal === a.normal)) return;
    if (j >= 0) dados.mercado.splice(j, 1);
    dados.mercado = [...dados.mercado, { ...v, ...a, lido_em: t }].slice(-400);
  }

  // ---------- mudanças feitas à mão
  const bolsa = () => { if (!dados.mochila) dados.mochila = { total: null, espacos: null, itens: [] }; dados.mochila.total = null; dados.mochila.lido_em = agora(); return dados.mochila.itens; };
  const marca = () => { dados.lido_em = agora(); return salva(); };
  const pega = (L, i) => { const k = L.findIndex((x) => x.item && chave(x) === chave(i)); return k >= 0 ? L.splice(k, 1)[0] : null; };
  const mao = {
    nivel(quem, n) { dados.campeoes[quem].nivel = n; nivel(quem, n, agora()); return marca(); },
    campeao(quem, n) { dados.campeoes[quem] = { nivel: n, poder: null, equipados: [], lido_em: agora() }; nivel(quem, n, agora()); return marca(); },
    sai(quem) { const c = dados.campeoes[quem]; if (c) { bolsa().push(...c.equipados.filter((i) => i.item)); delete dados.campeoes[quem]; } return marca(); },
    guarda(i) { bolsa().push(i); return marca(); },
    tira(i) { pega(bolsa(), i); return marca(); },
    corrige(quem, velho, novo) { const L = quem ? dados.campeoes[quem].equipados : bolsa(), k = L.findIndex((x) => x.item && chave(x) === chave(velho)); if (k >= 0) L[k] = novo; return marca(); },
    // Põe um item no campeão. O que sai volta para a Mochila.
    poe(quem, velho, novo, daBolsa) {
      const L = dados.campeoes[quem].equipados, B = bolsa(), x = (daBolsa && pega(B, novo)) || novo, k = velho ? L.findIndex((y) => y.item && chave(y) === chave(velho)) : -1;
      if (k >= 0) { B.push(L[k]); L[k] = x; } else L.push(x);
      return marca();
    },
    // Aplica as trocas sugeridas de um campeão e de quem trocou item com ele.
    aplica(r, quem) {
      const S = new Set([quem]); for (let n = 0; n !== S.size;) { n = S.size; for (const c of r.campeoes) for (const i of c.trocas) if (i.vem && i.vem !== 'Mochila' && (S.has(c.nome) || S.has(i.vem))) { S.add(c.nome); S.add(i.vem); } }
      const B = bolsa(), F = r.campeoes.filter((c) => S.has(c.nome)); for (const c of F) B.push(...dados.campeoes[c.nome].equipados);
      for (const c of F) dados.campeoes[c.nome].equipados = [...c.build, c.bota].filter(Boolean).map((i) => pega(B, i) || { item: i.item, letra: i.letra, refino: i.refino || 0 });
      return marca();
    },
    cacada(c) { dados.cacadas = [...dados.cacadas, { ...c, lido_em: agora() }].slice(-300); return marca(); },
  };

  // ---------- arquivo
  const arquivo = () => ({
    formato: 'legends-idle-dados', versao: 1, salvo_em: agora(), lido_em: dados.lido_em,
    campeoes: Object.entries(dados.campeoes).map(([n, c]) => ({ nome: n, ...c })),
    mochila: dados.mochila, cacadas: dados.cacadas, niveis: dados.niveis, mercado: dados.mercado, arvores: dados.arvores, ouro: dados.ouro, nomes: dados.nomes,
  });
  async function baixar() {
    const nomeArq = 'legends-idle-' + agora().slice(0, 16).replace('T', '-').replace(':', '') + '.json', texto = JSON.stringify(arquivo(), null, 1);
    if (!EXT && window.claude && window.claude.use) { const d = await window.claude.use('downloads').catch(() => null); if (!d) throw new Error('Este navegador não deixou salvar o arquivo.'); await d.save({ filename: nomeArq, data: texto }); return nomeArq; }
    const url = URL.createObjectURL(new Blob([texto], { type: 'application/json' })), a = document.createElement('a');
    a.href = url; a.download = nomeArq; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 5000); return nomeArq;
  }
  // Aceita só o que tem a forma esperada. O resto do arquivo é descartado.
  function abrir(texto) {
    let j; try { j = JSON.parse(texto); } catch (e) { throw new Error('Este arquivo está incompleto ou foi alterado. Salve um novo pelo painel.'); }
    if (!j || j.formato !== 'legends-idle-dados' || j.versao !== 1) throw new Error('Este arquivo é de outro programa. Escolha o que começa com legends-idle.');
    const T = (v) => (typeof v === 'string' ? v.slice(0, 80) : null), N = (v) => (Number.isFinite(v) ? v : null), L = (v) => (Array.isArray(v) ? v : []), O = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.entries(v).filter(([k]) => k !== '__proto__') : []);
    const item = (i) => { const x = { item: T(i && i.item), letra: LETRAS.includes(i && i.letra) ? i.letra : null, refino: Math.min(10, Math.max(0, N(i && i.refino) || 0)) }; if (N(i && i.faixa)) x.faixa = i.faixa; if (i && i.encaixes) { const e = {}; for (const k of ['le', 'as_', 'cd']) if (N(i.encaixes[k])) e[k] = i.encaixes[k]; x.encaixes = e; } if (i && i.pista) x.pista = { arquivos: L(i.pista.arquivos).map(T).filter(Boolean).slice(0, 3), rotulos: L(i.pista.rotulos).map(T).slice(0, 3), textos: L(i.pista.textos).map(T).slice(0, 4), classe: T(i.pista.classe) }; return x; };
    const d = vazio();
    for (const c of L(j.campeoes).slice(0, 30)) if (T(c.nome) && N(c.nivel)) d.campeoes[c.nome] = { nivel: c.nivel, poder: N(c.poder), equipados: L(c.equipados).slice(0, 7).map(item), lido_em: T(c.lido_em) };
    if (j.mochila) d.mochila = { total: N(j.mochila.total), espacos: N(j.mochila.espacos), itens: L(j.mochila.itens).slice(0, 600).map(item), lido_em: T(j.mochila.lido_em) };
    d.cacadas = L(j.cacadas).slice(-300).map((c) => ({ duracao_s: N(c.duracao_s), ouro: N(c.ouro), abates: N(c.abates), campeoes: L(c.campeoes).slice(0, 8).map((x) => ({ nome: T(x.nome), nivel: N(x.nivel), xp: N(x.xp) })), lido_em: T(c.lido_em) }));
    for (const [n, v] of O(j.niveis)) d.niveis[n] = L(v).slice(-500).map((x) => ({ t: T(x.t), nivel: N(x.nivel) })).filter((x) => x.t && x.nivel && !isNaN(new Date(x.t)));
    d.mercado = L(j.mercado).slice(-400).map((x) => ({ ...item(x), preco: N(x.preco), normal: N(x.normal), lido_em: T(x.lido_em) })).filter((x) => x.item && x.letra && x.preco);
    for (const [n, v] of O(j.arvores)) if (T(v)) d.arvores[n] = T(v);
    for (const [n, v] of O(j.nomes)) if (T(v)) d.nomes[n] = T(v);
    for (const k of Object.keys(d.nomes)) if (/[.#$/[\]]/.test(k) && nuvem) delete d.nomes[k];
    d.ouro = N(j.ouro); d.lido_em = T(j.lido_em) || T(j.salvo_em);
    if (!Object.keys(d.campeoes).length) throw new Error('Este arquivo não tem nenhum campeão. Abra a Mochila com o painel ligado e salve de novo.');
    dados = d; return salva();
  }

  // ---------- conta
  let trab = null, seq = 0; const espera = new Map();
  function chama(fn, a, aviso) {
    if (!trab) {
      trab = new Worker('calculo/worker.js');
      trab.onmessage = ({ data }) => { const e = espera.get(data.id); if (!e) return; if ('p' in data) { if (e.aviso) e.aviso(data.p); return; } espera.delete(data.id); if (data.erro) e.nao(new Error(data.erro)); else e.sim(data.r); };
      trab.onerror = () => { for (const e of espera.values()) e.nao(new Error('A conta parou.')); espera.clear(); trab = null; };
    }
    return new Promise((sim, nao) => { const id = ++seq; espera.set(id, { sim, nao, aviso }); trab.postMessage({ id, fn, a }); });
  }
  function cancela() { if (!trab) return; trab.terminate(); trab = null; for (const e of espera.values()) e.nao(new Error('cancelada')); espera.clear(); }
  const curta = (L) => (L || []).map((i) => [i.item, i.letra, i.refino || 0, i.faixa || 0, i.encaixes || 0]);
  const chaveConta = () => { const f = arquivo(), u = f.cacadas.filter((c) => c.duracao_s > 300).pop(); return VERSAO + canon([f.campeoes.map((c) => [c.nome, c.nivel, curta(c.equipados)]).sort((a, b) => (a[0] < b[0] ? -1 : 1)), curta(f.mochila && f.mochila.itens), f.arvores, u || null]); };
  const emDia = () => !!analise && analise.chave === chaveConta();
  async function conta(aviso) {
    const faz = async () => {
      const k = chaveConta(); if (emDia()) return analise.r;
      const g = await le('analise'); if (g && g.chave === k) { analise = g; return g.r; }
      const r = await chama('resumo', [arquivo()], aviso); analise = { chave: k, r, em: agora() }; await grava('analise', analise); return r;
    };
    // O painel e a página podem estar abertos juntos: só um deles calcula por vez.
    return navigator.locks ? navigator.locks.request('planejador-conta', faz) : faz();
  }

  return {
    mao, cancela, get aviso() { return aviso; }, espaco: (quem, atual) => chama('espaco', [arquivo(), quem, atual]), campeoes: () => chama('campeoes', []), botas: () => chama('botas', []),
    EXT, LETRAS, le, salva, aoMudar, junta, anuncio, arquivo, baixar, abrir, conta, emDia, agora, br, curto, pct, hora, quando, tempo, nota, nome, chave,
    avaliar: (r, lista, aviso) => chama('avaliar', [arquivo(), r, lista], aviso), itens: () => chama('itens', []),
    async carrega() { const d = await le('dados'); if (d) dados = { ...vazio(), ...d }; analise = (await le('analise')) || null; await ligaNuvem(); },
    apaga() { dados = vazio(); analise = null; grava('analise', null); return salva(); },
    get dados() { return dados; }, get analise() { return analise; },
  };
})();
