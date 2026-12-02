# Dashboard de Controle de Qualidade – Tapiocas Alteradas

App estático (HTML + Tailwind + Chart.js + PapaParse + SheetJS). Não precisa de build nem servidor.

## Arquivos
- `index.html` – telas (login, dashboard, modal de fontes)
- `app.js` – leitura das planilhas, consolidação, filtros, KPIs, gráficos, tabela, exportação
- `config.js` – **senha de acesso** (perfil único "Qualidade") e **links padrão das fontes** (edite antes do deploy)

## Testar no computador
Abra `index.html` no Chrome/Edge. Senha padrão: `qualidade@2026`.
Sem fontes configuradas, o app usa dados de exemplo.

## Trocar senhas
No app, aperte F12 → Console → `gerarHash('nova-senha')` e cole o resultado em `config.js`.
> É uma trava simples para a equipe, não uma segurança forte: qualquer pessoa com o link e conhecimento técnico consegue ver os dados. Não coloque informação sigilosa.

## Conectar os dados
**Google Planilhas (Matriz)** – escolha uma das opções:
1. *Arquivo → Compartilhar → Publicar na Web* → escolha a aba (Entrada / Revisão) → formato **CSV** → copie o link; ou
2. Compartilhe a planilha como "Qualquer pessoa com o link (leitor)" e cole o link normal; o app usa o nome da aba.

**Excel da Filial (aba "1.0")** – a forma mais prática é subir a planilha no Google Planilhas e fazer o mesmo acima.
Também dá para enviar o .xlsx pelo botão **Fontes**, mas o arquivo enviado fica salvo só naquele navegador.
Links do OneDrive/SharePoint normalmente são bloqueados pelo navegador (CORS).

Para toda a equipe ver as mesmas fontes, coloque os links em `config.js`. O botão **Fontes** muda só o navegador de quem mexeu.

## Regras de cálculo
- **Histórico de tapioca alterada**: tabelas por planta produtora (Matriz e Filial) e por ano, com a soma de FD/CX de cada **mês de fabricação** e o total do ano. Considera as entradas (Filial + Matriz) e respeita os filtros do painel. Começa em 2024 (ajustável em `config.js`, campo `historicoAPartirDe`); anos novos aparecem sozinhos e cada planta só mostra os anos em que teve alteração. A barrinha colorida de cada mês mostra a divisão por tipo de alteração (Cor, Vazamento, Estufado, Odor, Cor/Vazamento e Outros); clicando no mês (ou no Total do ano) abrem as quantidades e % de cada tipo, e "Abrir todos os meses" abre tudo de uma vez. Os botões **Baixar JPEG / PDF** salvam o histórico como está na tela (com os meses abertos, a data de geração e os filtros ativos); o PDF sai em A4 deitado, com quantas páginas forem necessárias. Linhas fabricadas antes disso, sem data de fabricação válida ou sem planta informada ficam fora (o total aparece embaixo, com um botão para ver na tabela as linhas sem data de fabricação válida).
- Pallets da Filial com status **"Enviado para matriz" são ignorados**. Eles passam a contar quando a Matriz dá entrada. Não há cruzamento por lote, porque um pallet pode ter mais de um lote e o lote pode ser registrado diferente na Matriz.
- **Total alterado** = entradas da Filial (sem os enviados para a Matriz) + entradas da Matriz.
- **Ainda na Filial** = status "Na Filial – Ainda no estoque" + "Na Filial – Separado para devolução".
- **Entrada na Matriz** = soma da aba Entrada.
- **Em revisão / Para revisão** = total de entrada na Matriz − total revisado (aba Revisão), considerando o período e os filtros. Não depende do lote.
- **Revisado** = soma da aba Revisão (Liberado / Reprocesso / Descarte). Linhas de revisão herdam pelo lote a alteração, a origem e a planta (só para os filtros funcionarem nelas).
- As colunas são localizadas pelo nome (sem diferença entre maiúsculas e minúsculas, com ou sem acento), e a linha de cabeçalho é a que tem "Lote".

## Deploy gratuito
- **Netlify**: app.netlify.com → *Add new site → Deploy manually* → arraste a pasta.
- **Vercel**: `npx vercel` dentro da pasta, ou importe o repositório no painel (Framework: *Other*, sem build).
