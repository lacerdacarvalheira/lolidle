// Compara builds com os itens lidos do jogo. Recebe o arquivo de dados e devolve um resumo.
// Roda num worker da página e também no Node, para os testes.
(function (G) {
  const M = G.MOTOR, D = G.DADOS, LETRAS = ['D', 'C', 'B', 'A', 'S', 'SS', 'SSS'];
  // Refino, pela wiki: multiplica o valor da letra.
  const REFINO = [1, 1.02, 1.04, 1.07, 1.1, 1.14, 1.18, 1.23, 1.29, 1.36, 1.45];
  for (const l of LETRAS) for (let r = 1; r <= 10; r++) D.LET[l + '+' + r] = D.LET[l] * REFINO[r];
  const SLUG = Object.fromEntries(Object.entries(D.PT).map(([k, v]) => [v, k]));
  const EMPATE = .015; // abaixo de 2% (já arredondado) fica dentro da margem da conta
  const FIRME = .8, TESTE = .6; // parte dos cenários em que a troca ganha: firme ou só para testar

  // 48 cenários: do nível de hoje até 10 acima (o dano anda em degraus, então um nível só engana, e o time
  // sobe rápido), monstros por grupo, tempo de reação, caminhada e talentos. A busca usa 8 e a conferência, todos.
  const NIVEIS = [0, 3, 6, 10], CEN = [];
  for (const dl of NIVEIS) for (const n of [2, 3, 4, 5]) for (const [h, walk, tc] of [[.6, 7.5, 0], [1.4, 8.5, 1], [.6, 10, 1]]) CEN.push({ dl, n, h, walk, tc });
  const POUCOS = CEN.filter((_, k) => [1, 8, 12, 19, 25, 32, 36, 43].includes(k));
  const media = (v) => v.reduce((x, y) => x + y, 0) / v.length;

  const nota = (i) => { const e = [...Object.entries(i.encaixes || {}), ...(i.faixa ? [['fx', i.faixa]] : [])]; return i.letra + (i.refino ? '+' + i.refino : '') + (e.length ? '#' + e.map(([k, v]) => k + ':' + v).join(';') : ''); };
  const chave = (i) => i.item + '|' + nota(i);
  const conhece = (i) => !!(i && i.item && i.letra && D.IT[i.item]);
  const eBota = (i) => !!D.IT[i.item].bota;
  const lendario = (i) => D.IT[i.item].b >= 20;
  const serve = (c, i) => (!i.faixa || c.nivel >= i.faixa) && (c.nivel >= 20 || !lendario(i));
  // Faixas do jogo: o item pede o primeiro nível da faixa dele. Sem a faixa lida, um item que está num
  // campeão de faixa maior só é sugerido para quem já chegou nessa faixa.
  const FAIXAS = [1, 20, 50, 100, 150, 200, 250, 300, 350, 400, 450, 500], faixaDe = (n) => FAIXAS.filter((f) => f <= n).pop() || 1;
  const passa = (dono, c, i) => serve(c, i) && (!!i.faixa || faixaDe(c.nivel) >= faixaDe(dono.nivel));
  const limpo = (i) => ({ item: i.item, letra: i.letra, refino: i.refino || 0, ...(i.faixa ? { faixa: i.faixa } : {}), ...(i.encaixes ? { encaixes: i.encaixes } : {}) });

  const memo = new Map(), zonas = new Map();
  function zonaDe(c, nivel) {
    const L = [...c.itens.filter(Boolean), ...(c.bota ? [c.bota] : [])], k = [c.n, nivel, c.arvore, ...L.map(chave)].join('~');
    if (!zonas.has(k)) zonas.set(k, M.calc(c.n, nivel, c.arvore, Object.fromEntries(L.map((i) => [i.item, nota(i)]))).z);
    return zonas.get(k);
  }
  function valor(c, itens, cen = POUCOS) {
    const vivos = itens.filter(Boolean), k = [c.n, c.nivel, c.arvore, c.bota ? chave(c.bota) : '', cen.length, cen === POUCOS ? zonaDe(c, c.nivel) : '', ...vivos.map(chave).sort()].join('~');
    let v = memo.get(k); if (v) return v;
    const I = Object.fromEntries([...vivos, ...(c.bota ? [c.bota] : [])].map((i) => [i.item, nota(i)])), talentos = M.caminho(c.n, c.arvore), po = D.PO[c.n + '|' + c.arvore] || {};
    // A busca usa a zona da build de hoje. A conferência escolhe a melhor zona de cada build em cada nível.
    const Z = Object.fromEntries(NIVEIS.map((dl) => [dl, cen === POUCOS ? zonaDe(c, c.nivel + dl) : M.calc(c.n, c.nivel + dl, c.arvore, I, null, 6).z]));
    v = cen.map(({ dl, ...o }) => new M.Sim(c.n, I, c.nivel + dl, talentos, { ...o, ...po }, Z[dl]).go().xph);
    if (memo.size > 40000) memo.clear();
    memo.set(k, v); return v;
  }
  const xp = (c, itens, cen) => media(valor(c, itens, cen));
  const unico = (L) => { const n = L.filter(Boolean).map((i) => i.item); return new Set(n).size === n.length; };
  const troca = (L, k, x) => L.map((a, j) => (j === k ? x : a));
  function ganho(c, A, B) { const a = valor(c, A, CEN), b = valor(c, B, CEN), d = a.map((x, k) => b[k] / x - 1); return { g: media(b) / media(a) - 1, vence: d.filter((x) => x > 0).length / CEN.length, min: Math.min(...d), max: Math.max(...d) }; }
  // Melhor lugar para um item: escolhe com 8 cenários e confere nos 48.
  function encaixe(c, itens, x) {
    const O = []; itens.forEach((_, k) => { const L = troca(itens, k, x); if (unico(L)) O.push({ k, L, v: xp(c, L) }); });
    if (!O.length) return null;
    O.sort((a, b) => b.v - a.v);
    const o = O[0]; return { k: o.k, L: o.L, sai: itens[o.k], ...ganho(c, itens, o.L) };
  }

  function arvoreDe(n, itens, escolhida) {
    const A = D.TREES[n].map((t) => ({ nome: t.name, bate: t.set.filter((x) => itens.some((i) => i.item === x)).length }));
    return A.some((a) => a.nome === escolhida) ? escolhida : A.sort((a, b) => b.bate - a.bate)[0].nome;
  }
  function monta(dados) {
    const fora = [], T = [];
    for (const c of dados.campeoes || []) {
      const n = SLUG[c.nome]; if (!n || !(c.nivel > 0)) continue;
      const bons = c.equipados.filter((i) => { if (conhece(i)) return true; fora.push({ onde: c.nome, ...i }); return false; });
      const seis = bons.filter((i) => !eBota(i)).slice(0, 6).map(limpo); while (seis.length < 6) seis.push(null);
      const b = bons.find(eBota);
      T.push({ nome: c.nome, n, nivel: c.nivel, itens: seis, bota: b ? limpo(b) : null, arvore: arvoreDe(n, seis.filter(Boolean), (dados.arvores || {})[c.nome]) });
    }
    T.sort((a, b) => b.nivel - a.nivel);
    const novato = T.some((c) => c.nivel < 20 || c.itens.includes(null));
    const bolsa = ((dados.mochila && dados.mochila.itens) || []).filter((i) => { if (conhece(i)) return true; fora.push({ onde: 'Mochila', ...i }); return false; }).filter((i) => !eBota(i) && (novato || lendario(i))).map(limpo);
    return { T, bolsa, fora };
  }

  const ZONAS = { 'rota-inferior': 'Rota Inferior', 'rota-do-meio': 'Rota do Meio', krugs: 'Krugs', lobos: 'Lobos', acuaminas: 'Acuâminas', rubrivira: 'Rubrivira', gromp: 'Gromp', azupora: 'Azuporã', 'rota-superior': 'Rota Superior' };
  const nomeZona = (z) => { const m = z.match(/^(.*?)-(azul|vermelho|vermelha)$/); return m ? (ZONAS[m[1]] || m[1]) + ' \u00b7 ' + m[2][0].toUpperCase() + m[2].slice(1) : ZONAS[z] || z; };
  // Melhor zona para a build sugerida, no nível de agora, e quanto ela rende a mais que a segunda.
  function zona(c, itens) {
    const I = Object.fromEntries([...itens.filter(Boolean), ...(c.bota ? [c.bota] : [])].map((i) => [i.item, nota(i)]));
    const L = M.zonas(c.nivel).map((z) => [z, M.calc(c.n, c.nivel, c.arvore, I, z).v]).sort((a, b) => b[1] - a[1]);
    return L.length ? { nome: nomeZona(L[0][0]), outra: L[1] ? nomeZona(L[1][0]) : null, mais: L[1] ? L[0][1] / L[1][1] - 1 : null } : null;
  }

  function resumo(dados, aviso = () => {}) {
    const { T, bolsa, fora } = monta(dados), cacas = (dados.cacadas || []).filter((h) => h.duracao_s > 300 && h.campeoes.length), caca = cacas.filter((h) => h.ouro).pop();
    const E = T.map((c) => c.itens.slice()), de = T.map((c) => c.itens.map(() => null)), B = bolsa.map((i) => ({ i, onde: 'Mochila' })), passos = [];
    // 1. Quanto cada item da Mochila rende em cada campeão, na build de hoje.
    const unicos = [...new Map(bolsa.map((i) => [chave(i), i])).values()], tabela = [];
    unicos.forEach((x, k) => {
      const por = {};
      for (const c of T) { const e = serve(c, x) ? encaixe(c, c.itens, x) : null; por[c.nome] = e ? { g: e.g, vence: e.vence, sai: e.sai && e.sai.item } : { g: null, motivo: serve(c, x) ? 'já usa' : 'nível ' + (x.faixa || 20) }; }
      const g = Math.max(-1, ...Object.values(por).map((p) => p.g ?? -1));
      tabela.push({ ...x, qtd: bolsa.filter((i) => chave(i) === chave(x)).length, por, melhor: g });
      aviso((k + 1) / unicos.length * .6);
    });
    // 2. Divisão de tudo entre os campeões, uma troca por vez, sempre a que mais rende.
    for (let vez = 0; vez < 14; vez++) {
      const O = [], base = T.map((c, k) => xp(c, E[k]));
      T.forEach((c, k) => E[k].forEach((velho, i) => {
        B.forEach((b, j) => { if (!serve(c, b.i)) return; const L = troca(E[k], i, b.i); if (unico(L)) O.push({ g: xp(c, L) - base[k], pares: [[k, L]], faz: () => { const o = de[k][i]; E[k][i] = b.i; de[k][i] = b.onde; if (velho) B[j] = { i: velho, onde: o || c.nome }; else B.splice(j, 1); } }); });
        for (let p = k + 1; p < T.length; p++) E[p].forEach((x, j) => {
          if (!velho && !x) return; if ((x && !passa(T[p], c, x)) || (velho && !passa(c, T[p], velho))) return;
          const L = troca(E[k], i, x), Q = troca(E[p], j, velho); if (!unico(L) || !unico(Q)) return;
          O.push({ g: xp(c, L) + xp(T[p], Q) - base[k] - base[p], pares: [[k, L], [p, Q]], faz: () => { const a = de[k][i] || c.nome, b = de[p][j] || T[p].nome; E[k][i] = x; E[p][j] = velho; de[k][i] = b; de[p][j] = a; } });
        });
      }));
      O.sort((a, b) => b.g - a.g);
      // Confere nos 48 cenários as 6 melhores trocas com a Mochila de cada campeão e as 12 melhores entre campeões.
      const F = [...T.flatMap((_, k) => O.filter((o) => o.pares.length === 1 && o.pares[0][0] === k).slice(0, 6)), ...O.filter((o) => o.pares.length === 2).slice(0, 12)];
      for (const o of F) {
        const a = o.pares.map(([q]) => valor(T[q], E[q], CEN)), n = o.pares.map(([q, L]) => valor(T[q], L, CEN));
        const soma = (V, i) => V.reduce((s, v) => s + v[i], 0), d = CEN.map((_, i) => soma(n, i) - soma(a, i));
        o.g = media(d); o.vence = d.filter((x) => x > 0).length; o.parte = o.g / media(a.map(media));
      }
      const b = F.filter((o) => o.vence >= FIRME * CEN.length && o.parte >= (o.pares.length > 1 ? .03 : EMPATE)).sort((x, y) => y.g - x.g)[0];
      aviso(.6 + .4 * Math.min(1, (vez + 1) / 6));
      if (!b) break; b.faz(); passos.push(b.vence);
    }
    // Acerto final: com os mesmos itens novos, vê se é melhor tirar outro item do que o escolhido no caminho.
    T.forEach((c, k) => { for (let vez = 0; vez < 3; vez++) {
      let m = null; const agora = xp(c, E[k], CEN);
      E[k].forEach((novo, i) => { const velho = c.itens[i]; if (!novo || !velho || chave(novo) === chave(velho)) return; const na = B.findIndex((b) => b.i === velho); if (na < 0) return;
        E[k].forEach((outro, j) => { if (j === i || !outro || !c.itens[j] || chave(outro) !== chave(c.itens[j])) return; const L = troca(troca(E[k], i, velho), j, novo), g = xp(c, L, CEN) / agora - 1; if (unico(L) && g > .002 && (!m || g > m.g)) m = { g, L, i, j, na, outro }; }); });
      if (!m) break;
      E[k] = m.L; de[k][m.j] = de[k][m.i]; de[k][m.i] = null; B[m.na] = { i: m.outro, onde: c.nome };
    } });
    // Entre dois iguais, usa o de letra e refino mais fortes.
    const forca = (i) => D.LET[nota(i).split('#')[0]];
    T.forEach((c, k) => E[k].forEach((i, s) => { if (!i || !de[k][s]) return; for (const b of B) if (b.i.item === i.item && serve(c, b.i) && forca(b.i) > forca(E[k][s])) { const o = de[k][s]; [E[k][s], b.i] = [b.i, E[k][s]]; de[k][s] = b.onde; b.onde = o; } }));
    // 3. Resultado por campeão.
    const campeoes = T.map((c, k) => {
      const antes = xp(c, c.itens, CEN), g = ganho(c, c.itens, E[k]), u = cacas.filter((h) => h.campeoes.some((x) => x.nome === c.nome && x.xp)).pop(), r = u && u.campeoes.find((x) => x.nome === c.nome);
      // Um item que voltou para o mesmo dono só mudou de espaço, então não conta como troca.
      const tinha = c.itens.filter(Boolean).map(chave), novos = E[k].filter((i) => i && !tinha.includes(chave(i))), saiu = c.itens.filter((i) => i && !E[k].some((e) => e && chave(e) === chave(i)));
      const build = E[k].map((i, s) => { if (!i) return null; const novo = novos.includes(i); return { ...i, novo, vem: novo ? de[k][s] : null }; });
      const mesmo = build.filter((i, s) => i && i.novo && saiu.includes(c.itens[s]));
      const resto = saiu.filter((i) => !build.some((b, s) => mesmo.includes(b) && c.itens[s] === i));
      const trocas = build.filter((i, s) => { if (!i || !i.novo) return false; i.sai = mesmo.includes(i) ? c.itens[s] : resto.shift() || null; return true; });
      // Sem troca firme, mostra a melhor que ganha na média, para testar no jogo.
      let teste = null;
      if (!trocas.length) for (const { i } of B) { const na = tabela.find((x) => chave(x) === chave(i)); if (!serve(c, i) || !na || !(na.por[c.nome].g >= EMPATE)) continue; const e = encaixe(c, E[k], i); if (e && e.g >= .03 && e.vence >= TESTE && (!teste || e.g > teste.g)) teste = { ...i, g: e.g, sai: e.sai }; }
      return { teste, zona: zona(c, E[k]), nome: c.nome, n: c.n, nivel: c.nivel, arvore: c.arvore, arvores: D.TREES[c.n].map((t) => t.name), bota: c.bota, hoje: c.itens, build, trocas, conta: antes, depois: xp(c, E[k], CEN), real: r ? r.xp * 3600 / u.duracao_s : null, ...g };
    });
    // 4. Destino de cada item que sobra.
    for (const t of tabela) {
      const dono = campeoes.find((c) => c.trocas.some((i) => chave(i) === chave(t)));
      if (dono) t.destino = dono.nome;
      else if (t.melhor >= EMPATE || Object.values(t.por).some((p) => p.motivo && p.motivo.startsWith('nível'))) t.destino = 'Guardar';
      else t.destino = 'Pode vender';
    }
    tabela.sort((a, b) => b.melhor - a.melhor);
    const soma = (f) => campeoes.reduce((s, c) => s + f(c), 0), reais = campeoes.filter((c) => c.real);
    aviso(1);
    return { campeoes, tabela, fora, itens: bolsa.length, time: { ganho: campeoes.length ? soma((c) => c.depois) / soma((c) => c.conta) - 1 : 0, real: reais.length === campeoes.length && reais.length ? soma((c) => c.real) : null, conta: soma((c) => c.conta), ouro: caca && caca.ouro ? caca.ouro * 3600 / caca.duracao_s : null } };
  }

  // Quanto cada item da Mochila rende num espaço certo de um campeão, contra o item que está lá hoje.
  function espaco(dados, quem, atual) {
    const { T, bolsa } = monta(dados), c = T.find((x) => x.nome === quem); if (!c) return {};
    const k = atual ? c.itens.findIndex((i) => i && chave(i) === chave({ refino: 0, ...atual })) : c.itens.indexOf(null); if (k < 0) return {};
    const base = xp(c, c.itens), R = {};
    for (const x of bolsa) { const L = troca(c.itens, k, x); if (unico(L)) R[[x.item, x.letra, x.refino].join('|')] = xp(c, L) / base - 1; }
    return R;
  }

  // Item que ainda não é seu, medido contra a melhor build com o que você já tem.
  function avaliar(dados, r, lista, aviso = () => {}) {
    const { T } = monta(dados);
    return lista.map((x, q) => {
      aviso((q + 1) / lista.length);
      if (!conhece(x) || eBota(x)) return { ...x, por: [], erro: !conhece(x) ? 'item fora da lista' : 'botas ficam fora da conta' };
      const por = T.map((c) => {
        const f = r.campeoes.find((y) => y.nome === c.nome), L = f ? f.build.map((i) => (i ? limpo(i) : null)) : c.itens, e = encaixe(c, L, limpo({ ...x, faixa: 0 }));
        return { nome: c.nome, nivel: c.nivel, g: e ? e.g : null, vence: e ? e.vence : 0, sai: e && e.sai, falta: x.faixa && c.nivel < x.faixa ? x.faixa : 0, time: e ? e.g * f.conta / r.time.conta : 0 };
      }).filter((p) => p.g !== null).sort((a, b) => b.g - a.g);
      return { ...x, por };
    });
  }

  // Veredito de um anúncio. A regra é a mesma que aparece escrita na página.
  function veredito(a, r) {
    const bons = a.por.filter((p) => p.g >= EMPATE && p.vence >= TESTE).sort((x, y) => y.time - x.time);
    const agora = bons.find((p) => !p.falta), depois = bons.find((p) => p.falta), p = agora || depois;
    const horas = a.preco && r.time.ouro ? a.preco / r.time.ouro : null, acima = a.preco && a.normal ? a.preco / a.normal - 1 : null, custo = horas && p ? horas / (100 * p.time) : null;
    const base = { para: p ? p.nome : null, g: p ? p.g : (a.por[0] ? a.por[0].g : null), sai: p ? p.sai : null, horas, acima, custo };
    if (!p) return { ...base, tipo: 'nao', titulo: 'Não compre' };
    if (!agora) return { ...base, tipo: 'espere', titulo: 'Espere o nível ' + depois.falta };
    if (p.vence < FIRME) return { ...base, tipo: 'espere', titulo: 'Incerto' };
    if (acima !== null && acima > .1) return { ...base, tipo: 'espere', titulo: 'Espere baixar' };
    if (custo !== null && custo > 3) return { ...base, tipo: 'espere', titulo: 'Caro' };
    return { ...base, tipo: 'sim', titulo: a.preco ? 'Compre' : 'Vale a pena' };
  }

  G.ANALISE = { resumo, espaco, avaliar: (d, r, l, av) => avaliar(d, r, l, av).map((a) => ({ ...a, v: veredito(a, r) })), campeoes: () => Object.values(D.PT).sort((a, b) => a.localeCompare(b, 'pt')), botas: () => Object.keys(D.IT).filter((k) => D.IT[k].bota).sort((a, b) => a.localeCompare(b, 'pt')), itens: () => Object.keys(D.IT).filter((k) => !D.IT[k].bota).sort((a, b) => a.localeCompare(b, 'pt')) };
  if (typeof importScripts === 'function') G.onmessage = ({ data: { id, fn, a } }) => {
    try { G.postMessage({ id, r: G.ANALISE[fn](...a, (p) => G.postMessage({ id, p })) }); } catch (e) { G.postMessage({ id, erro: String((e && e.message) || e) }); }
  };
})(typeof self !== 'undefined' ? self : globalThis);
