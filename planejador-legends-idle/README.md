# Planejador para Legends Idle

Extensão de Chrome que lê a **sua** Mochila na tela do Legends Idle, compara builds e mostra o que trocar. Tudo o que ela lê pode ser salvo num arquivo.

Projeto de fã, sem ligação com a equipe do jogo.

![Página do Planejador com dados inventados](imagens/pagina.png)

## Para a equipe do Legends Idle revisar

Peço a aprovação de vocês antes de usar. Ela só lê o que já está na tela e nunca age no jogo. Dá para conferir em poucos minutos:

1. **`manifest.json`**: só tem acesso a `legendsidle.lol`, e a regra `default-src 'none'` bloqueia pedidos de rede nas telas da extensão.
2. **`leitor.js`**: é o único código que lê a página do jogo. Ele percorre o texto visível da Mochila, do Mercado e do Relatório da caçada e devolve os dados ao painel. Junto dele roda só `itens.js`, uma lista de nomes.
3. **`painel.js`**: roda o leitor enquanto o painel está aberto. Fechou o painel, a leitura para.
4. **Busca por `click(`, `dispatchEvent`, `fetch`, `XMLHttpRequest` e `WebSocket`**: o único resultado é um `a.click()` em `guarda.js`, que baixa o arquivo com os dados da própria pessoa e nunca toca na página do jogo. O trecho com `window.claude`, no mesmo arquivo, só roda na versão web da página, fora da extensão.

Se algum ponto passar do que vocês permitem, como guardar os preços vistos no Mercado, eu tiro.

## O que ela faz

- **Time:** diz quais itens trocar em cada campeão, usando o que já está com você.
- **Zona:** mostra onde cada campeão ganha mais XP no nível de agora.
- **Itens:** mostra quanto cada item da Mochila rende em cada campeão e quais podem ser vendidos.
- **Item novo:** diz para quem vai um item que você ainda não tem e no lugar de qual.
- **Mercado:** guarda os preços dos itens que você abriu no Mercado e diz se cada um compensa.
- **Histórico:** guarda o nível dos campeões e o XP e o ouro por hora de cada caçada.

O painel fica ao lado do jogo. A página completa abre em outra aba.

## O que ela não faz

- Não clica, não digita e não aperta teclas no jogo.
- Não compra, não vende, não equipa e não refina.
- Não faz nenhum pedido ao servidor do jogo nem a outro endereço. O próprio `manifest.json` bloqueia rede nas páginas da extensão.
- Não lê senha, cookie ou campos de texto.
- Não guarda chat nem nomes de outros jogadores. O leitor percorre o texto da página para achar a Mochila, o Mercado e o Relatório da caçada, e só guarda dados dessas três janelas. Do Mercado saem item e preço, sem o nome de quem vende.
- Não muda nada na página do jogo.
- Não lê nada com o painel fechado.

## Permissões

| Permissão | Motivo |
|---|---|
| `https://legendsidle.lol/*` | Ler a tela do jogo. Nenhum outro site é acessado. |
| `scripting` | Rodar o leitor (`leitor.js`) na aba do jogo enquanto o painel está aberto. |
| `sidePanel` | Mostrar o painel ao lado do jogo. |
| `storage` | Guardar a leitura no seu navegador entre uma sessão e outra. |

## Onde olhar no código

- `leitor.js`: tudo o que é lido da página. Só ele e `itens.js` rodam na aba do jogo.
- `itens.js`: lista dos itens, do arquivo do ícone para o nome em português.
- `guarda.js`: junta as leituras, guarda no navegador, abre e salva o arquivo.
- `calculo/`: a simulação e a comparação de builds, com os números da wiki do jogo.
- `editar.js`: atualizar o time pelo toque, na página. Muda só a cópia guardada, nunca o jogo.
- `painel.*` e `pagina.*`: as duas telas. `pecas.js`, `grafico.js` e `comum.css` servem às duas.
- `fundo.js`: abre o painel quando você clica no ícone.

## Como instalar

1. Só instale depois da aprovação da equipe do jogo. Baixe o projeto em **Code > Download ZIP** e extraia a pasta.
2. No Chrome do computador, abra `chrome://extensions` e ligue o **Modo do desenvolvedor**.
3. Clique em **Carregar sem compactação** e escolha a pasta que tem o `manifest.json`.
4. Recarregue o jogo e clique no ícone da extensão.

## Como usar

1. Aperte a tecla `I` no jogo para abrir a Mochila, sem filtros.
2. Passe pelos seus campeões com as setas ao lado do nome.
3. Espere a conta, que leva uns 15 segundos.
4. Na página, confira a árvore de talentos de cada campeão.

Para guardar preços, abra os itens no Mercado. Para guardar XP e ouro, abra o Relatório da caçada.

### No celular

O Chrome do celular não aceita extensões. A página funciona sozinha: ligue o GitHub Pages neste repositório, abra `pagina.html` no celular e escolha o arquivo salvo no computador, ou monte o time à mão. Tocar num item ou no nível atualiza o time.

## O arquivo

Veja `exemplo.json`, com dados inventados.

| Campo | Conteúdo |
|---|---|
| `campeoes` | Nome, nível, poder e itens equipados de cada campeão |
| `mochila` | Total de itens e a lista, com nome, letra, refino e o nível pedido, quando aparece |
| `cacadas` | Duração, ouro, abates e XP de cada campeão, por relatório |
| `niveis` | Nível de cada campeão ao longo do tempo |
| `mercado` | Item, preço e preço normal dos anúncios abertos |
| `arvores` | Árvore de talentos escolhida para cada campeão |

Um item que o leitor não reconhece vai com `item: null` e uma `pista` (nome do arquivo do ícone e textos do quadro). Ao abrir esse item no jogo com o painel ligado, a extensão aprende o nome dele.

## Limites da conta

- A simulação mede caçada comum, do nível de hoje até 10 níveis acima. Chefes ficam de fora.
- Diferenças abaixo de 2% são tratadas como empate.
- Botas ficam fora da comparação.

## Testes

`python3 testes/testa.py` abre a extensão num Chromium com janelas de mentira e confere leitura, telas e arquivo. Precisa do Playwright. O jogo real não é acessado.

## Licenças de terceiros

As fontes Figtree e Pixelify Sans estão em `fontes/`, sob a SIL Open Font License.
