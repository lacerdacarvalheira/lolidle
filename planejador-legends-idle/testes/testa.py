"""Testa o leitor, o painel e a página com janelas de mentira. Uso: python3 testes/testa.py [pasta para fotos]
Precisa de Playwright e de um Chromium que aceite extensões."""
import json, os, re, sys, tempfile, glob
from playwright.sync_api import sync_playwright
import pagina as P
RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FOTOS = sys.argv[1] if len(sys.argv) > 1 else None
PT = json.loads('{' + re.search(r'\{(.*)\}', open(RAIZ + '/itens.js').read(), re.S).group(1) + '}'); ARQ = {v: k for k, v in PT.items()}
def it(t, en=False):
    m = re.match(r'(.+?) (SSS|SS|S|A|B|C|D)(?:\+(\d+))?( nivel| meu)?$', t); a = ARQ[m[1]]
    return (a, a.replace('-', ' ').title() if en else m[1], m[2], int(m[3] or 0), (m[4] or '').strip())
def L(s, en=False): return [it(x, en) for x in s.split('|')]
IRE = 'Terminus D+7|Presa da Serpente C+4|Quebrapassos A|Crepúsculo de Draktharr B|Húbris D|Espada do Rei Destruído A|Grevas do Berserker A'
DRA = 'A Coletora D|Quebrapassos C|Colhedor de Essência A|Flechatroz de Yun Tal C|Lâmina Sanguinária A|Furacão de Runaan D|Grevas do Berserker B'
BOL = "Hidra Profana D|Sinal de Sterak D|Faca de Statikk C+7|Espada do Rei Destruído D nivel|Mandato Imperial D meu|Quebrapassos D|Quebrapassos D|Espada G. p. C. A|Jak'Sho, o Inconstante S nivel|Tomo Amplificador B+1"
CACA = dict(t='44 min 8 s', o='415.132', a='4.045', c=[('Twitch', 51, '690,6 mil'), ('Irelia', 58, '784,2 mil'), ('Draven', 44, '714,7 mil'), ('Yone', 53, '1,08 mi')])
puro = lambda s: [re.sub(r' (nivel|meu)$', '', x) for x in s.split('|')]
fmt = lambda i: f"{i['item']} {i['letra']}" + (f"+{i['refino']}" if i['refino'] else '')
falhas = 0
def ve(nome, a, b):
    global falhas
    ok = a == b; falhas += not ok
    print(('ok     ' if ok else 'FALHA  ') + nome + ('' if ok else f'\n   veio   {a}\n   queria {b}'))
def cromo():
    c = glob.glob('/opt/pw-browsers/chromium-*/chrome-linux*/chrome') + glob.glob(os.path.expanduser('~/.cache/ms-playwright/chromium-*/chrome-linux*/chrome'))
    return os.environ.get('CHROME') or (c[0] if c else '/usr/bin/google-chrome')
