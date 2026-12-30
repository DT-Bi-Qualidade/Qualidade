/* ============================================================
   CONFIGURAÇÃO DA EQUIPE  (edite este arquivo antes do deploy)
   ============================================================ */
window.APP_CONFIG = {
  // Senhas por perfil, guardadas como hash SHA-256.
  // Para gerar um hash novo: abra o app, aperte F12 e rode no console:
  //   gerarHash('minha-senha-nova')
  // Para trocar a senha, gere um hash novo (veja acima) e substitua abaixo.
  perfis: {
    'Qualidade': 'c37bdb7356265d9b2ca78311b02d48ee6030961a095d50a675cc64f4c46f44b8',
  },

  // Entrada automática pelo SGQ: quem abre o dashboard pelo SGQ (módulo "Controle de Tapiocas Alteradas")
  // chega com um código de uso único, que é conferido neste endereço — entra sem digitar a senha.
  // Pelo link direto continua pedindo a senha. Deixe '' para desligar.
  sgq: 'https://inspecao-da-qualidade-production.up.railway.app',

  // Histórico de tapioca alterada: primeiro ano mostrado (fabricações anteriores ficam de fora).
  // Anos novos (2027, 2028...) aparecem sozinhos assim que houver lançamento com fabricação nesse ano.
  historicoAPartirDe: 2024,

  // Produção mensal (FD/CX) para o "% alterado" do histórico. Vem da aba "Produzido Mês" da planilha
  // da Filial, gravada pela sincronização do PC. Deixe '' para esconder as colunas de produção.
  producao: 'dados/produzido.csv',

  // Fontes padrão para toda a equipe. Aceita:
  //  - link "Publicar na Web" em CSV do Google Planilhas (…/pub?gid=…&output=csv)
  //  - link normal da planilha compartilhada como "Qualquer pessoa com o link".
  //    MELHOR: copie o link com a aba aberta (termina em #gid=NÚMERO) — o app lê
  //    exatamente aquela aba. Sem o gid, o app procura a aba pelo nome abaixo.
  //  - link direto para um arquivo .csv ou .xlsx que permita acesso (CORS)
  // Deixe vazio ('') para começar com os dados de exemplo.
  // Datas em dia/mês ou mês/dia (planilha em localidade EUA) são reconhecidas sozinhas.
  // Aumente este número quando mudar os links abaixo: navegadores que salvaram outros links em "Fontes" voltam a usar estes.
  versaoFontes: 2,
  fontes: {
    // Filial: arquivo publicado junto do site pela sincronização do Excel do SharePoint
    // (tarefa "Qualidade - sincronizar Filial", a cada 15 min, no PC da Qualidade).
    // Cópia antiga no Google: https://docs.google.com/spreadsheets/d/1UfenRxJJeNeokhCjGKSLwX8hGHXAr5hnuc7k3GhPV7c/edit#gid=1276356310
    filial:        { url: 'dados/filial.csv', aba: 'Registro' },
    matrizEntrada: { url: 'https://docs.google.com/spreadsheets/d/1KnbIsTKnVZCXIdwj4rOff8gmuUkdwhDV09CQSZBm-Xo/edit#gid=0', aba: 'Entrada' },
    matrizRevisao: { url: 'https://docs.google.com/spreadsheets/d/1KnbIsTKnVZCXIdwj4rOff8gmuUkdwhDV09CQSZBm-Xo/edit#gid=1758816802', aba: 'Revisão' },
  },
};
