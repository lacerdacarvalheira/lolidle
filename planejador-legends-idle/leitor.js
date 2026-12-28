// Lê o que já está desenhado na tela do jogo e devolve um objeto. Só isso.
//
// Este arquivo nunca:
//   - clica, digita ou muda qualquer coisa na página;
//   - faz pedidos ao servidor do jogo ou a qualquer outro endereço;
//   - lê cookies, senhas ou campos de texto;
//   - guarda o chat ou nomes de outros jogadores: o texto da página é percorrido só para
//     achar a Mochila, o Mercado e o Relatório da caçada. Do Mercado saem item e preço,
//     sem o nome de quem vende.
//
// Ele roda só enquanto o painel está aberto e devolve o que leu ao painel.
(() => {
  const ITENS = globalThis.PLANEJADOR_ITENS || {};
  const CAMPEOES = ['Ahri', 'Aurelion Sol', 'Braum', 'Darius', 'Draven', 'Ezreal', 'Galio', 'Garen', 'Irelia', 'Katarina',
    'Locke', 'Lulu', 'Lux', 'Singed', 'Sion', 'Twitch', 'Yasuo', 'Yone', 'Zeri'];
  const LETRAS = new Set(['D', 'C', 'B', 'A', 'S', 'SS', 'SSS']);

  // ---------- texto
  const plano = (t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const limpo = (t) => String(t || '').replace(/\s+/g, ' ').trim();
  const inteiro = (t) => { const n = String(t || '').replace(/\D/g, ''); return n ? Number(n) : null; };
  // "690,6 mil", "1,08 mi", "690.6K", "415.132"
  const quantia = (t) => {
    const m = limpo(t).match(/^([\d.,]+)\s*(mil|milh\w*|mi|bi|k|m|b)?\b/i);
    if (!m) return null;
    const u = (m[2] || '').toLowerCase();
    if (!u) return inteiro(m[1]);
    const n = Number(m[1].replace(',', '.'));
    const vezes = u === 'mil' || u === 'k' ? 1e3 : u === 'bi' || u === 'b' ? 1e9 : 1e6;
    return Number.isFinite(n) ? Math.round(n * vezes) : null;
  };
  const visivel = (el) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== 'hidden'; };

  const textos = (raiz) => {
    const saida = [];
    const anda = document.createTreeWalker(raiz, NodeFilter.SHOW_TEXT);
    while (anda.nextNode()) {
      const t = limpo(anda.currentNode.nodeValue), pai = anda.currentNode.parentElement;
      if (t && pai && !['SCRIPT', 'STYLE', 'TEXTAREA', 'INPUT', 'NOSCRIPT'].includes(pai.tagName)) saida.push({ t, el: pai });
    }
    return saida;
  };

  // ---------- itens
  const porNome = new Map();
  for (const [arquivo, nome] of Object.entries(ITENS)) { porNome.set(plano(nome), nome); porNome.set(plano(arquivo), nome); }
  const nomes = [...porNome.keys()].filter((k) => k.length >= 4).sort((a, b) => b.length - a.length);

  const enderecos = (el) => {
    const lista = [];
    for (const x of [el, ...el.querySelectorAll('*')]) {
      if (x.tagName === 'IMG') lista.push(x.currentSrc || x.src);
      if (x.tagName === 'image') lista.push(x.getAttribute('href') || x.getAttribute('xlink:href'));
      const fundo = getComputedStyle(x).backgroundImage;
      if (fundo && fundo !== 'none') for (const m of fundo.matchAll(/url\(["']?([^"')]+)["']?\)/g)) lista.push(m[1]);
    }
    return lista.filter((u) => u && !u.startsWith('data:'));
  };
  const arquivoDe = (u) => decodeURIComponent(u.split(/[?#]/)[0].split('/').pop() || '');
  const itemDoArquivo = (arquivo) => {
    // Aceita "infinity-edge.png", "infinity-edge-3f9a1c.png" e "infinity-edge.3f9a1c.webp".
    const base = arquivo.toLowerCase().replace(/\.[a-z0-9]+$/, '');
    if (ITENS[base]) return ITENS[base];
    const semCodigo = base.replace(/[-._][a-z0-9_]{6,}$/, '');
    return ITENS[semCodigo] || null;
  };
  const rotulos = (el) => {
    const lista = [];
    for (const x of [el, ...el.querySelectorAll('*')]) for (const a of ['aria-label', 'title', 'alt', 'data-name', 'data-item']) { const v = x.getAttribute(a); if (v) lista.push(limpo(v)); }
    return [...new Set(lista)];
  };
  const itemDoRotulo = (r) => { const p = plano(r); if (porNome.has(p)) return porNome.get(p); const k = nomes.find((n) => p.includes(n)); return k ? porNome.get(k) : null; };

  const temFigura = (el) => !!el.querySelector('img,canvas,svg image') || enderecos(el).length > 0;
  const quadrado = (el) => { const r = el.getBoundingClientRect(); return r.width >= 20 && r.height >= 20 && r.width <= 240 && r.height <= 240 && Math.max(r.width, r.height) / Math.min(r.width, r.height) < 1.8; };

  // Sobe do texto da letra até o menor quadro que tem a figura do item.
  const quadroDaLetra = (el) => {
    for (let x = el, i = 0; x && i < 6; x = x.parentElement, i++) {
      if (textos(x).filter((n) => LETRAS.has(n.t)).length > 1) return null;
      if (quadrado(x) && temFigura(x)) return x;
    }
    return null;
  };
  const quadros = (raiz) => {
    const achados = new Set();
    for (const { t, el } of textos(raiz)) if (LETRAS.has(t)) { const q = quadroDaLetra(el); if (q) achados.add(q); }
    // Se a letra não for texto, reconhece o quadro pela figura.
    for (const img of raiz.querySelectorAll('img')) {
      if (!itemDoArquivo(arquivoDe(img.currentSrc || img.src)) || !quadrado(img)) continue;
      if ([...achados].some((q) => q.contains(img))) continue;
      achados.add(img.parentElement && quadrado(img.parentElement) ? img.parentElement : img);
    }
    return [...achados].filter(visivel).sort((a, b) => (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1));
  };
  // O jogo põe um cadeado embaixo, à esquerda, no item que o campeão aberto ainda não pode usar.
  // O cadeado de cima, à direita, é o de quem trancou o item para não vender, e esse não conta.
  const cadeado = (q) => {
    const r = q.getBoundingClientRect();
    return [...q.querySelectorAll('img,svg,[class],[aria-label],[title]')].some((x) => {
      const nome = [x.tagName === 'IMG' ? arquivoDe(x.currentSrc || x.src) : '', x.getAttribute('class'), x.getAttribute('aria-label'), x.getAttribute('title'), ...(x.children.length ? [] : enderecos(x).map(arquivoDe))].join(' ');
      if (!/lock|cadeado|trava|bloque/i.test(nome)) return false;
      const c = x.getBoundingClientRect(); return c.width > 0 && c.width < r.width * .7 && c.top + c.height / 2 > r.top + r.height / 2 && c.left + c.width / 2 < r.left + r.width / 2;
    });
  };
  const leItem = (q) => {
    const arquivos = enderecos(q).map(arquivoDe), rs = rotulos(q), ts = textos(q).map((n) => n.t);
    let item = null;
    for (const a of arquivos) { item = itemDoArquivo(a); if (item) break; }
    if (!item) for (const r of rs) { item = itemDoRotulo(r); if (item) break; }
    let letra = ts.find((t) => LETRAS.has(t)) || null;
    if (!letra) for (const r of rs) { const m = r.match(/(?:letra|qualidade|quality)\s*(SSS|SS|S|A|B|C|D)\b/i); if (m) { letra = m[1].toUpperCase(); break; } }
    let refino = 0;
    for (const t of [...ts, ...rs]) { const m = t.match(/(?:^|\s)\+(\d{1,2})(?!\d)/); if (m) { refino = Number(m[1]); break; } }
    const saida = { item, letra, refino };
    if (cadeado(q)) saida.travado = true;
    if (!item || !letra) saida.pista = { arquivos: arquivos.slice(0, 3), rotulos: rs.slice(0, 3), textos: ts.slice(0, 4), classe: limpo(q.getAttribute('class')).slice(0, 120) };
    return saida;
  };

  // ---------- janelas
  const RE_CAMPEAO = new RegExp('^(' + CAMPEOES.join('|') + ')\\s*[·•|,-]?\\s*(?:Nv|Lv|Niv|Nível|Nivel|Level)\\.?\\s*(\\d{1,3})$', 'i');
  const nomeCerto = (n) => CAMPEOES.find((c) => plano(c) === plano(n));
  const subirAte = (el, serve) => { for (let x = el; x && x !== document.body && x !== document.documentElement; x = x.parentElement) if (serve(x)) return x; return null; };

  const titulo = (nomes) => new RegExp('^(' + nomes + ')(\\s*[·•-].*)?$', 'i');
  const MOCHILA = titulo('Mochila|Bag|Backpack|Inventory'), MERCADO = titulo('Mercado|Market'), CACADA = titulo('Relatório da caçada|Hunt report');
  const RE_CONTA = /(\d{1,3})\s*\/\s*(\d{2,3})/;

  // O item aberto aparece de novo, com nome, faixa e botões. Esse quadro não é outro item da Mochila.
  const RE_DETALHE = /Equipar|\bEquip\b|Venda|\bSell\b|Qualidade|Quality|Faixa\s*\d|Tier\s*\d|Band\s*\d|Poder do item|Item power/i;
  const caixaDe = (q, todos, limite) => { let x = q; while (x.parentElement && x.parentElement !== limite && !todos.some((o) => o !== q && x.parentElement.contains(o))) x = x.parentElement; return x; };
  const leDetalhe = (q, caixa) => {
    const i = leItem(q), ts = textos(caixa).map((n) => n.t), nome = ts.map((t) => porNome.get(plano(t.replace(/\s*\+\d+$/, '')))).find(Boolean);
    const faixa = ts.join(' ').match(/(?:Faixa|Tier|Band)\s*(\d{1,3})/i);
    return { item: i.item || nome || null, letra: i.letra, refino: i.refino, faixa: faixa ? Number(faixa[1]) : null, arquivos: nome && !i.item ? enderecos(q).map(arquivoDe).slice(0, 2) : [] };
  };

  const leMochila = () => {
    const alvos = [];
    for (const { el } of textos(document.body)) for (let x = el, i = 0; x && i < 3; x = x.parentElement, i++) {
      const t = limpo(x.textContent); if (t.length > 40) break;
      const m = t.match(RE_CAMPEAO); if (m && visivel(x)) { alvos.push({ el: x, nome: nomeCerto(m[1]), nivel: Number(m[2]) }); break; }
    }
    for (const a of alvos) {
      const janela = subirAte(a.el, (x) => textos(x).some((n) => MOCHILA.test(n.t)) && quadros(x).length > 0);
      if (!janela) continue;
      const todos = quadros(janela), depois = todos.filter((q) => a.el.compareDocumentPosition(q) & Node.DOCUMENT_POSITION_FOLLOWING);
      // Os equipados são o primeiro grupo de até 7 quadros depois do nome do campeão, antes da contagem da Mochila.
      const tabela = (x) => textos(x).some((n) => RE_CONTA.test(n.t)) || !!x.querySelector('input');
      let grupo = [];
      if (depois.length && !(() => { const c = textos(janela).find((n) => RE_CONTA.test(n.t)); return c && c.el.compareDocumentPosition(depois[0]) & Node.DOCUMENT_POSITION_FOLLOWING; })()) {
        let caixa = depois[0];
        while (caixa.parentElement && caixa.parentElement !== janela && !tabela(caixa.parentElement) && depois.filter((q) => caixa.parentElement.contains(q)).length <= 7) caixa = caixa.parentElement;
        grupo = depois.filter((q) => caixa.contains(q));
      }
      const texto = textos(janela).map((n) => n.t).join(' '), conta = texto.match(RE_CONTA), poder = texto.match(/(?:Poder|Power)\s*([\d.,]+)/i);
      const itens = [], detalhes = [];
      for (const q of depois) {
        if (grupo.includes(q)) continue;
        const caixa = caixaDe(q, todos, janela);
        if (caixa !== q && RE_DETALHE.test(textos(caixa).map((n) => n.t).join(' '))) { detalhes.push(leDetalhe(q, caixa)); continue; }
        const i = leItem(q); if (i.item || i.letra) itens.push(i);
      }
      return {
        campeao: { nome: a.nome, nivel: a.nivel, poder: poder ? inteiro(poder[1]) : null, equipados: grupo.map(leItem) },
        mochila: { total: conta ? Number(conta[1]) : null, espacos: conta ? Number(conta[2]) : null, itens },
        detalhes,
      };
    }
    return null;
  };

  const RE_NUMERO = /^\d{1,3}(?:[.,]\d{3})+$|^\d+(?:[.,]\d+)?\s*(?:mil|mi|bi|k|m|b)$|^\d+$/i;
  const leMercado = () => {
    for (const cab of textos(document.body).filter((n) => MERCADO.test(n.t) && visivel(n.el))) {
      const janela = subirAte(cab.el, (x) => { const t = textos(x).map((n) => n.t); return t.some((v) => /^(Comprar|Buy|Quem vende|Sellers)\b/i.test(v)) && t.some((v) => porNome.has(plano(v))); });
      if (!janela) continue;
      const ns = textos(janela).filter((n) => visivel(n.el)), ts = ns.map((n) => n.t), saida = new Map();
      const guarda = (x) => { if (x.item && x.letra && x.preco >= 100) { const k = [x.item, x.letra, x.refino, x.faixa].join('|'); saida.set(k, { ...(saida.get(k) || {}), ...Object.fromEntries(Object.entries(x).filter(([, v]) => v !== null)) }); } };
      // Lista: uma linha por anúncio, com item, letra, nível e preço.
      for (const n of ns) {
        const item = porNome.get(plano(n.t)); if (!item) continue;
        for (let x = n.el, i = 0; x && x !== janela && i < 5; x = x.parentElement, i++) {
          const v = textos(x).map((y) => y.t); if (v.filter((t) => porNome.has(plano(t))).length > 1) break;
          const l = v.map((t) => t.match(/^(SSS|SS|S|A|B|C|D)(?:\s*\+(\d{1,2}))?$/)).find(Boolean), num = v.filter((t) => RE_NUMERO.test(t)).map(quantia);
          if (!l || num.length < 2) continue;
          const r = v.map((t) => t.match(/^\+(\d{1,2})$/)).find(Boolean);
          guarda({ item, letra: l[1], refino: Number(l[2] || (r && r[1]) || 0), faixa: num[0] <= 500 ? num[0] : null, preco: num.slice(1).find((q) => q >= 100) || null });
          break;
        }
      }
      // Anúncio aberto: preço mais barato, preço normal e nível pedido.
      const quem = ts.findIndex((t) => /^(Quem vende|Sellers)$/i.test(t));
      const compra = ts.map((t) => t.match(/^(?:Comprar por|Buy for)\s*([\d.,]+\s*(?:mil|mi|k|m)?)$/i)).find(Boolean);
      if (quem > 0 || compra) {
        const fim = quem > 0 ? quem : ts.length, seletor = janela.querySelector('select'), variante = [...ts, seletor && seletor.selectedOptions[0] ? limpo(seletor.selectedOptions[0].textContent) : ''].map((t) => t.match(/^(SSS|SS|S|A|B|C|D)\s*\+(\d{1,2})\s*[·•-]\s*(?:Nv|Lv)\.?\s*(\d{1,3})$/i)).find(Boolean);
        const q = quadros(janela).pop(), i = q ? leItem(q) : {};
        let onde = -1; for (let k = 0; k < fim; k++) if (porNome.has(plano(ts[k])) && (!i.item || porNome.get(plano(ts[k])) === i.item)) onde = k;
        const item = onde >= 0 ? porNome.get(plano(ts[onde])) : i.item, resto = onde >= 0 ? ts.slice(onde + 1, fim) : [];
        const preco = compra ? quantia(compra[1]) : resto.filter((t) => RE_NUMERO.test(t)).map(quantia).find((v) => v >= 100), normal = resto.join(' ').match(/normal\s*([\d.,]+\s*(?:mil|mi|k|m)?)\b/i);
        guarda({ item, letra: variante ? variante[1].toUpperCase() : i.letra, refino: variante ? Number(variante[2]) : i.refino || 0, faixa: variante ? Number(variante[3]) : null, preco: preco || null, normal: normal ? quantia(normal[1]) : null });
      }
      // Seu ouro: o primeiro número grande antes da lista de letras.
      const topo = ts.slice(ts.indexOf(cab.t) + 1), ate = topo.findIndex((t) => LETRAS.has(t) || porNome.has(plano(t))), ouro = topo.slice(0, ate < 0 ? 12 : ate).find((t) => /^\d{1,3}([.,]\d{3})+$/.test(t));
      return { ouro: ouro ? inteiro(ouro) : null, anuncios: [...saida.values()] };
    }
    return null;
  };

  const leCacada = () => {
    const cab = textos(document.body).find((n) => CACADA.test(n.t) && visivel(n.el));
    if (!cab) return null;
    const janela = subirAte(cab.el, (x) => { const t = textos(x).map((n) => n.t); return t.some((v) => /^(Abates|Kills)$/i.test(v)) && t.some((v) => nomeCerto(v)); });
    if (!janela) return null;
    const ts = textos(janela).map((n) => n.t);
    const depoisDe = (re) => { const i = ts.findIndex((t) => re.test(t)); return i < 0 ? null : quantia(ts.slice(i + 1, i + 3).join(' ')); };
    let duracao = null;
    for (const t of ts) { const m = t.match(/^(?:(\d+)\s*h)?\s*(?:(\d+)\s*min)?\s*(?:(\d+)\s*s)?$/i); if (m && (m[1] || m[2] || m[3])) { duracao = (Number(m[1]) || 0) * 3600 + (Number(m[2]) || 0) * 60 + (Number(m[3]) || 0); break; } }
    const campeoes = [];
    ts.forEach((t, i) => {
      const nome = nomeCerto(t); if (!nome || campeoes.some((c) => c.nome === nome)) return;
      let fim = ts.findIndex((v, j) => j > i && nomeCerto(v)); if (fim < 0) fim = i + 10;
      const bloco = ts.slice(i + 1, fim).join(' ');
      const nv = bloco.match(/(?:Nv|Lv|Nível|Level)\.?\s*(\d+)/i), xp = bloco.match(/([\d.,]+\s*(?:mil|mi|bi|k|m|b)?)\s*XP/i);
      if (nv || xp) campeoes.push({ nome, nivel: nv ? Number(nv[1]) : null, xp: xp ? quantia(xp[1]) : null });
    });
    return { duracao_s: duracao, ouro: depoisDe(/^(Ouro|Gold)$/i), abates: depoisDe(/^(Abates|Kills)$/i), campeoes };
  };

  return { mochila: leMochila(), cacada: leCacada(), mercado: leMercado() };
})();