JOGO = 'https://legendsidle.lol/jogar'
with sync_playwright() as p:
    ctx = p.chromium.launch_persistent_context(tempfile.mkdtemp(), executable_path=cromo(), headless=False, viewport=dict(width=1280, height=1000), accept_downloads=True, timezone_id='America/Sao_Paulo', locale='pt-BR',
        args=['--headless=new', '--no-sandbox', f'--disable-extensions-except={RAIZ}', f'--load-extension={RAIZ}', '--disable-features=DisableLoadExtensionCommandLineSwitch'])
    tela = {'h': ''}; fora = []
    ctx.route('https://legendsidle.lol/**', lambda r: r.fulfill(body=tela['h'], content_type='text/html') if '/jogar' in r.request.url else r.fulfill(body=open(RAIZ + '/icones/48.png', 'rb').read(), content_type='image/png'))
    ctx.on('request', lambda r: fora.append(r.url) if r.url.startswith('http') and not re.search(r'/jogar|/assets/|/sprites/|favicon', r.url) else None)
    pg = ctx.pages[0]; codigo = open(RAIZ + '/itens.js').read() + open(RAIZ + '/leitor.js').read()
    def ler(h):
        tela['h'] = h; pg.goto(JOGO); antes = pg.content(); r = pg.evaluate('(c) => (0, eval)(c)', codigo)
        if pg.content() != antes: ve('a página continua igual', False, True)
        if any(s in json.dumps(r) for s in ('OutroJogador', 'segredo', 'Vendedor')): ve('nada de outros jogadores', True, False)
        return r
    def mochila(nome, r, nv, eq, n='Irelia'):
        m = r['mochila']
        if not m: ve(nome, None, 'uma leitura'); return
        ve(nome + ': campeão', (m['campeao']['nome'], m['campeao']['nivel']), (n, nv)); ve(nome + ': equipados', [fmt(i) for i in m['campeao']['equipados']], puro(eq))
        ve(nome + ': lista', [fmt(i) for i in m['mochila']['itens']], puro(BOL)); ve(nome + ': total', m['mochila']['total'], len(BOL.split('|')))
        ve(nome + ': cadeados', [i['item'] for i in m['mochila']['itens'] if i.get('travado')], ['Espada do Rei Destruído', "Jak'Sho, o Inconstante"])
    for modo in ('img', 'fundo'):
        for lg in ('pt', 'en'):
            e = lg == 'en'
            mochila(f'celular {modo} {lg}', ler(P.celular(modo, 'Irelia', 58, L(IRE, e), L(BOL, e), '2,143' if e else '2.143', lg)), 58, IRE)
            r = ler(P.computador(modo, 'Irelia', 35, L(IRE, e), L(BOL, e), lg, it("Jak'Sho, o Inconstante S", e))); mochila(f'computador {modo} {lg}', r, 35, IRE)
            ve(f'computador {modo} {lg}: item aberto', [(d['item'], d['letra'], d['faixa']) for d in r['mochila']['detalhes']], [("Jak'Sho, o Inconstante", 'S', 50)])
    r = ler(P.celular('img', 'Irelia', 58, L(IRE), L(BOL), '2.143', 'pt', it('Hidra Profana D'))); mochila('celular com item aberto', r, 58, IRE); ve('poder', r['mochila']['campeao']['poder'], 2143)
    r = ler(P.computador('img', 'Yone', 12, L('Tiamat C|Quebrapassos D'), L('Terminus D|Zéfiro C'))); ve('campeão com espaços vazios', ([fmt(i) for i in r['mochila']['campeao']['equipados']], len(r['mochila']['mochila']['itens'])), (['Tiamat C', 'Quebrapassos D'], 2))
    r = ler(P.computador('img', 'Yone', 1, [], L('Terminus D|Zéfiro C'))); ve('campeão sem nada', (r['mochila']['campeao']['equipados'], len(r['mochila']['mochila']['itens'])), ([], 2))
    r = ler(P.computador('cego', 'Irelia', 58, L(IRE), L(BOL), 'pt', it('Hidra Profana D'))); d = r['mochila']['detalhes'][0]
    ve('ícone desconhecido: aprende pelo item aberto', (d['item'], len(d['arquivos'])), ('Hidra Profana', 1)); ve('ícone desconhecido: leva pista', all(i['item'] or i['pista']['arquivos'] for i in r['mochila']['mochila']['itens']), True)
    r = ler(P.celular('img', 'Twitch', 51, L(IRE), L(BOL), '2.014', 'pt', None, CACA))
    ve('relatório', r['cacada'], dict(duracao_s=2648, ouro=415132, abates=4045, campeoes=[dict(nome='Twitch', nivel=51, xp=690600), dict(nome='Irelia', nivel=58, xp=784200), dict(nome='Draven', nivel=44, xp=714700), dict(nome='Yone', nivel=53, xp=1080000)]))
    r = ler(P.mercado_celular('img', it('Gume do Infinito D nivel'), 50, '800.000', '700.000', '1.198.031')); ve('mercado no celular', r['mercado'], dict(ouro=1198031, anuncios=[dict(item='Gume do Infinito', letra='D', refino=0, faixa=50, preco=800000, normal=700000)]))
    r = ler(P.mercado_celular('fundo', it('Dançarina Fantasma B+8', True), 20, '150,000', '160,000', '1,198,031', 'en')); ve('mercado em inglês', r['mercado']['anuncios'], [dict(item='Dançarina Fantasma', letra='B', refino=8, faixa=20, preco=150000, normal=160000)])
    r = ler(P.mercado_computador('img', [('Capa Negatron', 'C', 20, '20.000'), ('Espada do Divino', 'B', 50, '1,2 mi'), ('Cajado Aquafluxo', 'B', 20, '160.000')], it('Cajado Aquafluxo B'), '160.000', '344.501'))
    ve('mercado no computador', (r['mercado']['ouro'], sorted((a['item'], a['letra'], a.get('faixa'), a['preco']) for a in r['mercado']['anuncios'] if a.get('faixa'))), (344501, [('Cajado Aquafluxo', 'B', 20, 160000), ('Capa Negatron', 'C', 20, 20000), ('Espada do Divino', 'B', 50, 1200000)]))
    ve('sem janela aberta', ler('<body><canvas></canvas><nav><a>Mochila</a><a>Mercado</a></nav></body>'), dict(mochila=None, cacada=None, mercado=None))

    print('--- painel e página')
    sw = ctx.service_workers[0] if ctx.service_workers else ctx.wait_for_event('serviceworker', timeout=10000); base = f"chrome-extension://{sw.url.split('/')[2]}/"
    ve('abre pelo ícone', sw.evaluate('chrome.sidePanel.getPanelBehavior().then((b) => b.openPanelOnActionClick)'), True)
    erros = []
    def nova(w, h):
        n = ctx.new_page(); n.set_viewport_size(dict(width=w, height=h)); n.on('pageerror', lambda e: erros.append(str(e))); n.on('console', lambda m: erros.append(m.text) if m.type in ('error', 'warning') else None); return n
    pn = nova(360, 860)
    # No teste o painel abre como aba, então a busca pela aba do jogo é trocada.
    pn.add_init_script("const q = chrome.tabs.query.bind(chrome.tabs); chrome.tabs.query = async () => (await q({})).filter((t) => t.url && t.url.startsWith('https://legendsidle.lol/'));")
    def espera(a, js, limite=90):  # a política de segurança da extensão bloqueia o wait_for_function
        for _ in range(limite * 5):
            if a.evaluate('() => !!(' + js + ')'): return True
            a.wait_for_timeout(200)
        ve('esperava ' + js[:70], False, True); return False
    foto = lambda a, n, **k: FOTOS and a.screenshot(path=f'{FOTOS}/{n}.png', **k)
    pg.goto(JOGO); pn.goto(base + 'painel.html'); pn.wait_for_timeout(700); foto(pn, 't1-vazio'); ve('pede a Mochila', pn.inner_text('#proximo-titulo'), 'Abra a Mochila'); ve('salvar desligado', pn.is_disabled('#salvar'), True)
    pa = nova(1280, 900); pa.goto(base + 'pagina.html'); pa.wait_for_timeout(500); foto(pa, 't2-pagina-vazia'); ve('página sem dados', pa.is_visible('#vazio'), True)
    for h in (P.computador('img', 'Irelia', 58, L(IRE), L(BOL.replace(' nivel', '')), 'pt', it("Jak'Sho, o Inconstante S")), P.computador('img', 'Draven', 44, L(DRA), L(BOL)), P.celular('img', 'Draven', 44, L(DRA), L(BOL), '2.041', 'pt', None, CACA), P.mercado_celular('img', it('Gume do Infinito D'), 50, '800.000', '700.000', '1.198.031')):
        tela['h'] = h; pg.goto(JOGO); pn.wait_for_timeout(2100)
    ve('campeões no painel', pn.locator('#abas button').count(), 2); ve('página acompanha ao vivo', pa.locator('#cartoes article').count(), 2)
    espera(pn, "!document.querySelector('#campeao progress') && document.querySelector('#abas small').textContent.match(/%|Testar|Completo/)"); foto(pn, 't3-painel')
    espera(pa, "document.querySelectorAll('#tabela tbody tr').length > 0 && document.querySelector('#anuncios b.alerta, #anuncios b.ganho, #anuncios b.calmo')"); foto(pa, 't4-pagina', full_page=True)
    ve('conta do Draven aparece', bool(re.search(r'[+]\d+%|Testar|Completo', pa.inner_text('#cartoes'))), True)
    with pn.expect_download() as dl: pn.click('#salvar')
    alvo = tempfile.mktemp('.json'); dl.value.save_as(alvo); j = json.load(open(alvo)); print('       ', dl.value.suggested_filename, os.path.getsize(alvo), 'bytes')
    ve('arquivo', (j['formato'], j['versao'], sorted(c['nome'] for c in j['campeoes']), len(j['mochila']['itens']), len(j['cacadas']), j['ouro'], len(j['mercado'])), ('legends-idle-dados', 1, ['Draven', 'Irelia'], 10, 1, 1198031, 1))
    ve('faixa pelo cadeado e pelo item aberto', {i['item']: i.get('faixa') for i in j['mochila']['itens'] if i.get('faixa')}, {'Espada do Rei Destruído': 50, "Jak'Sho, o Inconstante": 50})
    ve('níveis no histórico', {k: v[-1]['nivel'] for k, v in j['niveis'].items()}, {'Irelia': 58, 'Draven': 44, 'Twitch': 51, 'Yone': 53})
    pa.fill('#f-item', 'colheita do ceifador'); pa.select_option('#f-letra', 'A'); pa.fill('#f-preco', '300.000'); pa.click('#form button'); espera(pa, "document.querySelectorAll('.ranking li').length === 2 && document.querySelector('#f-item').value === 'Colheita do Ceifador'"); pa.wait_for_timeout(300)
    ve('avalia item novo e guarda o preço', pa.evaluate("PLANO.dados.mercado.length"), 2); ve('lista de anúncios', pa.locator('#anuncios .elo').count(), 2)
    pa.fill('#f-item', 'xyz'); pa.click('#form button'); ve('item desconhecido avisa', 'Escolha um nome' in pa.inner_text('#resposta'), True)
    pa.locator('#tabela thead button').nth(1).click(); ve('ordena a tabela', pa.locator('#tabela th[aria-sort]').inner_text().split()[0], 'Draven')
    ruim = tempfile.mktemp('.json'); open(ruim, 'w').write('{"formato":"outro"}'); pa.set_input_files('#dados .arquivo', ruim); pa.wait_for_timeout(200); ve('arquivo errado avisa', pa.is_visible('#dados .erro'), True)
    mau = tempfile.mktemp('.json'); json.dump({**j, 'campeoes': [{'nome': '<img src=x onerror=alert(1)>', 'nivel': 5, 'equipados': [None, {'item': 3}]}, *j['campeoes']]}, open(mau, 'w')); pa.set_input_files('#dados .arquivo', mau); pa.wait_for_timeout(400); ve('arquivo mexido não vira código', pa.locator('img').count(), 0)
    pa.click('#apagar'); ve('apagar pede confirmação', pa.is_visible('#cheio'), True); tela['h'] = '<body></body>'; pg.goto(JOGO); pa.click('#apagar'); pa.wait_for_timeout(400); ve('apaga', pa.is_visible('#vazio'), True)
    pa.set_input_files('#vazio .arquivo', alvo); pa.wait_for_timeout(400); ve('abre o arquivo salvo', pa.locator('#cartoes article').count(), 2)
    ve('nenhum erro', erros, []); ve('nenhum pedido para fora', fora, [])
    ctx.close()
print('\nTudo certo.' if not falhas else f'\n{falhas} falha(s).'); sys.exit(1 if falhas else 0)
