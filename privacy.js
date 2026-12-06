// Política de privacidade do Mini Sudoku.
// ANTES DE PUBLICAR: troque DEV_NAME e DEV_EMAIL e, depois de hospedar a página
// online (politica-de-privacidade.html), coloque o endereço em PRIVACY_URL.
export const DEV_NAME = "[SEU NOME]";
export const DEV_EMAIL = "[SEU E-MAIL]";
export const PRIVACY_URL = ""; // ex.: 'https://seuusuario.github.io/mini-sudoku/politica-de-privacidade.html'
export const PRIVACY_UPDATED = "5 de dezembro de 2026";

export const PRIVACY_SECTIONS = [
  {
    title: "1. Quem somos",
    body: `O Mini Sudoku é um jogo para celular desenvolvido por ${DEV_NAME}. Dúvidas sobre esta política podem ser enviadas para ${DEV_EMAIL}.`,
  },
  {
    title: "2. Dados que ficam no seu aparelho",
    body: "O app guarda no próprio celular o seu nível atual e as suas estatísticas (partidas concluídas e melhores tempos). Essas informações não são enviadas para nenhum servidor nosso. Ao desinstalar o app, elas são apagadas.",
  },
  {
    title: "3. Dados que não coletamos",
    body: "O app não pede cadastro ou login e não coleta nome, e-mail, telefone, localização, contatos, fotos ou arquivos do seu aparelho.",
  },
  {
    title: "4. Anúncios",
    body: "O app exibe anúncios premiados (vídeos que você escolhe assistir para receber uma dica ou continuar a partida) fornecidos pelo Google AdMob. Para exibir anúncios, medir o desempenho e prevenir fraudes, o Google pode coletar e usar dados do seu dispositivo, como o identificador de publicidade, endereço IP, informações do aparelho e do app, e dados de interação com os anúncios. Você pode redefinir ou desativar o identificador de publicidade nas configurações do Android. Para saber como o Google usa esses dados, acesse policies.google.com/technologies/partner-sites.",
  },
  {
    title: "5. Compartilhamento",
    body: "Não vendemos dados. O único compartilhamento ocorre com o Google AdMob, na forma descrita no item 4.",
  },
  {
    title: "6. Crianças",
    body: "O Mini Sudoku não é direcionado a crianças menores de 13 anos e não coleta intencionalmente dados delas.",
  },
  {
    title: "7. Seus direitos",
    body: `Conforme a Lei Geral de Proteção de Dados (LGPD), você pode solicitar acesso, correção ou eliminação de dados pessoais. Como o app não mantém dados pessoais em servidores próprios, os dados que ficam no seu aparelho podem ser apagados por você a qualquer momento, desinstalando o app ou limpando os dados dele nas configurações do Android. Para outras solicitações, fale conosco em ${DEV_EMAIL}.`,
  },
  {
    title: "8. Alterações nesta política",
    body: "Podemos atualizar esta política quando o app mudar (por exemplo, se um ranking online for adicionado). A data da última atualização aparece no topo desta página.",
  },
];
