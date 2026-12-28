"""Páginas de mentira que imitam as janelas do jogo, para testar o leitor sem abrir o jogo.
Cada item é (arquivo do ícone, nome, letra, refino, cadeado)."""
CSS = '''.jan{position:absolute;background:#223;color:#fff}.s{width:50px;height:50px;position:relative;display:inline-block;padding:0}
.s>img:first-child,.f{width:44px;height:44px;display:block}.l{position:absolute;top:0;left:0}.r{position:absolute;right:0;bottom:0}
.cad{position:absolute;left:2px;bottom:2px;width:14px;height:14px}.meu{position:absolute;right:2px;top:2px;width:14px;height:14px}
.pc{display:flex;gap:20px;width:1100px}.heroi{width:260px}.lados{display:flex;justify-content:space-between}.lados>div{display:flex;flex-direction:column}'''
T = dict(pt=dict(m='Mochila', p='Poder', nv='Nv', mat='Materiais', b='Buscar', q='Qualidade', fx='Faixa 50–100', eq='Equipar', v='Venda', merc='Mercado', comp='Comprar por', quem='Quem vende', cp='Comprar', dia='Diário'),
         en=dict(m='Bag', p='Power', nv='Lv', mat='Materials', b='Search', q='Quality', fx='Tier 50–100', eq='Equip', v='Sell', merc='Market', comp='Buy for', quem='Sellers', cp='Buy', dia='Journal'))
def quadro(modo, it):
    arq, nome, letra, ref, cad = it
    x = (f'<b class="r">+{ref}</b>' if ref else '') + ('<img class="cad" src="/assets/ui/lock-red-77aa01.png" alt="">' if cad == 'nivel' else '<img class="meu" src="/assets/ui/lock-77aa02.png" alt="">' if cad == 'meu' else '')
    if modo == 'img': return f'<button class="s"><img src="/assets/items/{arq}-9f3a1c7b.png" alt=""><span class="l"><i>{letra}</i></span>{x}</button>'
    if modo == 'cego': return f'<button class="s"><img src="/assets/items/h{sum(map(ord, arq)):06d}.png" alt=""><span class="l">{letra}</span>{x}</button>'
    return f'<div class="s" role="button" aria-label="{nome}"><div class="f" style="background-image:url(/sprites/folha.png)"></div><span class="l">{letra}</span>{x}</div>'
def grupos(modo, itens):
    # O jogo separa a lista por campeão indicado, com o retrato e a quantidade.
    g = [itens[:1], itens[1:5], itens[5:]]
    return ''.join(f'<div class="g"><div class="ret"><img src="/assets/champs/irelia-1.png" width="30" height="30"><b>{len(x)}</b></div><div>{"".join(quadro(modo, i) for i in x)}</div></div>' for x in g if x)
def detalhe(modo, it, t):
    return f'<aside><div><div>{quadro(modo, it)}</div><div><h3>{it[1]}</h3><p>{t["q"]} {it[2]}</p><p>{t["fx"]}</p></div></div><p>{t["v"]} <b>28</b></p><button>{t["eq"]}</button></aside>'
