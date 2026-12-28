// Simulador de caçada do Legends Idle. Roda na página, num Web Worker ou no Node.
// Recebe {campeão, nível, caminho, itens} e devolve XP por hora em cada zona.
(function (G) {
const D = G.DADOS, IT = D.IT, L20 = [1, 10, 20, 50, 100, 200, 300, 500];
const RANGED = new Set(D.RANGED), CRIT2 = new Set(['yasuo', 'yone']), CRITF = new Set(['draven', 'ezreal', 'twitch', 'zeri']);
const interp = (T, L) => {
  for (let i = 0; i < T.length - 1; i++) { const [a, x] = T[i], [b, y] = T[i + 1];
    if (a <= L && L <= b) return x > 0 && y > 0 ? Math.exp(Math.log(x) + (Math.log(y) - Math.log(x)) * (L - a) / (b - a)) : x + (y - x) * (L - a) / (b - a); }
  return T[T.length - 1][1];
};
const esc = L => interp(D.SC, L);
const lin = (T, x) => { if (x <= T[0][0]) return T[0][1];
  for (let i = 0; i < T.length - 1; i++) { const [a, p] = T[i], [b, q] = T[i + 1]; if (x <= b) return p + (q - p) * (x - a) / (b - a); }
  return T[T.length - 1][1]; };
const FR = {}; const fr = L => FR[L] || (FR[L] = Object.fromEntries(Object.entries(D.P).map(([r, t]) => [r, lin(t, L)])));
const pick = (v, r) => v[Math.min(r, v.length - 1)];
const rank = (n, a, L) => { const o = D.OPEN[n][a] || (a === 'R' ? 6 : 1); return D.UP[a === 'R' ? 6 : o].filter(x => L >= x).length; };
const caminho = (n, nome) => D.TREES[n].find(p => p.name === nome) || null;
const zonas = L => Object.keys(D.ZD).filter(z => .85 * D.ZD[z].lo <= L && L <= D.ZD[z].hi + 8);
function zona(z, L) {
  const d = D.ZD[z], mL = Math.min(Math.max(L, d.lo), d.hi), f = (mL - d.lo) / (d.hi - d.lo), M = {};
  for (const k in d.M) { const v = d.M[k]; M[k] = [v[0] * (v[1] / v[0]) ** f, v[2], v[3]]; }
  const fica = Math.max(.1, 1 - .02 * Math.max(0, L - d.hi)), [comp, k, walk] = D.CMP[d.k];
  return { M, comp, k, walk, lv: 1.05 ** Math.max(0, mL - L), xp: n => d.X[n][0] * (d.X[n][1] / d.X[n][0]) ** f * fica };
}
// ---------- caminhada: a bota conta em dobro depois de 3 s sem luta. Os tempos de caminhada dos cenários valem
// para Grevas A sem outro item de movimento; 80% deles é andar, o resto é parar, mirar e esperar.
const PASSO = { ezreal: 325, ahri: 330, draven: 330, lulu: 330, lux: 330, twitch: 330, zeri: 330, locke: 330, darius: 340, galio: 340, garen: 340, singed: 345, sion: 345, yasuo: 345, yone: 345 };
function andar(n, bota, mov, apos3, apos5) {
  const b = PASSO[n] || 335, v1 = (b + bota) * (1 + mov), v2 = (b + 2 * bota + apos3) * (1 + mov), v3 = v2 + apos5 * (1 + mov);
  return (t) => { const w = t * .8, d = w <= 3 ? w * 380 : 1140 + (w - 3) * 425; let x; if (d <= 3 * v1) x = d / v1; else if (d <= 3 * v1 + 2 * v2) x = 3 + (d - 3 * v1) / v2; else x = 5 + (d - 3 * v1 - 2 * v2) / v3; return t * .2 + x; };
}
const fimDaFaixa = f => f < 20 ? 20 : f < 50 ? 50 : (Math.floor(f / 50) + 1) * 50;
// ---------- atributos: base + itens + talentos
function build(n, itens, path, L, o) {
  const e = esc(L), B = D.BASE[n], b = k => B[k] && B[k].length ? interp(B[k], L) : 0;
  const S = { e, L, adB: b('ad'), hpB: b('hp'), arB: b('ar'), mrB: b('mr'), asB: b('as'), manaB: b('mana') };
  const t = { ad: 0, ap: 0, hp: 0, ar: 0, mr: 0, as_: 0, cr: 0, ah: 0, mana: 0, le: 0, pmf: 0 }; let keep = 1, keepm = 1, cdx = 0, mov = 0, bota = 0, apos3 = 0, apos5 = 0;
  const H = {};
  for (const x in itens) { const I = IT[x]; if (!I) continue; const [lt, enc] = String(itens[x]).split('#'), q = D.LET[lt] || .82, qp = D.LET[lt.split('+')[0]] || .82, r = Math.sqrt(q);
    H[x] = x === 'Gume do Infinito' ? q : 1; if (I.mv) mov += I.mv * r; if (I.bmv) { bota = I.bmv * r; if (x === 'Botas da Mobilidade') apos5 = 60; } if (x === 'Lâmina Fantasma de Youmuu') apos3 = RANGED.has(n) ? 10 : 20;
    // Encaixes: letalidade, velocidade de ataque e dano crítico que vieram no item.
    let fx = 1; // passado o fim da faixa, dano, poder e vida do item perdem força: 1 / (1 + 12% a cada 50 níveis)
    if (enc) for (const p of enc.split(';')) { const [k, v] = p.split(':'); if (k === 'fx') fx = 1 / (1 + .12 * Math.max(0, L - fimDaFaixa(Number(v))) / 50); else if (k === 'cd') cdx += Number(v) / 100; else if (k in t) t[k] += Number(v); }
    // o refino soma em tudo, menos na penetração em %
    for (const k of ['ad', 'ap', 'hp', 'ar', 'mr', 'ah', 'mana', 'le', 'pmf']) t[k] += (I[k] || 0) * q * (k === 'ad' || k === 'ap' || k === 'hp' ? fx : 1);
    t.as_ += (I.as_ || 0) * r; t.cr += (I.cr || 0) * r;
    keep *= 1 - (I.pa || 0) * qp / 100; keepm *= 1 - (I.pm || 0) * qp / 100; }
  if (H['Fome Eterna']) t.ah += 5;
  const af = Object.keys(H).reduce((s, x) => s + (IT[x].af || 0) * (D.LET[String(itens[x]).split('#')[0]] || .82), 0); if (af) { if (t.ap > t.ad) t.ap += af; else t.ad += .6 * af; } // força adaptativa
  const rab = H['Capuz da Morte de Rabadon'] ? 1.3 : 1;
  if (H['Armadura de Warmog']) t.hp *= 1.12;
  if (H['Espírito do Golem Ancião']) t.hp *= 1.25;
  let adb = t.ad * e, ap = t.ap * e, hpb = t.hp * e, ar = S.arB + t.ar, mr = S.mrB + t.mr, as_ = t.as_; const mana = S.manaB + t.mana;
  if (H["Jak'Sho, o Inconstante"]) { ar += .3 * t.ar; mr += .3 * t.mr; }
  const sk = { Q: 1, W: 1, E: 1, R: 1, AA: 1, it: 1, dot: 1 }, cdr = { Q: 1, W: 1, E: 1, R: 1 }, add = { mu: 0, shred: 0, asx: 0 };
  const P = { hpP: 0, adP: 0, apP: 0, arP: 0, mrP: 0, asP: 0 }, cl = [], conv = [];
  if (path) { const F = fr(L);
    for (let r = 1; r < 10; r++) { const f = F[r]; if (!(f > 0)) continue; let N = path.nodes.filter(x => x.r === r);
      if (r === 5 || r === 9) { const q = o['r' + r]; N = q ? N.filter(x => x.n === q) : N.slice(0, 1); }
      for (const x of N) {
        for (const [k, v] of x.A) {
          if (k in P) P[k] += v * f; else if (k in add) add[k] += v * f;
          else if (k === 'cr') t.cr += v * f; else if (k === 'ah') t.ah += v * f;
          else if (k === 'ahR') cdr.R /= 1 + v / 100 * f; else if (k === 'cdA') for (const a in cdr) cdr[a] *= 1 - v / 100 * f;
          else if (k === 'keep') keep *= 1 - v / 100 * f; else if (k === 'keepm') keepm *= 1 - v / 100 * f;
          else if (k === 'it' || k === 'dot') sk[k] *= 1 + v / 100 * f;
          else if (k === 'dH') for (const a of 'QWER') sk[a] *= 1 + v / 100 * f;
          else if (k[0] === 'd') sk[k.slice(1)] *= 1 + v / 100 * f; else if (k[0] === 'c') cdr[k[2]] *= 1 - v / 100 * f; }
        for (const [k, v, s, u] of x.V) conv.push([k, v * f * (u ? e : 1), s]);
        for (const z of x.Z) cl.push([z, f]); } } }
  ar *= 1 + P.arP / 100; mr *= 1 + P.mrP / 100;
  hpb += o.hpx || 0; hpb += (S.hpB + hpb) * P.hpP / 100;
  if (H['Criafendas']) { ap += .02 * hpb; add.mu += 4.5; }
  if (H['Armadura Sangrenta do Suserano']) adb += .025 * hpb;
  if (H['Sinal de Sterak']) adb += .5 * S.adB;
  if (H['Empalador de Atma']) adb += .015 * (S.hpB + hpb);
  if (H['Húbris']) adb += (RANGED.has(n) ? 9.8 + 2 * 28 : 15.2 + 3 * 28) * .35 * e; // bônus dura 90 s depois de um elite ou chefe: 5% das famílias trazem elite, então fica ligado uns 35% do tempo; marcas: média de 28 das 40
  if (H['Rancor de Serylda']) add.mu += 5;
  if (H['Hexótica C44']) sk.AA *= RANGED.has(n) ? 1.09 : 1.02;
  if (H['Fome Eterna']) adb += (RANGED.has(n) ? .1 : .13) * adb;
  if (H['Muramana']) adb += .02 * mana * e;
  if (H['Abraço de Seraph']) ap += .02 * (mana - S.manaB) * e;
  if (H['Fimbulwinter']) hpb += .15 * (mana - S.manaB) * e;
  const src = { hpb, ap, adb, ar, mr, mana };
  for (const [k, v, s] of conv) if (k === 'AD') adb += src[s] * v; else ap += src[s] * v;
  adb += (S.adB + adb) * P.adP / 100; ap *= (1 + P.apP / 100) * rab;
  let cr = t.cr;
  if (H['Acerto de Contas de Atma']) cr += Math.min(30, hpb / e / 100);
  if (H['Flechatroz de Yun Tal']) cr += 25;
  if (CRIT2.has(n)) cr *= 2; else if (!CRITF.has(n)) cr *= .25;
  if (CRIT2.has(n) && cr > 100) adb += (cr - 100) * .5 * e;
  if (H['Lâmina da Fúria de Guinsoo']) as_ += 32;
  if (H['Perdição de Lich']) as_ += 15;
  if (H['Colheita do Ceifador']) as_ = as_ * 1.1 + 10;
  if (H['Faca da Fúria']) as_ += 12;
  as_ += P.asP + add.asx;
  Object.assign(S, { H, ad: S.adB + adb, adb, ap, hpb, hp: S.hpB + hpb, ar, mr, mrb: mr - S.mrB, arb: ar - S.arB, asb: as_, cr: Math.min(100, cr) / 100, crt: cr,
    ah: t.ah, anda: andar(n, bota, mov / 100, apos3, apos5), mana, keep, keepm, le: t.le, pmf: t.pmf, sk, cdr, cl, add, cm: (CRIT2.has(n) ? 1.9 : 2) + cdx + (H['Gume do Infinito'] ? .3 * H['Gume do Infinito'] + (CRIT2.has(n) ? 0 : 2) * Math.max(0, cr - 100) / 100 : 0) + (H['Espada do Divino'] ? .25 * Math.max(0, cr) / 100 : 0) });
  return S;
}
const DOTI = ['Tormento de Liandry', 'Tocha de Chamas Negras', 'Égide de Fogo Solar', 'Resplendor Vazio', 'Desespero Eterno', 'Manopla do Buraco Negro'];
const ENERGIA = ['Cicloespada Voltaica', 'Chuva de Canivete', 'Canhão Fumegante', 'Criarrunas', 'Faca de Statikk'];
const CURA = ['Sedenta por Sangue', 'Hidra Raivosa', 'Espada do Rei Destruído', 'Hemodrenário', 'Dança da Morte', 'Elmo do Hemomante', 'Caminho Imortal', 'Grevas Vorazes'];
const GRANDE = /elite|gigante|Dragão|Barão|Arauto|Aronguejo|Vastilarva/; // só elite e chefe; o monstro grande da família é líder e não conta
const CORTE = [['Hidra Raivosa', 10], ['Hidra Profana', 10], ['Quebrapassos', 15], ['Tiamat', 10]];
class Sim {
  constructor(n, itens, L, path, o, zn) {
    this.n = n; this.L = L; this.o = o; const S = this.S = build(n, itens, path, L, o), H = this.H = S.H; this.adj = [...D.AJ[n].slice(0, 3), lin(D.AJN[n], L)]; this.by = {}; this.cl = [];
    for (const [z, f] of S.cl) { const c = { z, f, ct: 0, rdy: 0, seg: z.seg.map(g => { const [k, v] = g[2], N = o.n;
        const sc = k === 'all' ? N : k === 'near' ? Math.min(N, v) : k === 'more' ? -Math.min(N - 1, v) : k === 'line' ? Math.max(1, Math.min(N, Math.round(N * .6))) : 1;
        return [g[0], g[1] === 'a' ? (S.adb > S.ap ? 'p' : 'm') : g[1], sc, g[3], g[4], g[5]]; }) };
      this.cl.push(c); (this.by[z.t] = this.by[z.t] || []).push(c); }
    this.Z = zona(zn, L); this.krug = zn.includes('krugs'); this.rota = zn.includes('rota');
    this.mu = (1 + S.add.mu / 100) / this.Z.lv; this.shred = Math.min(.6, S.add.shred / 100);
    this.t = 0; this.cdr = S.cdr; this.melee = !RANGED.has(n); this.h = 1 + S.ah / 100; this.cut = H['Cutelo Negro'] ? 1 : 0;
    if (H['Terminus']) { S.keep *= .8; S.keepm *= .8; }
    this.mrs = H['Maldição Sanguessuga'] ? .22 : H['Doença'] ? .12 : 0;
    if (H['Chama Sombria']) this.mu *= 1.06;
    if (H['Serrespada Quimiopunk']) this.mu *= 1.04;
    if (H['Dardos de Caça-Demônios']) this.cdr.R *= this.h / (this.h + .3);
    if (H['Foco do Horizonte']) this.mu *= 1.05;
    if (H['Lança de Shojin']) { for (const k of 'QWER') S.sk[k] *= 1.12; for (const k of 'QWE') this.cdr[k] = (this.cdr[k] ?? 1) * this.h / (this.h + .25); }
    this.dotf = this.cl.some(z => z.seg.some(g => g[5] < 1));
    this.rk = {}; for (const a of 'QWER') this.rk[a] = rank(n, a, L);
    this.occ = 0; this.fam = []; this.al = []; this.dirty = 1; this.dc = {}; this.it = {}; this.sheen = 0; this.cura = CURA.some(x => H[x]); this.energia = ENERGIA.some(x => H[x]);
    this.tim = { Q: 0, W: 0, E: 0, R: 0, AA: 0 }; if (n === 'zeri') delete this.tim.Q;
    this.v = { rr: 0, rb: 0, eb: 0, ws: 0, q3: 0, air: 0, qu: 0, st: 0, ch: 50, crc: 0, dcu: 0, dcn: 0 };
  }
  cd(a) { const n = this.n, c = pick(D.CDS[n][a] || [1], this.rk[a]), as = 1 + this.S.asb / 100;
    if ((n === 'yasuo' || n === 'yone') && a === 'Q') return Math.max(1.33, c / as);
    if (n === 'yone' && a === 'W') return Math.max(6, c / as);
    if (n === 'yasuo' && a === 'E') return .9;
    return c * this.cdr[a] / this.h; }
  aps() { const S = this.S, n = this.n, k = this.rk; let b = S.asb;
    if (n === 'ezreal') b += 45; else if (n === 'irelia') b += 80 * (this.L >= 18 ? 1 : .5); else if (n === 'draven') b += [20, 25, 30, 35, 40][k.W] * .8;
    else if (n === 'twitch') b += [40, 45, 50, 55, 60][k.Q] * .4; else if (n === 'locke') b += 24.5; else if (n === 'lulu') b += [20, 22.5, 25, 27.5, 30][k.W] * .25;
    let v = S.asB * (1 + b / 100);
    if (this.H['Lâmina Sanguinária'] && this.alive().length <= 1) v += S.asB * (20 + 60 * Math.min(1, this.L / 300)) / 100;
    if (this.t < this.v.dcu && this.v.dcn > 0) v += S.asB * .5;
    if (n === 'zeri') return Math.min(1.5, v);
    return v <= 2 ? v : 2 + (v - 2) / 2; }
  // ---------- dano
  red(m, ty) { const S = this.S; if (ty === 't') return 1;
    const cc = 3 * (m.ce || 0), r = ty === 'p' ? Math.max(0, m.ar - cc) * (1 - this.shred) * (1 - .05 * Math.min(5, m.hit) * this.cut) * S.keep - S.le - (this.t < (this.it.vl || 0) ? (this.melee ? 15 : 12) : 0) : Math.max(m.mr < 0 ? m.mr : 0, m.mr - cc) * (1 - this.shred) * (1 - this.mrs) * S.keepm - S.pmf;
    return 100 / (100 + Math.max(0, r)) * (1 + Math.max(0, -r) * .0015); }
  hit(m, d, ty, cls) { if (m.hp <= 0) return; const a = this.adj, H = this.H;
    // Elites e chefes: Dominik em tudo, Draktharr só nas habilidades, com o máximo a 70% de vida perdida.
    if (m.gr) { if (H['Lembranças do Lorde Dominik']) d *= 1.15; if (H['Crepúsculo de Draktharr'] && cls === 's') d *= 1 + (this.melee ? .225 : .125) * Math.min(1, (1 - m.hp / m.mx) / .7); }
    const c = cls === 's' ? a[0] : cls === 'a' ? a[1] : cls === 'i' ? a[2] * this.S.sk.it : this.o.tc ? a[0] : 1;
    d *= c * a[3] * this.mu * this.red(m, ty); if (ty === 'p') m.hit++;
    m.hp -= d; this.dmg += d; if (m.hp <= 0) { this.die(m); return; }
    if (cls !== 'a' && cls !== 's') return;
    if (H['A Coletora'] && !m.gr && m.hp < .05 * m.mx) { this.dmg += m.hp; m.hp = 0; this.die(m); return; }
    if (H['Eclipse']) { if (this.t - (m.et ?? -9) <= 2 && this.t >= (this.it.ec || 0)) { this.it.ec = this.t + 6; m.et = -9; this.hit(m, Math.min(200 * this.S.e, (this.melee ? .12 : .075) * m.mx), 'p', 'i'); if (m.hp <= 0) return; } else m.et = this.t; }
    if (H['Comecarne'] && this.t >= (m.co || 0)) { m.co = this.t + 1; m.ce = Math.min(10, (m.ce || 0) + 1); }
    if (H['Jitte Kinkou']) { if (m.jk === undefined) m.jk = this.t + 4; else if (this.t >= m.jk) { const S = this.S, e = S.e; m.jk = this.t + 4; this.hit(m, Math.min(248 * e, (.03 + (.03 * S.adb + .02 * S.ap) / (99.2 * e)) * m.mx), 't', 'i'); } } }
  die(m) { const T = this.tim, n = this.n, t = this.t, S = this.S; this.dirty = 1;
    for (const a of m.sp) this.fam.push({ hp: a.hp, mx: a.mx, ar: a.ar, mr: a.mr, hit: 0, sp: [] });
    this.kq++;
    if (n === 'katarina') for (const a of 'QWER') T[a] -= 1.5;
    if (n === 'irelia') T.Q = Math.min(T.Q, t + .5);
    if (n === 'darius' && t > this.v.rr) { T.R = Math.min(T.R, t + 1); this.v.rr = t + 10; }
    if (n === 'locke' && t > this.v.rr) { T.E = Math.min(T.E, t + .5); this.v.rr = t + 10; }
    if (n === 'darius') T.W = Math.min(T.W, t + 2.5 / this.h);
    if (this.H['Resplendor Vazio']) for (const x of this.alive().slice(0, this.o.n)) this.hit(x, 30 * S.e + .02 * S.hpb, 'm', 'i'); }
  alive() { if (this.dirty) { this.al = this.fam.filter(m => m.hp > 0); this.dirty = 0; } return this.al; }
  tg(n, first) { const A = this.alive(); if (!A.length) return [];
    if (n < 2 && !first) { let b = A[0]; for (const m of A) if (m.hp > b.hp) b = m; return [b]; }
    if (A.length === 1) return [A[0]];
    const R = A.slice().sort((a, b) => b.hp - a.hp);
    if (first) { const i = R.indexOf(first); if (i >= 0) { R.splice(i, 1); R.unshift(first); } }
    return R.slice(0, Math.max(1, Math.floor(n))); }
  outros(m, k) { const R = []; for (const y of this.alive()) { if (y !== m) { if (R.length >= k) break; R.push(y); } } return R; }
  // Corte em volta do alvo. Vale também no golpe que abate, e na flecha extra do Runaan (patch de 28/12). A onda sai só no golpe principal.
  corte(m, mult, onda) { const S = this.S, H = this.H, I = this.it, N = this.o.n, c = this.melee ? .4 : .2, titanica = H['Hidra Titânica'] && !H['Quebrapassos'] && !H['Hidra Raivosa'];
    for (const [it, w] of CORTE) if (H[it]) {
      if (!titanica) for (const x of this.outros(m, N - 1)) this.hit(x, c * S.ad * mult, 'p', 'i');
      if (onda && this.t >= (I[it] || 0)) { I[it] = this.t + w; for (const x of this.tg(N)) this.hit(x, .8 * S.ad, 'p', 'i'); }
      break; } }
  // ---------- efeitos ao acertar
  onhit(m, mult = 1) { const S = this.S, H = this.H, e = S.e, R = !this.melee, I = this.it, N = this.o.n, rep = H['Lâmina da Fúria de Guinsoo'] ? 1.3 : 1;
    const h = (d, ty) => this.hit(m, d * mult, ty, 'i');
    if (H['Espada do Rei Destruído']) h(Math.min(100 * e, (R ? .06 : .09) * Math.max(0, m.hp)) * rep, 'p');
    if (H["Dente de Na'Shor"]) h((15 * e + .15 * S.ap) * rep, 'm');
    if (H['Lâmina da Fúria de Guinsoo']) h(30 * e * rep, 'm');
    if (H['Terminus'] && !this.flex) h((30 * e + .1 * S.adb + .1 * S.ap) * rep, 'm');
    if (H['Limite da Razão']) h(60 * e * rep, 'm');
    if (H['Mata-Cráquens'] && !this.flex) h(200 * e * (R ? .8 : 1) * 1.25 / 3 * rep, 'p');
    if (H['Colheita do Ceifador']) h((R ? .0035 : .005) * m.mx * rep, 't');
    if (H['Navalha Sangrenta de Madred']) h(Math.min(120 * e, .04 * m.mx) * rep, 'm');
    if (H['Doença']) h((10 * e + .1 * S.ap) * rep, 'm');
    if (H['Garras de Aço Sombrio']) h((R ? 20 : 40) * e + (R ? .2 : .25) * S.arb * e, 't');
    // Corte: vale um só. Raivosa vence Quebrapassos, que vence Titânica, que vence Profana e Tiamat.
    const titanica = H['Hidra Titânica'] && !H['Quebrapassos'] && !H['Hidra Raivosa'];
    if (titanica) { const forte = this.t >= (I.ti || 0); if (forte) I.ti = this.t + 10; const k = S.hp * (R ? .5 : 1); h((forte ? .04 : .01) * k, 'p'); for (const x of this.outros(m, Math.min(3, N - 1))) this.hit(x, (forte ? .09 : .03) * k * mult, 'p', 'i'); }
    this.corte(m, mult, !this.flex);
    if (this.energia && !this.flex && (I.en ?? 100) >= 100) { I.en = 0;
      if (H['Cicloespada Voltaica']) { I.vl = this.t + 4; this.hit(m, Math.min(200 * e, (R ? .06 : .08) * Math.max(0, m.hp)), 'p', 'i'); }
      if (H['Chuva de Canivete']) this.hit(m, 100 * e, 'm', 'i');
      if (H['Canhão Fumegante']) this.hit(m, 40 * e, 'm', 'i');
      if (H['Criarrunas']) this.hit(m, 3 * (45 * e + .11 * S.adb + .08 * S.ap + .003 * S.hpb), 'm', 'i');
      if (H['Faca de Statikk']) { this.flex = 1; for (const x of this.tg(Math.min(N, 6), m)) { this.hit(x, 90 * e, 'm', 'i'); if (x !== m && x.hp > 0) this.onhit(x, 1); } this.flex = 0; } }
    if (this.sheen && this.t >= (I.sh || 0)) { this.sheen = 0; I.sh = this.t + 1.5; const b = S.adB; let d = 0, ty = 'p';
      if (H['Força da Trindade']) d = 2 * b; else if (H['Ruptor Divino']) d = 1.8 * b + Math.min(200 * e, .06 * m.mx);
      else if (H['Perdição de Lich']) { d = .75 * b + .45 * S.ap; ty = 'm'; } else if (H['Manopla dos Glacinatas']) d = 1.5 * b;
      else if (H['Colhedor de Essência']) d = .9 * b + 40 * e * S.cr; else if (H['Fulgor'] || H['Canção de Sangue']) d = b;
      if (d) this.hit(m, d, ty, 'i'); }
    this.ev('item', [m]); }
  skillhit(m, ataque) { const H = this.H, S = this.S, e = S.e, I = this.it;
    if (H['Tormento de Liandry']) m.li = this.t + 3;
    if (H['Tocha de Chamas Negras']) m.to = this.t + 3;
    if (H['Colhedor Noturno'] && !m.cn) { m.cn = 1; this.hit(m, 160 * e + .4 * S.ap, 'm', 'i'); }
    if (H['Machadinha Infernal'] && !m.mi) { m.mi = 1; this.hit(m, .15 * Math.max(0, m.hp), 'p', 'i'); }
    if (H['Eco de Luden'] && !ataque && this.t >= (I.lu || 0)) { I.lu = this.t + 12 / this.h; for (const x of this.tg(this.o.n, m)) this.hit(x, (75 * e + .05 * S.ap) * 1.3, 'm', 'i'); } }
  // ---------- gatilhos dos talentos
  ev(t, T) { const B = this.by[t]; if (!B || this.depth > 2) return; this.depth++;
    for (const c of B) { const z = c.z; c.ct += t[t.length - 1] === 'h' || t === 'any' ? T.length : 1;
      while (c.ct >= z.n) { c.ct -= z.n;
        if ((z.cd || z.same) && this.t < c.rdy) { if (z.cd) { c.ct = 0; break; } continue; }
        if (z.cd) c.rdy = this.t + z.cd; else if (z.same) c.rdy = this.t + z.same / Math.max(1, Math.min(this.o.n, this.alive().length));
        this.fire(c, T[0]); } }
    this.depth--; }
  termo(p, tm) { const S = this.S; let v = 0;
    for (const [k, c] of p) v += c * (k === 'tm' ? tm : k === 'are' ? S.ar * S.e : k === 'mre' ? S.mr * S.e : k === 'mane' ? S.mana * S.e : k === 'esc' ? .08 * S.hp : k === 'vpa' ? .4 * tm : k === 'vp' ? .25 * S.hp : S[k]);
    return v; }
  fire(c, m) { const z = c.z, f = c.f, T = this.tim, t = this.t;
    for (const [a, x] of z.cdrs) T[a] = (T[a] || 0) - x * f;
    for (const [a, x] of z.cdrp) T[a] = t + Math.max(0, (T[a] || 0) - t) * (1 - x * f / 100);
    if (z.sh) this.shq = 1; if (z.he) this.heq = 1;
    for (const [x, ty, sc, rep, oh, du] of c.seg) { const A = this.alive(); if (!A.length) return;
      const g = m && A.includes(m) ? m : A[0], Q = sc < 0 ? this.outros(g, -sc) : this.tg(sc, g), cov = Q.length > 1 ? .85 : 1;
      for (const y of Q) { if (x) this.hit(y, this.termo(x, y.mx) * rep * f * du * cov * (du < 1 ? this.S.sk.dot : 1), ty, 'T'); if (oh && y.hp > 0) this.onhit(y, oh * f * Math.min(rep, 4) * cov); } }
    if (z.exe && m && m.hp > 0 && m.hp < z.exe * m.mx * f) { this.dmg += m.hp; m.hp = 0; this.die(m); } }
  cast(a, T, d, ty, times = 1, oh = 0, ataque = 0) { T = T.filter(m => m.hp > 0);
    for (const m of T) { for (let i = 0; i < times; i++) if (m.hp > 0) this.hit(m, typeof d === 'function' ? d(m) : d, ty, 's'); this.skillhit(m, ataque); if (oh) { if (m.hp > 0) this.onhit(m, oh); else this.corte(m, oh, true); } }
    if (T.length) { this.ev(a + 'h', T); this.ev('sh', T); this.ev('any', T); } }
  use(a) { this.sheen = 1; const T = this.alive().slice(0, 1); this.ev(a + 'u', T); this.ev('cast', this.alive().slice(0, 1)); }
  Dd(a, i) { const q = a + i; if (this.dc[q] !== undefined) return this.dc[q]; const S = this.S, r = this.rk[a]; let v = 0;
    for (const [k, vs] of D.KT[this.n][a][i]) { const x = pick(vs, r); v += x * (k === 'e' ? S.e : k === 'tm' ? 0 : k === 'mrbe' ? S.mrb * S.e : S[k]); }
    if (this.n !== 'singed') this.dc[q] = v; return v; }
  // ---------- habilidades de cada campeão
  usar(a) { const S = this.S, n = this.n, N = this.o.n, e = S.e, L = this.L, r = this.rk[a], T = this.tg(N), g = T.slice(0, 1), tim = this.tim, t = this.t, V = this.v, ps = x => x * e / 1.0957; let occ = 0;
    const u = () => this.use(a), C = (Q, d, ty, k, oh, at) => this.cast(a, Q, d, ty, k, oh, at), d = i => this.Dd(a, i), tg = k => this.tg(k);
    switch (n) {
      case 'ahri': u();
        if (a === 'Q') { C(T, d(0), 'm'); C(T, d(1), 't'); } if (a === 'W') for (let i = 0; i < 3; i++) { const A = tg(3); if (A.length) C([A[i % A.length]], d(0), 'm'); }
        if (a === 'E') C(g, d(0), 'm'); if (a === 'R') for (let i = 0; i < 3; i++) C(tg(Math.min(3, N)), d(0), 'm'); break;
      case 'aurelion-sol': if (a === 'E') return; u();
        if (a === 'W') { V.ws = t + 3; tim.W = t + 3 + this.cd('W'); return; } C(T, d(0), 'm'); break;
      case 'braum': u(); if (a === 'Q') { C(g, d(0), 'm'); this.bp(g); } if (a === 'W' || a === 'E') this.ev(a + 'h', []); if (a === 'R') C(tg(Math.max(1, N * .7)), d(0), 'm'); break;
      case 'darius':
        if (a === 'Q') { u(); C(T, d(0) * .85, 'p'); for (const m of T) m.bl = Math.min(5, (m.bl || 0) + 1); occ = .4; }
        if (a === 'W') { u(); C(g, S.ad * [.4, .45, .5, .55, .6][r] + S.ad * .19, 'p'); tim.AA = Math.min(tim.AA, t); }
        if (a === 'E') { u(); this.ev('Eh', T); }
        if (a === 'R') { const A = this.alive().filter(m => m.hp < d(0) * 2 * 2.6 * .9); if (!A.length) { tim.R = t + .5; return; } const m = A.reduce((x, y) => y.hp > x.hp ? y : x); u(); C([m], d(0) * (1 + .2 * (m.bl || 0)), 't'); } break;
      case 'draven': u(); if (a === 'E') C(tg(Math.max(1, N * .6)), d(0), 'p'); if (a === 'R') C(T, d(0) * .9, 'p', 2); break;
      case 'ezreal': u();
        if (a === 'Q') { if (g[0]) this.passiva(g[0], S.ad); C(g, d(0), 'p', 1, 1); for (const x of 'WER') tim[x] -= 1.5; tim.Q = t + Math.max(.9, this.cd('Q') - 1.5); return; }
        if (a === 'W' || a === 'E') C(g, d(0), 'm'); if (a === 'R') C(T, d(1), 'm'); break;
      case 'galio': u(); if (a === 'Q') C(T, m => d(0) + .08 * m.mx, 'm'); if (a === 'W') { C(T, d(0), 'm'); occ = 1; this.shq = 1; } if (a === 'E') C(tg(Math.max(1, N * .6)), d(0) * .8, 'm'); if (a === 'R') { C(T, d(0), 'm'); occ = 2.75; } this.pas -= 3; break;
      case 'garen':
        if (a === 'Q') { u(); C(g, d(0), 'p'); tim.AA = Math.min(tim.AA, t); } if (a === 'W') { u(); this.shq = 1; }
        if (a === 'E') { u(); const k = 7 + Math.floor(S.asb / 25), q = d(0) * (1 + S.cr * .3); for (let i = 0; i < k; i++) { const A = tg(N); if (A.length) C(A, q * 1.05, 'p'); } occ = 3; }
        if (a === 'R') { const A = this.alive().filter(m => m.hp < d(0) * 2.6 * .59 * .9 + .175 * m.mx); if (!A.length) { tim.R = t + .5; return; } const m = A.reduce((x, y) => y.hp > x.hp ? y : x); u(); C([m], d(0) + .25 * (m.mx - m.hp), 't'); } break;
      case 'irelia':
        if (a === 'Q') { const q = d(0), est = q * 2.6 * this.adj[3] * this.mu * .75 * S.sk.Q, A = this.alive(), K = A.filter(m => m.hp < est), MK = A.filter(m => m.mk);
          const m = K.length ? K.reduce((x, y) => y.hp > x.hp ? y : x) : MK.length ? MK[0] : tg(1)[0], mk = m.mk; u(); m.mk = 0; C([m], q, 'p', 1, 1); tim.Q = m.hp <= 0 || mk ? t + .5 : t + this.cd('Q'); return; }
        u(); if (a === 'W') { C(tg(Math.max(1, N * .8)), d(0), 'p'); occ = .8; }
        if (a === 'E') { C(tg(Math.max(1, N * .8)), d(0), 'm'); for (const m of tg(Math.max(1, N * .8))) m.mk = 1; tim.Q = Math.min(tim.Q, t + .3); }
        if (a === 'R') { C(T, d(0), 'm'); for (const m of this.alive()) m.mk = 1; tim.Q = Math.min(tim.Q, t + .3); } break;
      case 'katarina': u(); if (a === 'Q') { C(tg(Math.min(3, N)), d(0), 'm'); this.dag++; } if (a === 'W') this.dag++;
        if (a === 'E') { C(g, d(0), 'm', 1, 1); if (this.dag > 0) { this.dag--; this.cast('P', tg(N), interp([[20, 305], [50, 814], [100, 1524], [200, 3572], [300, 7741], [500, 35800]], Math.max(20, L)) + .6 * S.adb + S.ap, 'm'); tim.E = t + Math.max(.6, this.cd('E') * .04); return; } }
        if (a === 'R') { for (let i = 0; i < 15; i++) { const A = tg(3); if (!A.length) break; C(A, .19 * S.ap + [25, 38, 50][r] * e, 'm'); for (const m of A) if (m.hp > 0) { this.hit(m, .16 * S.adb, 'p', 's'); this.passiva(m, S.ad); this.onhit(m, .3); } } occ = 2.5; } break;
      case 'locke': u(); if (a === 'Q') { for (let i = 0; i < 3; i++) C(tg(Math.max(1, Math.min(2, N))), d(0), 'm'); C(tg(1), d(3), 'm'); if (N > 1 && this.alive().length > 1) { const A = tg(2); this.hit(A[A.length - 1], d(1) * 1.4, 'm', 's'); } }
        if (a === 'W') this.heq = 1; if (a === 'E') { C(T, d(0), 'm'); C(tg(N), d(1), 'm'); } if (a === 'R') C(T, d(0), 'm'); break;
      case 'lulu': u(); if (a === 'Q') C(tg(Math.max(1, N * .7)), d(0) + d(1) * .8, 'm'); if (a === 'E') C(g, d(0), 'm'); break;
      case 'lux': u(); if (a === 'Q') C(tg(Math.min(2, N)), d(0), 'm'); if (a === 'W') this.shq = 2; if (a === 'E') C(T, d(0), 'm');
        if (a === 'R') { for (const m of T) if (m.il) { m.il = 0; this.hit(m, ps(219) + .35 * S.ap, 'm', 's'); } C(tg(N), d(0), 'm'); } if (a !== 'W') for (const m of T) m.il = 1; break;
      case 'singed': if (a === 'Q') { C(T, d(0) * .5, 'm'); if (t >= V.qu) this.ev('Qu', T.slice(0, 1)); V.qu = t + 3; tim.Q = t + .5; return; }
        u(); if (a === 'E') C(g, m => (50 + 10 * r) * e + .55 * S.ap + Math.min(300 * e, (.06 + .005 * r) * m.mx), 'm'); if (a === 'R') V.rb = t + 25; break;
      case 'sion': u(); if (a === 'Q') { C(T, d(0) * 1.15, 'p'); occ = 1.6; } if (a === 'W') { this.shq = 1; C(T, m => Math.min((40 + 25 * r) * e + .4 * S.ap + .14 * m.mx, 400 * e), 'm'); } if (a === 'E') C(tg(Math.max(1, N * .5)), d(0), 'm'); if (a === 'R') C(T, d(0), 'p'); break;
      case 'twitch':
        if (a === 'E') { const A = this.alive().filter(m => (m.ve || 0) >= 3); if (!A.length) { tim.E = t + .5; return; } u(); const B = A.slice(0, N); C(B, m => (20 + 10 * r) * e + (m.ve || 0) * ((15 + 5 * r) * e + .35 * S.adb), 'p'); if (S.ap > 0) for (const m of B) if (m.hp > 0) this.hit(m, m.ve * .35 * S.ap, 'm', 's'); break; }
        u(); if (a === 'W') { for (const m of T) { m.ve = Math.min(6, (m.ve || 0) + 4); m.vt = t + 6; } this.ev('Wh', T); } if (a === 'R') V.rb = t + 6; break;
      case 'yasuo': case 'yone': { const y = n === 'yone', cm = 1 + S.cr * (S.cm - 1);
        if (a === 'Q') { const b = [20, 45, 70, 95, 120][r] * e + (y ? 1.05 : 1) * S.ad * cm + (y ? 5 * e : 0); V.q3++; const A = tg(Math.max(1, Math.min(N, V.q3 % 3 ? 2 : N))); u(); if (A.length) this.passiva(A[0], S.ad); C(A.slice(0, 1), b, 'p', 1, 1, 1); if (A.length > 1) C(A.slice(1), b, 'p'); if (V.q3 % 3 === 0) V.air = t + 1; }
        if (a === 'W') { u(); this.shq = 1; if (y) { const p = [.04, .045, .05, .055, .06][r], cap = 177 * e / 1.1078 * .5; for (const ty of ['p', 'm']) C(tg(N), m => Math.min(cap, (5 + 5 * r) * e + p * m.mx), ty); } }
        if (a === 'E') { u(); if (!y) { C(tg(2).slice(-1), d(0) * 1.35, 'm'); tim.E = t + .9; return; } V.eb = t + 5; this.ep = [.25, .275, .3, .325, .35][r]; this.e0 = this.dmg; tim.E = t + this.cd('E'); return; }
        if (a === 'R') { if (!y && t > V.air) { tim.R = t + .3; return; } u(); if (!y) C(T, d(0), 'p'); else for (const ty of ['p', 'm']) C(tg(N), d(0), ty); } break; }
      case 'zeri': u(); if (a === 'W') C(g, d(0), 'p'); if (a === 'R') C(T, d(0), 'm'); break;
    }
    if (a === 'R' && this.H['Dardos de Caça-Demônios'] && t >= (this.it.dc || 0)) { this.it.dc = t + 45; V.dcu = t + 8; V.dcn = 3; }
    tim[a] = t + this.cd(a); this.occ = Math.max(this.occ, t + occ); if (occ) tim.AA = Math.max(tim.AA, t + occ); }
  bp(T) { const P = 215 * this.S.e / 1.0957; for (const m of T) { if (m.hp <= 0) continue; if (this.t < (m.bc || 0)) this.hit(m, .4 * P, 'm', 's'); else { m.bk = (m.bk || 0) + 1; if (m.bk >= 4) { m.bk = 0; m.bc = this.t + 4; this.hit(m, P, 'm', 's'); } } } }
  pre() { const S = this.S, e = S.e, H = this.H, V = this.v, m = this.tg(1)[0]; if (!m) return;
    if (H['Dardos de Caça-Demônios'] && this.t < V.dcu && V.dcn > 0) { V.dcn--; const c = S.cr, f = S.cm; this.hit(m, S.ad * ((1 - c) * Math.max(0, .8 * f - 1) + c * .15 * f), 'p', 'a'); }
    const lider = () => m.hp > 0 && m.mx >= Math.max(...this.fam.map(x => x.mx));
    if (H['Coração de Aço'] && lider() && this.t >= (this.it.ca || 0) && !m.ca) { this.it.ca = this.t + 8; m.ca = 1; this.hit(m, 180 / 2.6 * e + .06 * S.hp, 'p', 'a'); }
    if (H['Quebracascos'] && lider()) { m.qc = (m.qc || 0) + 1; if (m.qc % 5 === 0) this.hit(m, (1.2 * S.adB + .05 * S.hp) * (this.melee ? 1 : .7), 'p', 'i'); } }
  // Passivas de ataque: no ataque básico, no Q de Ezreal, Yasuo e Yone e em cada golpe do R da Katarina. O Q da Irelia não conta.
  passiva(m, ad) { const H = this.H, S = this.S, e = S.e, V = this.v;
    if (H['Adaga Oscilante Navori']) for (const k of this.n === 'yone' ? 'E' : this.n === 'yasuo' ? 'WE' : 'QWE') if (this.tim[k] > this.t) this.tim[k] = this.t + (this.tim[k] - this.t) * .85;
    if (this.energia) this.it.en = Math.min(100, (this.it.en ?? 100) + 6);
    if (H['Presa da Serpente'] && !m.ps) { m.ps = 1; this.hit(m, .6 * ad, 'p', 'a'); }
    if (H['Colhedor Noturno'] && !m.cn) { m.cn = 1; this.hit(m, 160 * e + .4 * S.ap, 'm', 'i'); }
    if (H['Centelha Iônica']) { V.ci = (V.ci || 0) + 1; if (V.ci % 4 === 0) for (const x of [m, ...this.outros(m, 3)]) this.hit(x, 124.6 * e, 'm', 'i'); }
    if (H['Glaive Sombria'] && !this.gl) { this.gl = 1; this.hit(m, 50 * e + 1.5 * S.le * e, 't', 'i'); } }
  aa() {
    this.pre(); if (!this.alive().length) return;
    const S = this.S, n = this.n, e = S.e, N = this.o.n, H = this.H, V = this.v, ps = x => x * e / 1.0957, m = this.tg(1)[0], cm = 1 + S.cr * (S.cm - 1), k = this.rk; let ad = S.ad;
    if (n === 'darius' && (m.bl || 0) >= 5) ad += 60 * e;
    if (n === 'twitch' && this.t < V.rb) ad += [30, 45, 60][k.R] * e;
    this.passiva(m, ad); if (m.hp <= 0) return;
    if (H['Céu Dividido'] && this.t >= (m.cv || 0)) { m.cv = this.t + 10; this.hit(m, ad * (1 - S.cr) * Math.max(0, .8 * S.cm - 1), 'p', 'a'); if (m.hp <= 0) return; }
    let d = ad * cm * S.sk.AA;
    if (n === 'zeri') d = ((22 + 4 * k.Q) * e + (1.02 + .02 * k.Q) * (ad + Math.max(0, (S.asB * (1 + S.asb / 100) - 1.5) / S.asB * 100) * .6 * e)) * cm * S.sk.AA;
    if (n === 'galio' && this.pas <= this.t) { this.pas = this.t + 5; const P = ps(126) + S.ad + .4 * S.ap + .6 * S.mrb * e; for (const x of this.tg(N, m)) this.hit(x, P, 'm', 's'); } else this.hit(m, d, 'p', 'a');
    if (n === 'irelia') this.hit(m, ps(67) + .2 * S.adb, 'm', 's');
    else if (n === 'locke') this.hit(m, (ps(44) + .1 * S.ap) * 1.5, 'm', 's');
    else if (n === 'lulu') for (let i = 0; i < 3; i++) this.hit(m, ps(43) + .05 * S.ap, 'm', 's');
    else if (n === 'lux' && m.il) { m.il = 0; this.hit(m, ps(219) + .35 * S.ap, 'm', 's'); }
    else if (n === 'draven') { this.hit(m, ((40 + 5 * k.Q) * e + (.75 + .1 * k.Q) * S.adb) * .82, 'p', 's'); if (this.rnd() < .82) this.ev('Qh', [m]); }
    else if (n === 'braum') this.bp([m]);
    else if (n === 'darius') m.bl = Math.min(5, (m.bl || 0) + 1);
    else if (n === 'twitch') { m.ve = Math.min(6, (m.ve || 0) + 1); m.vt = this.t + 6; if (this.t < V.rb) for (const x of this.outros(m, N - 1)) { this.hit(x, d * .8, 'p', 'a'); this.onhit(x, 1); } }
    else if (n === 'zeri') { V.ch += 10; if (V.ch >= 100) { V.ch = 0; this.hit(m, ps(170) + 1.1 * S.ap + Math.min(.11 * m.mx, 300 * e), 'm', 's'); } }
    if (H['Furacão de Runaan'] && !this.melee) for (const x of this.outros(m, 2)) { this.hit(x, d * .4 * .85, 'p', 'a'); if (n === 'twitch') { x.ve = Math.min(6, (x.ve || 0) + 1); x.vt = this.t + 6; } if (x.hp > 0) { this.flex = 1; this.onhit(x, .85); this.flex = 0; } else this.corte(x, .85, false); }
    if (m.hp > 0) this.onhit(m); else this.corte(m, 1, true);
    this.ev('AA', [m]); this.ev('any', [m]); if (n === 'zeri') { this.ev('Qh', [m]); this.ev('Qu', [m]); this.ev('cast', [m]); }
    V.crc += S.cr; if (V.crc >= 1) { V.crc--; this.ev('crit', [m]); }
    if (this.cura) this.heq = 1; }
  rnd() { this.sd = Number((BigInt(this.sd) * 1103515245n + 12345n) % 2147483648n); return this.sd / 2147483648; }
  passo(dt) { const S = this.S, n = this.n, e = S.e, N = this.o.n, H = this.H, t = this.t, V = this.v, ps = x => x * e / 1.0957, sd = S.sk.dot; let dot = 0;
    for (const m of this.alive()) {
      if (m.li > t) { this.hit(m, Math.min(40 * e, .02 * m.mx) * dt * sd, 'm', 'i'); dot = 1; }
      if (m.to > t && m.hp > 0) { this.hit(m, (40 * e + .02 * S.ap) * dt * sd, 'm', 'i'); dot = 1; }
      if (m.bl && m.hp > 0) { this.hit(m, m.bl * (ps(8.2) + .063 * S.adb) * 2 * dt * sd, 'p', 's'); dot = 1; }
      if (m.vt > t && m.hp > 0) { this.hit(m, m.ve * (ps(5.48) + .03 * S.ap) * dt * sd, 't', 's'); dot = 1; } }
    if (H['Égide de Fogo Solar']) { for (const m of this.tg(N)) this.hit(m, (12 * e + .015 * S.hpb) * 1.8 * dt, 'm', 'i'); dot = 1; }
    else if (H['Resplendor Vazio']) { for (const m of this.tg(N)) this.hit(m, (12.8 * e + .01 * S.hpb) * 1.25 * dt, 'm', 'i'); dot = 1; }
    if (n === 'singed' || this.dotf) dot = 1;
    if (n === 'aurelion-sol') { const w = t < V.ws; V.st += 3 / 5.25 * (w ? 2 : 1) * dt * .8; if (V.st >= 1) { V.st--; this.cast('P', this.tg(N), (ps(131) + .25 * S.ap + 5 * this.rk.W * e) * (w ? 1.4 : 1), 'm'); } }
    if (dot) { this.dtt += dt; if (this.dtt >= .5) { this.dtt -= .5; this.ev('dot', this.alive().slice(0, 1)); } }
    if (!this.alive().length) return;
    for (const c of this.by.tick || []) { c.ct += dt; if (c.ct >= c.z.per) { c.ct -= c.z.per; this.fire(c, this.tg(1)[0]); } }
    if (H['Desespero Eterno'] && t >= (this.it.de || 0)) { this.it.de = t + 4; this.heq = 1; for (const m of this.tg(Math.min(4, N))) this.hit(m, .03 * S.hpb, 'm', 'i'); }
    if (H['Pistola Laminar Hextec'] && t >= (this.it.pl || 0)) { this.it.pl = t + 60; for (const m of this.tg(1)) this.hit(m, 253 * e + .3 * S.ap, 'm', 'i'); }
    if (H['Manopla do Buraco Negro'] && t >= (this.it.mb || 0)) { this.it.mb = t + 30; for (const m of this.tg(N)) this.hit(m, (65 * e + .05 * S.hp) * 2.5, 'm', 'i'); }
    this.hu += this.alive().length * dt * (this.melee ? .75 : .35) * this.o.h;
    while (this.hu >= 1) { this.hu--; this.ev('hurt', this.alive().slice(0, 1)); }
    if (this.shq) { this.shq--; this.ev('shield', this.alive().slice(0, 1)); }
    this.hc += dt; if (this.heq && this.hc >= .7) { this.hc = 0; this.heq = 0; this.ev('heal', this.alive().slice(0, 1)); }
    while (this.kq > 0 && this.alive().length) { this.kq--; this.ev('kill', this.tg(1)); }
    if (t >= this.occ) {
      for (const a of ['R', 'E', 'W', 'Q']) { if (n === 'zeri' && a === 'Q') continue;
        if (this.alive().length && t >= this.tim[a] && t >= this.occ) { if (a === 'R' && this.fam.length < 2 && n !== 'singed') continue; this.usar(a); } }
      if (this.alive().length && t >= this.tim.AA) { this.tim.AA = (t - this.tim.AA < .12 ? this.tim.AA : t) + 1 / this.aps(); this.aa(); } } }
  go(fams = 11, dt = .1) { const S = this.S, n = this.n, o = this.o, V = this.v, Z = this.Z; let tot = 0, ft = 0;
    Object.assign(this, { dmg: 0, depth: 0, kq: 0, shq: 0, heq: 0, hc: 0, hu: 0, dtt: 0, pas: 0, dag: 0, gl: 0, sd: 7 }); const ap0 = S.ap;
    const parado = !(this.dotf || this.by.tick || ['singed', 'aurelion-sol', 'darius', 'twitch'].includes(n) || DOTI.some(x => this.H[x]));
    for (let f = 0; f < fams; f++) { if (f === 2) tot = ft = this.dmg = 0;
      const t0 = this.t, cam = S.anda(Math.max(1, o.walk + Z.walk - 4.5)); this.t += cam; if (this.energia) this.it.en = Math.min(100, (this.it.en ?? 100) + cam * 370 / 24); this.gl = 0; this.fam = []; this.dirty = 1;
      const poe = (nome, sp) => { const [hp, ar, mr] = Z.M[nome]; this.fam.push({ hp, mx: hp, ar, mr, hit: 0, sp, gr: GRANDE.test(nome) }); };
      for (const [nome, k] of Z.comp) for (let i = 0; i < k; i++) { let sp = []; if (this.krug) { const [hp, ar, mr] = Z.M['Mini-Krug']; sp = Array(nome === 'Krug Ancião' ? 4 : 2).fill({ hp, mx: hp, ar, mr }); } poe(nome, sp); }
      if (this.rota && f % 3 === 2) poe('Tropa de cerco', []);
      const g0 = this.t;
      while (this.alive().length && this.t - g0 < 120) {
        S.ap = ap0 + (n === 'singed' && this.t < V.rb ? (25 + 30 * this.rk.R) * S.e : 0);
        if (n === 'yone' && V.eb && this.t >= V.eb) { const x = (this.dmg - this.e0) * this.ep * .6; V.eb = 0; for (const m of this.tg(2)) if (m.hp > 0) { const q = Math.min(x / 2, m.hp); m.hp -= q; this.dmg += q; if (m.hp <= 0) this.die(m); } }
        if (parado && this.kq <= 0 && !this.shq) { const T = this.tim, pr = Math.max(this.occ, Math.min(T.Q ?? 9e9, T.W, T.E, T.R, T.AA));
          if (this.t + 1e-9 < pr) { const x = this.alive().length * (this.melee ? .75 : .35) * o.h; let k = Math.floor((pr - this.t) / dt + .999);
            if (x > 0) k = Math.min(k, Math.max(0, Math.floor((1 - this.hu) / (x * dt)))); if (this.heq) k = Math.min(k, Math.max(0, Math.floor((.7 - this.hc) / dt)));
            if (k > 1) { this.hu += x * dt * (k - 1); this.hc += dt * (k - 1); this.t += dt * (k - 1); } } }
        this.passo(dt); this.t += dt; }
      this.kq = 0; tot += this.t - t0; ft += this.t - g0; }
    const k = fams - 2, T = tot / k; return { T, F: ft / k, xph: 3600 / T * Z.k * Z.xp(n), S }; }
}
// ---------- consultas
// Entre uma família e outra passam uns 7,5 a 11 s, medidos em caçadas reais.
const CEN = [{ n: 4, h: 1, walk: 8.5, tc: 1 }, { n: 3, h: .7, walk: 9.5, tc: 0 }], cache = new Map();
const chave = (n, L, c, I) => n + '|' + L + '|' + c + '|' + Object.keys(I).sort().map(x => x + I[x]).join();
function calc(n, L, cam, I, z, fams) { // melhor zona (ou a zona pedida)
  const k = chave(n, L, cam, I) + '|' + (z || '') + (fams || ''); let r = cache.get(k); if (r) return r;
  const p = caminho(n, cam), po = D.PO[n + '|' + cam] || {};
  for (const q of z ? [z] : zonas(L)) { let v = 0, S; for (const o of CEN) { const g = new Sim(n, I, L, p, { ...o, ...po }, q).go(fams); v += g.xph / CEN.length; S = S || g.S; }
    if (!r || v > r.v) r = { v, z: q, S: { ad: S.ad, ap: S.ap, hp: S.hp, ar: S.ar, mr: S.mr, cr: S.crt, ah: S.ah, le: S.le } }; }
  if (cache.size > 60000) cache.clear(); cache.set(k, r); return r; }
const bota = x => !!(IT[x] && IT[x].bota), sem = (I, y) => { const J = { ...I }; delete J[y]; return J; }, ORD = 'D C B A S SS SSS'.split(' ');
const cj = (p, l = 'C') => Object.fromEntries(p.set.filter(x => IT[x]).map(x => [x, l]));
const pode = (L, x) => L >= 20 || IT[x].b < 20;
function time(T) { return T.map(c => { const r = calc(c.n, c.nivel, c.caminho, c.itens), f = c.fator || 1;
  const fr = Object.keys(c.itens).filter(x => IT[x]).map(x => ({ x, p: 1 - calc(c.n, c.nivel, c.caminho, sem(c.itens, x)).v / r.v })).sort((a, b) => a.p - b.p);
  return { v: r.v * f, bruto: r.v, z: r.z, S: r.S, itens: fr, zonas: zonas(c.nivel).map(z => [z, calc(c.n, c.nivel, c.caminho, c.itens, z).v * f]) }; }); }
function item(T, x, q) { const O = [];
  T.forEach((c, i) => { const I = c.itens, f = c.fator || 1, b = calc(c.n, c.nivel, c.caminho, I).v; if (!pode(c.nivel, x)) return;
    const ig = Object.keys(I).filter(y => bota(y) === bota(x)), cheio = bota(x) ? 1 : 6, L = x in I ? (ORD.indexOf(q) > ORD.indexOf(I[x]) ? [x] : []) : ig.length < cheio ? [null] : ig;
    for (const y of L) { const v = calc(c.n, c.nivel, c.caminho, { ...(y ? sem(I, y) : I), [x]: q }).v; O.push({ i, sai: y, d: (v - b) * f, p: v / b - 1 }); } });
  return O.sort((a, b) => b.d - a.d); }
// A divisão usa 4 cenários na busca e 12 na conferência, para não premiar um encaixe que só funciona em um tipo de luta.
const CB = [{ n: 4, h: 1, walk: 4.5, tc: 1 }, { n: 3, h: .7, walk: 5.1, tc: 0 }, { n: 5, h: 1.2, walk: 4.1, tc: 0 }, { n: 4, h: .8, walk: 5.7, tc: 1 }];
const CF = [2, 3, 4, 5].flatMap(n => [4.1, 4.8, 5.6].map((walk, i) => ({ n, h: [.6, 1.4, 1][i], walk, tc: (n + i) % 2 })));
const roda = (c, I, z, L, fams) => { const p = caminho(c.n, c.caminho), po = D.PO[c.n + '|' + c.caminho] || {}; return L.map(o => new Sim(c.n, I, c.nivel, p, { ...o, ...po }, z).go(fams).xph); };
const media = v => v.reduce((a, b) => a + b, 0) / v.length;
function confere(c, I0, I1) { const a = roda(c, I0, calc(c.n, c.nivel, c.caminho, I0).z, CF), b = roda(c, I1, calc(c.n, c.nivel, c.caminho, I1).z, CF), g = a.map((x, i) => b[i] / x - 1); return { antes: media(a) * (c.fator || 1), depois: media(b) * (c.fator || 1), min: Math.min(...g), max: Math.max(...g) }; }
function dividir(T, bolsa, aviso) { // sobe a colina trocando itens entre campeões e bolsa
  const S = T.map(c => ({ ...c, itens: { ...c.itens } })), zb = S.map(c => calc(c.n, c.nivel, c.caminho, c.itens).z), mem = new Map();
  const R = (i, I) => { const k = i + '|' + chave('', 0, '', I); let v = mem.get(k); if (v === undefined) mem.set(k, v = media(roda(S[i], I, zb[i], CB, 6)) * (S[i].fator || 1)); return v; };
  let bag = bolsa.filter(b => IT[b[0]]).map(b => [...b]); const val = S.map((c, i) => R(i, c.itens)), bons = S.map(() => null);
  for (let g = 0; g < 14; g++) { let B = null; if (aviso) aviso(g / 14);
    const olha = (d, m) => { if (d > 0 && (!B || d > B.d)) B = { d, ...m }; };
    S.forEach((c, i) => { const I = c.itens, ks = Object.keys(I), vis = new Set(), nota = {};
      bag.forEach(([x, q], j) => { if (vis.has(x + q) || !pode(c.nivel, x) || (bons[i] && !bons[i].has(x))) return; vis.add(x + q);
        const nb = ks.filter(y => bota(y) === bota(x)).length;
        if (!(x in I) && nb < (bota(x) ? 1 : 6)) { const J = { ...I, [x]: q }, v = R(i, J); nota[x] = Math.max(nota[x] ?? -9, v / val[i] - 1); olha(v - val[i], { i, J, v, j }); return; }
        for (const y of ks) { if (bota(y) !== bota(x) || (x in I && y !== x) || (y === x && I[y] === q)) continue; const J = { ...sem(I, y), [x]: q }, v = R(i, J), d = v - val[i]; nota[x] = Math.max(nota[x] ?? -9, d / val[i]); if (d > .03 * val[i]) olha(d, { i, J, v, j, volta: [y, I[y]] }); } });
      if (!bons[i]) bons[i] = new Set([...Object.keys(nota).sort((a, b) => nota[b] - nota[a]).slice(0, 16), ...T.flatMap(t => Object.keys(t.itens))]);
      for (let k = i + 1; k < S.length; k++) { const K = S[k].itens;
        for (const y of ks) for (const w of Object.keys(K)) { if (!IT[y] || !IT[w] || bota(y) !== bota(w) || (w in I && w !== y) || (y in K && y !== w) || (y === w && I[y] === K[w]) || !pode(c.nivel, w) || !pode(S[k].nivel, y)) continue;
          const J = { ...sem(I, y), [w]: K[w] }, J2 = { ...sem(K, w), [y]: I[y] }, v = R(i, J), v2 = R(k, J2), d = v + v2 - val[i] - val[k]; if (d > .02 * (val[i] + val[k])) olha(d, { i, J, v, k, J2, v2 }); } } });
    if (!B) break; S[B.i].itens = B.J; val[B.i] = B.v; if (B.k !== undefined) { S[B.k].itens = B.J2; val[B.k] = B.v2; } else { bag.splice(B.j, 1); if (B.volta) bag.push(B.volta); } }
  const V = T.map((c, i) => confere(c, c.itens, S[i].itens));
  return { itens: S.map(c => c.itens), bolsa: bag, antes: V.map(v => v.antes), depois: V.map(v => v.depois), faixa: V.map(v => [v.min, v.max]) }; }
const MARCOS = [3, 6, 10, 15, 20, 25, 30, 35, 40, 45, 50, 58, 66, 75, 85, 95, 100, 115, 130, 150, 170, 190, 210, 240, 270, 300];
function horas(n, cam, de, ate, letra = 'C') { const p = caminho(n, cam), I = cj(p, letra), I0 = Object.fromEntries(p.set.slice(-1).map(x => [x, letra])), T = [...new Set([de, ...MARCOS.filter(x => x > de && x < ate), ate])];
  const R = T.map(L => calc(n, L, cam, L >= 20 ? I : I0).v), H = {}; let h = 0;
  for (let L = de; L < ate; L++) { let j = 0; while (j < T.length - 2 && T[j + 1] <= L) j++; const f = (L - T[j]) / (T[j + 1] - T[j]); h += interp(D.XP, L) / (R[j] * (R[j + 1] / R[j]) ** f); H[L + 1] = h; }
  return H; }
function comparar(Q, nv, letra) { return Q.map(q => ({ ...q, v: nv.map(L => calc(q.n, L, q.caminho, cj(caminho(q.n, q.caminho), letra)).v), h: horas(q.n, q.caminho, q.de || 1, 200, letra) })); }
function ranking(L, letra) { const R = D.NM.flatMap(n => D.TREES[n].map(p => { const r = calc(n, L, p.name, cj(p, letra)); return { n, caminho: p.name, v: r.v, z: r.z }; })).sort((a, b) => b.v - a.v), md = R[28].v; return R.map(r => ({ ...r, f: r.v / md })); }
G.MOTOR = { esc, Sim, build, calc, zonas, caminho, time, item, dividir, horas, comparar, ranking, bota, cj, pode };
})(typeof self !== 'undefined' ? self : globalThis);
