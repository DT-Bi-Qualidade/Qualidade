# Dashboard de Controle de Qualidade – Tapiocas Alteradas

App estático (HTML + Tailwind + Chart.js + PapaParse + SheetJS). Não precisa de build nem servidor.

## Sincronização da Filial (Excel do SharePoint → site)
O Excel da Filial fica no SharePoint (privado), que navegadores e celulares não conseguem ler. Por isso, no PC da Qualidade:
- a tarefa agendada do Windows **"Qualidade - sincronizar Filial"** roda a cada 15 minutos (escondida);
- ela executa `C:UsersDaterrinha7Qualidade-syncsincronizar-filial.js`, que lê o Excel sincronizado pelo OneDrive e grava `dados/filial.csv` + `dados/filial-info.json` + `dados/produzido.csv` (aba "Produzido Mês") no repositório `C:UsersDaterrinha7Qualidade`;
- só envia para o GitHub quando os dados mudam; o GitHub Pages publica em ~1 minuto.
- Log: `C:UsersDaterrinha7Qualidade-syncsincronizar-filial.log`.

O topo do site mostra "Filial via SharePoint (Excel salvo em …)" e a última entrada. Se o PC ficar desligado, o site continua mostrando o último dado sincronizado.
Para sincronizar na hora: rode `node C:UsersDaterrinha7Qualidade-syncsincronizar-filial.js`.
Os dados da Filial ficam visíveis no repositório público do GitHub.

## Arquivos
- `index.html` – telas (login, dashboard, modal de fontes)
- `app.js` – leitura das planilhas, consolidação, filtros, KPIs, gráficos, tabela, exportação
- `config.js` – **senha de acesso** (perfil único "Qualidade") e **links padrão das fontes** (edite antes do deploy)

## Testar no computador
Abra `index.html` no Chrome/Edge. A senha de acesso é passada pela equipe de Qualidade. **Pelo SGQ** (módulo "Controle de Tapiocas Alteradas") entra direto, sem a senha: o SGQ manda um código de uso único (vale 2 min), conferido no endereço `sgq` do `config.js`.
Sem fontes configuradas, o app usa dados de exemplo.

## Trocar senhas
No app, aperte F12 → Console → `gerarHash('nova-senha')` e cole o resultado em `config.js`.
> É uma trava simples para a equipe, não uma segurança forte: qualquer pessoa com o link e conhecimento técnico consegue ver os dados. Não coloque informação sigilosa.

## Conectar os dados
As duas planilhas (Filial e Matriz) estão no Google Planilhas e já configuradas em `config.js`.

**Como trocar ou adicionar um link:**
1. Compartilhe a planilha como **"Qualquer pessoa com o link – Leitor"**.
2. Abra a aba desejada e copie o link da barra do navegador (ele termina em `#gid=NÚMERO`).
   Com o gid, o app lê exatamente aquela aba (necessário para abas com nome de número, como "1.0").
   Sem o gid, o app procura a aba pelo nome em `aba`.
3. Cole o link em `config.js`.

Pode renomear as abas à vontade (o gid não muda). Se apagar e recriar uma aba, o gid muda e o link precisa ser atualizado.
Datas em dia/mês (localidade Brasil) ou mês/dia (localidade EUA) são reconhecidas sozinhas.

**Arquivo do computador (ex.: Excel do SharePoint sincronizado pelo OneDrive)** – em **Fontes → Vincular arquivo do computador**,
escolha o arquivo uma vez (ex.: `daterrinhaalimentos.com.br\DT - QUALIDADE - DADOS FILIAL\00 - COLABORADORES\André\Controle de tapiocas alteradas Dashboard.xlsx`)
e clique em **Salvar e carregar**. O site relê o arquivo a cada abertura e no **Atualizar**, sempre com a versão sincronizada.
- Só no **Edge ou Chrome no computador** (não funciona no celular nem no Firefox/Safari).
- Vale só naquele navegador/computador; cada pessoa que tiver a pasta sincronizada faz o vínculo uma vez.
- Ao reabrir o site o navegador pode pedir autorização: clique em **Permitir leitura** (no Edge/Chrome dá para escolher "Permitir sempre").
- O vínculo tem prioridade; quem não vinculou continua vendo os dados do link do Google.
- Se a aba não tiver o nome configurado (ex.: "1.0" renomeada para "Registro"), o app acha sozinho a aba com as colunas Lote e Quantidade.

Também dá para enviar um .xlsx/.csv pelo botão **Fontes** (cópia fixa, não atualiza) — fica salvo só naquele navegador.
Links do OneDrive/SharePoint normalmente são bloqueados pelo navegador (CORS).

