// Linha de nível por campeão, com nome na ponta e leitura ao passar o mouse ou tocar.
const CORES = ['#bd8d1f', '#4f93e6', '#3fae8f', '#e0713c'];
function desenhaGrafico(caixa, niveis) {
  const S = Object.entries(niveis).map(([nome, L]) => ({ nome, L: L.map((x) => ({ t: +new Date(x.t), n: x.nivel })).filter((x) => x.t && x.n).sort((a, b) => a.t - b.t) })).filter((s) => s.L.length)
    .sort((a, b) => b.L[b.L.length - 1].n - a.L[a.L.length - 1].n).slice(0, CORES.length);
  const T = [...new Set(S.flatMap((s) => s.L.map((x) => x.t)))].sort((a, b) => a - b);
  if (T.length < 2 || !S.some((s) => s.L.length > 1)) { caixa.replaceChildren(el('p', { class: 'calmo' }, 'A linha aparece a partir da segunda leitura, quando algum campeão subir de nível.')); return; }
  // A cor segue o campeão, mesmo quando a ordem de nível muda.
  const ordem = S.map((s) => s.nome).sort(); S.forEach((s) => { s.cor = CORES[ordem.indexOf(s.nome)]; });
  const W = Math.max(300, caixa.clientWidth), H = W < 600 ? 230 : 260, dir = 104, esq = 30, alto = 14, baixo = 30, t0 = T[0], t1 = T[T.length - 1];
  const max = Math.max(...S.flatMap((s) => s.L.map((x) => x.n))), passo = [5, 10, 20, 50, 100].find((p) => max / p <= 5) || 100, topo = Math.ceil(max / passo) * passo;
  const x = (t) => esq + (t - t0) / (t1 - t0) * (W - esq - dir), y = (n) => alto + (1 - n / topo) * (H - alto - baixo);
  const s = (tag, a, ...f) => { const e = document.createElementNS('http://www.w3.org/2000/svg', tag); for (const k in a) e.setAttribute(k, a[k]); e.append(...f); return e; };
  const dias = (t1 - t0) / 864e5, rotulo = (t) => { const d = new Date(t); return dias > 1.5 ? d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }) : d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }); };
  const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, height: H, role: 'img', 'aria-label': S.map((q) => `${q.nome}: do nível ${q.L[0].n} ao ${q.L[q.L.length - 1].n}`).join('. ') });
  for (let n = 0; n <= topo; n += passo) svg.append(s('path', { class: 'grade', d: `M${esq} ${y(n)}H${W - dir}` }), s('text', { x: 0, y: y(n) + 4 }, String(n)));
  const q = W < 600 ? 3 : 6; let antes = ''; for (let i = 0; i < q; i++) { const t = t0 + (t1 - t0) * i / (q - 1); if (rotulo(t) === antes) continue; antes = rotulo(t); svg.append(s('text', { x: x(t), y: H - 6, 'text-anchor': i === 0 ? 'start' : i === q - 1 ? 'end' : 'middle' }, rotulo(t))); }
  for (const a of S) { const L = [...a.L]; const f = L[L.length - 1]; if (f.t < t1) L.push({ t: t1, n: f.n }); svg.append(s('path', { d: 'M' + L.map((p) => x(p.t).toFixed(1) + ' ' + y(p.n).toFixed(1)).join('L'), fill: 'none', stroke: a.cor, 'stroke-width': 3, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' })); }
  // Nomes na ponta, afastados quando duas linhas terminam juntas, com um traço ligando.
  const P = S.map((a) => ({ a, y0: y(a.L[a.L.length - 1].n) })).sort((m, n) => m.y0 - n.y0); P.forEach((p, i) => { p.y = i ? Math.max(p.y0, P[i - 1].y + 20) : Math.max(p.y0, alto); });
  const sobra = P[P.length - 1].y - (H - baixo); if (sobra > 0) for (let i = P.length - 1, lim = H - baixo; i >= 0; i--, lim = P[i + 1].y - 20) P[i].y = Math.min(P[i].y, lim);
  for (const p of P) svg.append(s('path', { d: `M${W - dir + 3} ${p.y0}L${W - dir + 13} ${p.y}`, stroke: p.a.cor, 'stroke-width': 2, fill: 'none' }), s('text', { class: 'nome', x: W - dir + 18, y: p.y + 5 }, `${p.a.nome} ${p.a.L[p.a.L.length - 1].n}`));
  const mira = s('path', { class: 'mira', d: '', visibility: 'hidden' }); svg.append(mira);
  const dica = el('div', { class: 'dica', hidden: true }), vale = (a, t) => { const L = a.L.filter((p) => p.t <= t); return L.length ? L[L.length - 1].n : null; };
  const mostra = (ev) => {
    const r = svg.getBoundingClientRect(), px = (ev.clientX - r.left) * W / r.width, t = T.reduce((m, v) => (Math.abs(x(v) - px) < Math.abs(x(m) - px) ? v : m));
    mira.setAttribute('d', `M${x(t)} ${alto}V${H - baixo}`); mira.setAttribute('visibility', 'visible');
    dica.replaceChildren(el('div', null, PLANO.hora(t)), ...S.filter((a) => vale(a, t) !== null).map((a) => { const i = el('i'); i.style.background = a.cor; return el('div', null, i, a.nome, el('strong', null, String(vale(a, t)))); }));
    dica.hidden = false; const l = x(t) * r.width / W; dica.style.left = (l > r.width / 2 ? l - dica.offsetWidth - 10 : l + 10) + 'px';
  };
  const some = () => { dica.hidden = true; mira.setAttribute('visibility', 'hidden'); };
  svg.addEventListener('pointermove', mostra); svg.addEventListener('pointerdown', mostra); svg.addEventListener('pointerleave', some);
  caixa.replaceChildren(svg, dica);
}