def chat(): return '<div class="chat" style="position:absolute;top:900px"><p><b>OutroJogador</b> vendo <a>Gume do Infinito</a> S <b>+3</b> por 20 mil</p><input value="segredo"></div>'
def fim(t): return f'<nav style="position:absolute;top:860px"><a>{t["m"]}</a><a>{t["dia"]}</a><a>{t["merc"]}</a></nav></body>'
def inicio(): return f'<!doctype html><meta charset=utf-8><style>{CSS}</style><body>'
def celular(modo, campeao, nivel, eq, bolsa, poder, idioma='pt', aberto=None, caca=None):
    t = T[idioma]
    return inicio() + chat() + f'''<div class="jan" style="top:20px;left:600px;width:520px"><header><h2>{t['m']}</h2><span>{t['p']} {poder}</span><button>x</button></header>
<div class="quem"><button>&lt;</button><strong>{campeao} · {t['nv']} {nivel}</strong><button>&gt;</button></div><div class="eq">{''.join(quadro(modo, x) for x in eq)}</div>
<div class="abas"><button>{len(bolsa)}/95</button><button>{t['mat']}</button></div><input placeholder="{t['b']}">{detalhe(modo, aberto, t) if aberto else ''}<div class="lista">{grupos(modo, bolsa)}</div></div>{relatorio(caca) if caca else ''}''' + fim(t)
def computador(modo, campeao, nivel, eq, bolsa, idioma='pt', aberto=None):
    t = T[idioma]; e = [quadro(modo, x) for x in eq] + [''] * 7
    return inicio() + chat() + f'''<div class="jan" style="top:10px;left:10px"><header><h2>{t['m']}<small> · tecla I</small></h2></header><div class="pc">
<div class="heroi"><div><button>&lt;</button><span>{campeao} · {t['nv']} {nivel}</span><button>&gt;</button></div><div class="lados"><div>{e[0]}{e[1]}{e[2]}</div><img src="/assets/champs/corpo.png" width="90" height="150"><div>{e[3]}{e[4]}{e[5]}</div></div><div>{e[6]}</div></div>
<div class="meio"><div><button>{t['m']} · {len(bolsa)}/95</button><button>{t['mat']}</button></div><div><button>SSS</button><button>SS</button><button>S</button><button>A</button><button>B</button><button>C</button><button>D</button></div><input placeholder="{t['b']}">{grupos(modo, bolsa)}
<h4>Para vender · 72.985</h4><div class="s"><img src="/assets/items/coroa-1.png"><b class="r">976</b></div></div>{detalhe(modo, aberto, t) if aberto else ''}</div></div>''' + fim(t)
def relatorio(c):
    q = ''.join(f'<div class="cc"><h4>{n}</h4><p>Nv <b>{v}</b> <em>+2</em></p><p>{x} XP</p></div>' for n, v, x in c['c'])
    return f'<div class="jan" style="top:40px;left:40px;width:500px"><header><h2>Relatório da caçada</h2><small>{c["t"]}</small><button>x</button></header><div>Subiu 9 níveis</div><dl><dt>XP</dt><dd>3 mi</dd><dt>Ouro</dt><dd>{c["o"]}</dd><dt>Abates</dt><dd>{c["a"]}</dd></dl>{q}</div>'
def mercado_celular(modo, it, faixa, preco, normal, ouro, idioma='pt'):
    t = T[idioma]
    return inicio() + chat() + f'''<div class="jan" style="top:20px;left:600px;width:520px"><header><h2>{t['merc']}</h2><span>{ouro}</span><button>x</button></header><div><button>volta</button>{quadro(modo, it)}<h3>{it[1]}</h3>
<button>{it[2]} +{it[3]} · Nv. {faixa}</button></div><div><b>{preco}</b><span>14% acima do normal</span></div><p>Poucas vendas para um gráfico</p><div><span>30 dias, 3 vendas</span><span>normal {normal}</span></div>
<ul><li>Dano de ataque <b>+72</b></li><li>Chance de crítico <b>+21,4%</b></li></ul><h4>{t['quem']}</h4><div><b>Vendedor1</b><span>Sai em 47 h</span><b>{preco}</b></div><div><b>Vendedor2</b><span>Sai em 47 h</span><b>1.200.000</b></div><button>{t['comp']} {preco}</button></div>''' + fim(t)
def mercado_computador(modo, linhas, it, preco, ouro):
    t = T['pt']; q = ''.join(f'<div class="li"><span>{n}</span><span>{l}</span><span>{f}</span><span>{p}</span><span>—</span></div>' for n, l, f, p in linhas)
    return inicio() + chat() + f'''<div class="jan" style="top:10px;left:10px;width:1100px"><header><h2>Mercado</h2><small> · tecla P</small><button>Comprar</button><button>Poder no campeão</button><button>Vender</button><button>Meus anúncios</button><button>Alvos</button><span>{ouro}</span></header>
<div class="pc"><div><input placeholder="Nome, sigla ou atributo..."><div><button>D</button><button>C</button><button>B</button><button>A</button><button>S</button><button>SS</button><button>SSS</button></div><div class="li"><span>Item</span><span>Letra</span><span>Nível</span><span>Preço</span><span>Normal</span></div>{q}</div>
<aside>{quadro(modo, it)}<h3>{it[1]}</h3><div><b>{preco}</b></div><p>Ainda não houve venda desta variante.</p><ul><li>Poder de habilidade <b>+36</b></li></ul><h4>Quem vende</h4><div><b>Vendedor1</b><span>Sai em 47 h</span><b>{preco}</b></div></aside></div></div>''' + fim(t)