Para toda a equipe ver as mesmas fontes, coloque os links em `config.js`. O botão **Fontes** muda só o navegador de quem mexeu.

## Visual e filtros
- Mesma identidade visual do **SGQ Terrinha Alimentos** (preto #111111 e laranja #E85D04, fonte Inter, logo `logo.png` / `favicon.png`). As cores ficam em `tailwind.config` no `index.html` (`brand`, `agro`).
- **Data de fabricação** (de / até): filtra as entradas pela fabricação; as linhas de revisão usam a fabricação herdada pelo lote. Com esse filtro ativo, linhas sem data de fabricação válida ficam de fora. Vale para cards, gráficos, histórico, tabela e downloads, e aparece no resumo de filtros do JPEG/PDF.
- O SGQ tem o módulo **Controle de tapiocas alteradas**, que abre este site.

## Regras de cálculo
- **Histórico de tapioca alterada**: tabelas por planta produtora (Matriz e Filial) e por ano, com a soma de FD/CX de cada **mês de fabricação** e o total do ano. Quando a aba **"Produzido Mês"** da planilha da Filial tem a produção do ano lançada, a tabela ganha as colunas **Produzido** e **% alterado** (alterado ÷ produzido do mês; no Total, só os meses com produção lançada). A produção não muda com os filtros. Para lançar um ano novo, basta preencher o valor ao lado do nome do mês, embaixo do ano, no bloco MATRIZ ou FILIAL (ou criar um bloco de ano novo no mesmo formato): a sincronização grava em `dados/produzido.csv` e o site atualiza sozinho. Considera as entradas (Filial + Matriz) e respeita os filtros do painel. Começa em 2024 (ajustável em `config.js`, campo `historicoAPartirDe`); anos novos aparecem sozinhos e cada planta só mostra os anos em que teve alteração. A barrinha colorida de cada mês mostra a divisão por tipo de alteração (Cor, Vazamento, Estufado, Odor, Cor/Vazamento e Outros); clicando no mês (ou no Total do ano) abrem as quantidades e % de cada tipo, e "Abrir todos os meses" abre tudo de uma vez. Os botões **Baixar JPEG / PDF** salvam o histórico como está na tela (com os meses abertos, a data de geração e os filtros ativos); o PDF sai em A4 deitado, com quantas páginas forem necessárias. Linhas fabricadas antes disso, sem data de fabricação válida ou sem planta informada ficam fora (o total aparece embaixo, com um botão para ver na tabela as linhas sem data de fabricação válida).
- Pallets da Filial com status **"Enviado para matriz" são ignorados**. Eles passam a contar quando a Matriz dá entrada. Não há cruzamento por lote, porque um pallet pode ter mais de um lote e o lote pode ser registrado diferente na Matriz.
- **Total alterado** = entradas da Filial (sem os enviados para a Matriz) + entradas da Matriz.
- **Ainda na Filial** = status "Ainda no estoque" + "Separado para revisão da Matriz" (o texto antigo "Separado para devolução" também é aceito).
- **Envio fecularia** = o que a Filial enviou para a fecularia + o **Descarte** (fécula tipo B) da aba Revisão da Matriz; aparece como uma fatia só no gráfico "Distribuição por status / destino" e no filtro.
- **Entrada na Matriz** = soma da aba Entrada.
- **Para revisão na Matriz** (número grande do card; a entrada fica embaixo) = total de entrada na Matriz − total revisado na Matriz (aba Revisão, sem a fecularia da Filial), considerando o período e os filtros. Não depende do lote.
- **Total revisado** = soma da aba Revisão da Matriz (Liberado / Reprocesso / Descarte) + o que a Filial enviou direto para a fecularia. No card, **Envio fecularia** = Filial → fecularia + Descarte da Matriz (as duas partes aparecem embaixo). Assim, Ainda na Filial + Para revisão na Matriz + Total revisado = Total alterado. Valores arredondados para número inteiro (0,5 ou mais sobe, abaixo desce). Linhas de revisão herdam pelo lote a alteração, a origem e a planta (só para os filtros funcionarem nelas).
- As colunas são localizadas pelo nome (sem diferença entre maiúsculas e minúsculas, com ou sem acento), e a linha de cabeçalho é a que tem "Lote".

## Deploy gratuito
- **Netlify**: app.netlify.com → *Add new site → Deploy manually* → arraste a pasta.
- **Vercel**: `npx vercel` dentro da pasta, ou importe o repositório no painel (Framework: *Other*, sem build).
