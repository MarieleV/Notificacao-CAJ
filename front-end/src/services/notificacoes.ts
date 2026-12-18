// Fonte única dos códigos de infração (PA-10): esta lista alimenta o Redigir Notificação
// e o Retorno de Defesa (defesas.ts usa os mesmos códigos, títulos e categorias).
// Para incluir um código: acrescente-o em CodigoInfracao, em INFRACTION_CODES e o
// texto da defesa em TEXTOS_DEFESA (defesas.ts). O build não confere
// tipos e não avisa se algo faltar: teste o código novo nas duas telas.
export type CodigoInfracao =
  | "20400" | "20401" | "20402" | "20402 HD" | "20403" | "20404" | "20405" | "20406"
  | "20407" | "20408" | "20409" | "20410" | "20411" | "20412" | "20413" | "20414"
  | "20415" | "20416" | "20417" | "20418" | "20011" | "20012" | "20013" | "20419";

export interface InfractionCode {
  code: CodigoInfracao;
  title: string;
  clauseMulta: string;
  clauseMultaCP: string;
  category: string;
}

export const INFRACTION_CODES: InfractionCode[] = [
  {
    code: "20400",
    title: "Intervenção na rede e equipamentos água/esgoto da CIA",
    clauseMulta: "Descrição do fato gerador: Intervenção na rede e equipamentos água/esgoto da CIA.  Dispositivo legal infringido: Artigo 144, inciso I da Resolução 019/2019 - ARIS.  Data da constatação:  Protocolo:  Funcionário:  Equipe:  Penalidade prevista: Multa por intervenção na rede e equipamentos água, conforme Art. 144, inciso I.",
    clauseMultaCP: "Descrição do fato gerador: Intervenção na rede e equipamentos água/esgoto da CIA e ausência de caixa proteção.  Dispositivo legal infringido: Artigo 144, inciso I da Resolução 019/2019 - ARIS.  Data da constatação:  Protocolo:  Funcionário:  Equipe:  Penalidade prevista: Multa por intervenção na rede e equipamento, conforme Art. 144, inciso I. Além da multa, deverá providenciar a padronização obrigatória da ligação de água com inst. de caixa padrão em 90 (noventa) dias úteis, conforme Art. 144, § 3º. Caso usuário não atenda à obrigatoriedade de padronização, será aplicado multa por não padronização, juntamente com a multa pela infração cometida.",
    category: "infraestrutura",
  },
  {
    code: "20401",
    title: "Desperdício de água em períodos oficiais de racionamento",
    clauseMulta: "Descrição do fato gerador: Desperdício de água em períodos oficiais de racionamento.  Dispositivo legal infringido: Artigo 144, inciso XIII da Resolução 019/2019 - ARIS.  Data da constatação:  Protocolo:  Funcionário:  Equipe:  Penalidade prevista: Multa por desperdício de água em períodos oficiais de racionamento, conforme Art. 144, inciso XIII.",
    clauseMultaCP: "Descrição do fato gerador: Desperdício de água em períodos oficiais de racionamento.  Dispositivo legal infringido: Artigo 144, inciso XIII da Resolução 019/2019 - ARIS.  Data da constatação:  Protocolo:  Funcionário:  Equipe:  Penalidade prevista: Multa por desperdício de água em períodos oficiais de racionamento, conforme Art. 144, inciso XIII. Além da multa, deverá providenciar a padronização obrigatória da ligação de água com inst. de caixa padrão em 90 (noventa) dias úteis, conforme Art. 144, § 3º. Caso usuário não atenda à obrigatoriedade de padronização, será aplicado multa por não padronização, juntamente com a multa pela infração cometida.",
    category: "uso",
  },
  {
    code: "20402",
    title: "Violação do lacre cavalete",
    clauseMulta: "Descrição do fato gerador: Violação do lacre cavalete.  Dispositivo legal infringido: Artigo 144, inciso XV da Resolução 019/2019 - ARIS.  Data da constatação:  Protocolo:  Funcionário:  Equipe:  Penalidade prevista: Multa por violação do lacre cavalete. Entretanto, caso usuário padronize a ligação de água dentro do prazo de 90 (noventa) dias úteis, contados a partir da data de recebimento do Auto de Infração, não será aplicado multa.",
    clauseMultaCP: "Descrição do fato gerador: Violação do lacre cavalete.  Dispositivo legal infringido: Artigo 144, inciso XV da Resolução 019/2019 - ARIS.  Data da constatação:  Protocolo:  Funcionário:  Equipe:  Penalidade prevista: Multa por violação do lacre cavalete. Entretanto, caso usuário padronize a ligação de água dentro do prazo de 90 (noventa) dias úteis, contados a partir da data de recebimento do Auto de Infração, não será aplicado multa.",
    category: "fraude",
  },
  {
    code: "20402 HD",
    title: "Violação do lacre do hidrômetro",
    clauseMulta: "Descrição do fato gerador: Violação do lacre do hidrômetro.  Dispositivo legal infringido: Artigo 144, inciso XV da Resolução 019/2019 - ARIS.  Data da constatação:  Protocolo:  Funcionário:  Equipe:  Penalidade prevista: Multa por violação do lacre do hidrômetro. Caso seja feita a padronização da ligação em até 90 dias úteis, não será aplicado multa.",
    clauseMultaCP: "Descrição do fato gerador: Violação do lacre do hidrômetro.  Dispositivo legal infringido: Artigo 144, inciso XV da Resolução 019/2019 - ARIS.  Data da constatação:  Protocolo:  Funcionário:  Equipe:  Penalidade prevista: Multa por violação do lacre do hidrômetro, conforme Art. 144, inciso XV. Além da multa, deverá providenciar a padronização obrigatória da ligação de água com inst. de caixa padrão em 90 (noventa) dias úteis, conforme Art. 144, § 3º. Caso usuário não atenda à obrigatoriedade de padronização, será aplicado multa por não padronização, juntamente com a multa pela infração cometida.",
    category: "fraude",
  },
  {
    code: "20403",
    title: "Violação do corte ramal",
    clauseMulta: "Descrição do fato gerador: Violação do corte ramal.  Dispositivo legal infringido: Artigo 144, inciso XXII da Resolução 019/2019 - ARIS.  Data da constatação:  Protocolo:  Funcionário:  Equipe:  Penalidade prevista: Multa por violação do corte ramal, conforme Art. 144, inciso XXII.",
    clauseMultaCP: "Descrição do fato gerador: Violação do corte ramal.  Dispositivo legal infringido: Artigo 144, inciso XXII da Resolução 019/2019 - ARIS.  Data da constatação:  Protocolo:  Funcionário:  Equipe:  Penalidade prevista: Multa por violação do corte ramal, conforme, 144, inciso XXII. Além da multa, deverá providenciar a padronização obrigatória da ligação de água com inst. de caixa padrão em 90 (noventa) dias úteis, conforme Art. 144, § 3º. Caso usuário não atenda à obrigatoriedade de padronização, será aplicado multa por não padronização, juntamente com a multa pela infração cometida.",
    category: "fraude",
  },
  {
    code: "20404",
    title: "Ligação clandestina de água e esgoto",
    clauseMulta: "Descrição do fato gerador: Ligação clandestina de água e esgoto.  Dispositivo legal infringido: Artigo 144, inciso VII da Resolução 019/2019 - ARIS.  Data da constatação:  Protocolo:  Funcionário:  Equipe:  Penalidade prevista: Multa por ligação clandestina de água e esgoto, conforme Art. 144, inciso VII.",
    clauseMultaCP: "Descrição do fato gerador: Ligação clandestina de água e esgoto.  Dispositivo legal infringido: Artigo 144, inciso VII da Resolução 019/2019 - ARIS.  Data da constatação:  Protocolo:  Funcionário:  Equipe:  Penalidade prevista: Multa por ligação clandestina de água e esgoto, conforme Art. 144, inciso VII.",
    category: "fraude",
  },
  {
    code: "20405",
    title: "Inversão/Danificação ou Retirada do Hidrômetro",
    clauseMulta: "Descrição do fato gerador: Inversão/Danificação ou Retirada do Hidrômetro.  Dispositivo legal infringido: Artigo 144, inciso VI da Resolução 019/2019 - ARIS.  Data da constatação:  Protocolo:  Funcionário:  Equipe:  Penalidade prevista: Multa por inversão/danificação ou retirada do hidrômetro, conforme Art. 144, inciso VI.",
    clauseMultaCP: "Descrição do fato gerador: Inversão/Danificação ou Retirada do Hidrômetro.  Dispositivo legal infringido: Artigo 144, inciso VI da Resolução 019/2019 - ARIS.  Data da constatação:  Protocolo:  Funcionário:  Equipe:  Penalidade prevista: Multa por inversão/danificação ou retirada do hidrômetro, conforme Art. 144, inciso VI. Além da multa, deverá providenciar a padronização obrigatória da ligação de água com inst. de caixa padrão em 90 (noventa) dias úteis, conforme Art. 144, § 3º. Caso usuário não atenda à obrigatoriedade de padronização, será aplicado multa por não padronização, juntamente com a multa pela infração cometida.",
    category: "fraude",
  },
  {
    code: "20406",
    title: "Intervenção no cavalete sem consentimento da CAJ",
    clauseMulta: "Descrição do fato gerador: Intervenção no cavalete sem consentimento da CAJ.  Dispositivo legal infringido: Artigo 144, inciso XXI da Resolução 019/2019 - ARIS.  Data da constatação:  Protocolo:  Funcionário:  Equipe:  Penalidade prevista: Multa por intervenção no cavalete sem consentimento da CAJ, conforme Art. 144, inciso XXI.",
    clauseMultaCP: "Descrição do fato gerador: Intervenção no cavalete sem consentimento da CAJ.  Dispositivo legal infringido: Artigo 144, inciso XXI da Resolução 019/2019 - ARIS.  Data da constatação:  Protocolo:  Funcionário:  Equipe:  Penalidade prevista: Multa por intervenção no cavalete sem consentimento da CAJ conforme Art. 144, inciso XXI; e obrigatoriedade de padronizar a ligação de água em 90 (noventa) dias úteis conforme Art. 144, § 3º. Entretanto, caso usuário padronize a ligação de água em 90 dias, as multas não serão aplicadas. Caso usuário não atenda à obrigatoriedade de padronização, será aplicado multa por não padronização, juntamente com a multa pela infração cometida.",
    category: "infraestrutura",
  },
  {
    code: "20407",
    title: "Interligação ligação água com outra fonte alternativa",
    clauseMulta: "Descrição do fato gerador: Interligação ligação água com outra fonte alternativa.  Dispositivo legal infringido: Artigo 144, inciso II da Resolução 019/2019 - ARIS.  Data da constatação:  Protocolo:  Funcionário:  Equipe:  Penalidade prevista: Multa por interligação ligação água com outra fonte alternativa, conforme Art. 144, inciso II.",
    clauseMultaCP: "Descrição do fato gerador: Interligação ligação água com outra fonte alternativa.  Dispositivo legal infringido: Artigo 144, inciso II da Resolução 019/2019 - ARIS.  Data da constatação:  Protocolo:  Funcionário:  Equipe:  Penalidade prevista: Multa por Interligação ligação água com outra fonte alternativa, conforme Art. 144, inciso II. Além da multa deverá providenciar a padronização obrigatória da ligação de água com inst. de caixa padrão em 90 (noventa) dias úteis, conforme Art. 144, § 3º. Caso usuário não atenda à obrigatoriedade de padronização, será aplicado multa por não padronização, juntamente com a multa pela infração cometida.",
    category: "infraestrutura",
  },
  {
    code: "20408",
    title: "Cessão de água entre imóveis",
    clauseMulta: "Descrição do fato gerador: Cessão de água entre imóveis.  Dispositivo legal infringido: Artigo 144, inciso XI da Resolução 019/2019 - ARIS.  Data da constatação:  Protocolo:  Funcionário:  Equipe:  Penalidade prevista: Multa por cessão de água entre imóveis, conforme Art. 144, inciso XI.",
    clauseMultaCP: "Descrição do fato gerador: Cessão de água entre imóveis.  Dispositivo legal infringido: Artigo 144, inciso XI da Resolução 019/2019 - ARIS.  Data da constatação:  Protocolo:  Funcionário:  Equipe:  Penalidade prevista: Multa por cessão de água entre imóveis, conforme Art. 144, inciso XI. Além da multa deverá providenciar a padronização obrigatória da ligação de água com inst. de caixa padrão em 90 dias úteis, conforme Art. 144, § 3º. Caso usuário não atenda à obrigatoriedade de padronização, será aplicado multa por não padronização, juntamente com a multa pela infração cometida.",
    category: "uso",
  },
  {
    code: "20409",
    title: "Inst. de bombas ou dispositivos na rede e/ou ramal predial",
    clauseMulta: "Descrição do fato gerador: Inst.de bombas ou dispositivos na rede e/ou ramal predial.  Dispositivo legal infringido: Artigo 144, inciso VIII da Resolução 019/2019 - ARIS.  Data da constatação:  Protocolo:  Funcionário:  Equipe:  Penalidade prevista: Multa por inst. de bombas ou dispositivos no ramal ou rede de distribuição, conforme Art. 144, inciso VIII.",
    clauseMultaCP: "Descrição do fato gerador: Inst.de bombas ou dispositivos na rede e/ou ramal predial.  Dispositivo legal infringido: Artigo 144, inciso VIII da Resolução 019/2019 - ARIS.  Data da constatação:  Protocolo:  Funcionário:  Equipe:  Penalidade prevista: Multa por inst. de bombas ou dispositivos no ramal ou rede de distribuição, conforme Art. 144, inciso VIII. Além da multa deverá providenciar a padronização obrigatória da ligação de água com inst. de caixa padrão em 90 (noventa) dias úteis, conforme Art. 144, § 3º. Caso usuário não atenda à obrigatoriedade de padronização, será aplicado multa por não padronização, juntamente com a multa pela infração cometida.",
    category: "infraestrutura",
  },
  {
    code: "20410",
    title: "Impedimento voluntário de acesso à ligação de água e esgoto",
    clauseMulta: "Descrição do fato gerador: Impedimento voluntário de acesso a ligação de água e esgoto.  Dispositivo legal infringido: Artigo 144, inciso XII da Resolução 019/2019 - ARIS.  Data da constatação:  Protocolo:  Funcionário:  Equipe:  Penalidade prevista: Multa por impedimento voluntário de acesso a ligação de água e esgoto, conforme Art. 144, inciso XII.",
    clauseMultaCP: "Descrição do fato gerador: Impedimento voluntário de acesso a ligação de água e esgoto.  Dispositivo legal infringido: Artigo 144, inciso XII da Resolução 019/2019 - ARIS.  Data da constatação:  Protocolo:  Funcionário:  Equipe:  Penalidade prevista: Multa por impedimento voluntário de acesso a ligação de água e esgoto, conforme Art. 144, inciso XII. Além da multa deverá providenciar a padronização obrigatória da ligação de água com inst. de caixa padrão em 90 dias úteis, conforme Art. 144, § 3º. Caso usuário não atenda à obrigatoriedade de padronização, será aplicado multa por não padronização, juntamente com a multa pela infração cometida.",
    category: "acesso",
  },
  {
    code: "20411",
    title: "Intervenção no ramal e/ou deslocamento s/consentimento",
    clauseMulta: "Descrição do fato gerador: Intervenção no ramal e/ou deslocamento de ramal/cavalete s/consentimento.  Dispositivo legal infringido: Artigo 144, inciso XXI da Resolução 019/2019 - ARIS.  Data da constatação:  Protocolo:  Funcionário:  Equipe:  Penalidade prevista: Multa por intervenção no ramal e/ou deslocamento de ramal/cavalete s/consentimento, conforme Art. 144, inciso XXI.",
    clauseMultaCP: "Descrição do fato gerador: Intervenção no ramal e/ou deslocamento de ramal/cavalete s/consentimento.  Dispositivo legal infringido: Artigo 144, inciso XXI da Resolução 019/2019 - ARIS.  Data da constatação:  Protocolo:  Funcionário:  Equipe:  Penalidade prevista: Multa por intervenção no ramal e/ou deslocamento de ramal/cavalete s/consentimento, conforme Art. 144, inciso XXI. Além da multa deverá providenciar a padronização obrigatória da ligação de água com inst. de caixa padrão em 90 dias úteis, conforme Art. 144, § 3º. Caso usuário não atenda à obrigatoriedade de padronização, será aplicado multa por não padronização, juntamente com a multa pela infração cometida.",
    category: "infraestrutura",
  },
  {
    code: "20412",
    title: "Utilização indevida do hidrante instalado no imóvel",
    clauseMulta: "Descrição do fato gerador: Utilização indevida do hidrante instalado no imóvel.  Dispositivo legal infringido: Artigo 144, inciso XVI da Resolução 019/2019 - ARIS.  Data da constatação:  Protocolo:  Funcionário:  Equipe:  Penalidade prevista: Multa por utilização indevida do hidrante instalado no imóvel, conforme Art. 144, inciso XVI.",
    clauseMultaCP: "Descrição do fato gerador: Utilização indevida do hidrante instalado no imóvel.  Dispositivo legal infringido: Artigo 144, inciso XVI da Resolução 019/2019 - ARIS.  Data da constatação:  Protocolo:  Funcionário:  Equipe:  Penalidade prevista: Multa por utilização indevida do hidrante instalado no imóvel, conforme Art. 144, inciso XVI. Além da multa deverá providenciar a padronização obrigatória da ligação de água com inst. de caixa padrão em 90 (noventa) dias úteis, conforme Art. 144, § 3º. Caso usuário não atenda à obrigatoriedade de padronização, será aplicado multa por não padronização, juntamente com a multa pela infração cometida.",
    category: "uso",
  },
  {
    code: "20413",
    title: "Instalação de aparelhos supressores de ar",
    clauseMulta: "Descrição do fato gerador: Instalação de aparelhos supressores de ar.  Dispositivo legal infringido: Artigo 144, inciso XIX da Resolução 019/2019 - ARIS.  Data da constatação:  Protocolo:  Funcionário:  Equipe:  Penalidade prevista: Multa por instalação de aparelhos supressores de ar, conforme Art. 144, inciso XIX.",
    clauseMultaCP: "Descrição do fato gerador: Instalação de aparelhos supressores de ar.  Dispositivo legal infringido: Artigo 144, inciso XIX da Resolução 019/2019 - ARIS.  Data da constatação:  Protocolo:  Funcionário:  Equipe:  Penalidade prevista: Multa por instalação de aparelhos supressores de ar, conforme Art. 144, inciso XIX. Além da multa deverá providenciar a padronização obrigatória da ligação de água com inst. de caixa padrão em 90 (noventa) dias úteis, conforme Art. 144, § 3º. Caso usuário não atenda à obrigatoriedade de padronização, será aplicado multa por não padronização, juntamente com a multa pela infração cometida.",
    category: "infraestrutura",
  },
  {
    code: "20414",
    title: "Derivação não autorizada antes do hidrômetro (by-pass)",
    clauseMulta: "Descrição do fato gerador: Derivação não autorizada antes do hidrômetro (by-pass).  Dispositivo legal infringido: Artigo 144, inciso V da Resolução 019/2019 - ARIS.  Data da constatação:  Protocolo:  Funcionário:  Equipe:  Penalidade prevista: Multa por derivação não autorizada antes do hidrômetro (by-pass), conforme Art. 144, inciso V.",
    clauseMultaCP: "Descrição do fato gerador: Derivação não autorizada antes do hidrômetro (by-pass).  Dispositivo legal infringido: Artigo 144, inciso V da Resolução 019/2019 - ARIS.  Data da constatação:  Protocolo:  Funcionário:  Equipe:  Penalidade prevista: Multa por derivação não autorizada antes do hidrômetro (by-pass), conforme Art. 144, inciso V. Além da multa deverá providenciar a padronização obrigatória da ligação de água com inst. de caixa padrão em 90 (noventa) dias úteis, conforme Art. 144, § 3º. Caso usuário não atenda à obrigatoriedade de padronização, será aplicado multa por não padronização, juntamente com a multa pela infração cometida.",
    category: "fraude",
  },
  {
    code: "20415",
    title: "Ausência de caixa de proteção do cavalete e hidrômetro",
    clauseMulta: "Descrição do fato gerador: Ausência de caixa de proteção do cavalete e hidrômetro.  Dispositivo legal infringido: Artigo 144, inciso XVIII da Resolução 019/2019 - ARIS.  Data da constatação:  Protocolo:  Funcionário:  Equipe:  Penalidade prevista: Multa por ausência de caixa de proteção do cavalete e hidrômetro, conforme Art. 144, inciso XVIII.",
    clauseMultaCP: "Descrição do fato gerador: Não atendimento aos padrões técnicos de padronização da ligação de água, estabelecido pelo Prestador de Serviços.  Dispositivo legal infringido: Artigo 5º, § 4º, e do art. 25-A, inciso XV, da Resolução Normativa ARIS nº 19/2019, e alterações introduzidas pela Resolução Normativa nº 55/2026.  Data da constatação:  Protocolo:  Funcionário:  Equipe:  Penalidade prevista: Multa por ausência de caixa de proteção do cavalete e hidrômetro, conforme Art. 144, inciso XVIII. Deverá providenciar a padronização obrigatória da ligação de água com instalação de caixa padrão em 90 dias úteis, conforme Art. 144, § 3º. Caso o usuário não atenda à obrigatoriedade de padronização, será aplicada multa por não padronização.",
    category: "infraestrutura",
  },
  {
    code: "20416",
    title: "Violação do corte cavalete",
    clauseMulta: "Descrição do fato gerador: Violação do corte cavalete.  Dispositivo legal infringido: Artigo 144, inciso X da Resolução 019/2019 - ARIS.  Data da constatação:  Protocolo:  Funcionário:  Equipe:  Penalidade prevista: Multa por violação do corte cavalete, conforme Art. 144, inciso X.",
    clauseMultaCP: "Descrição do fato gerador: Violação do corte cavalete.  Dispositivo legal infringido: Artigo 144, inciso X da Resolução 019/2019 - ARIS.  Data da constatação:  Protocolo:  Funcionário:  Equipe:  Penalidade prevista: Multa por violação do corte cavalete, conforme Art. 144, inciso X. Além da multa deverá providenciar a padronização obrigatória da ligação de água com inst. de caixa padrão em 90 (noventa) dias úteis, conforme Art. 144, § 3º. Caso usuário não atenda à obrigatoriedade de padronização, será aplicado multa por não padronização, juntamente com a multa pela infração cometida.",
    category: "fraude",
  },
  {
    code: "20417",
    title: "Impedimento involuntário de acesso à ligação de água e esgoto",
    clauseMulta: "Descrição do fato gerador: Impedimento involuntário de acesso a ligação de água e esgoto.  Dispositivo legal infringido: Artigo 144, inciso XII da Resolução 019/2019 - ARIS.  Data da constatação:  Protocolo:  Funcionário:  Equipe:  Penalidade prevista: Multa por impedimento involuntário de acesso a ligação de água e esgoto, conforme Art. 144, inciso XII.",
    clauseMultaCP: "Descrição do fato gerador: Impedimento involuntário de acesso a ligação de água e esgoto.  Dispositivo legal infringido: Artigo 144, inciso XII da Resolução 019/2019 - ARIS.  Data da constatação:  Protocolo:  Funcionário:  Equipe:  Penalidade prevista: Multa por impedimento involuntário de acesso a ligação de água e esgoto, conforme Art. 144, inciso XII; e obrigatoriedade de padronizar a ligação de água em 90 (noventa) dias úteis conforme Art. 144, § 3º. Entretanto, caso usuário padronize a ligação de água em 90 dias úteis, as multas não serão aplicadas. Caso usuário não atenda à obrigatoriedade de padronização, será aplicado multa por não padronização, juntamente com a multa pela infração cometida.",
    category: "acesso",
  },
  {
    code: "20418",
    title: "Violação do lacre da porta caixa ou cubículo de proteção do hidrômetro",
    clauseMulta: "Descrição do fato gerador: Violação do lacre da porta caixa ou cubículo de proteção do hidrômetro.  Dispositivo legal infringido: Artigo 144, inciso XIV da Resolução 019/2019 - ARIS.  Data da constatação:  Protocolo:  Funcionário:  Equipe:  Penalidade prevista: Multa por violação do lacre da porta caixa ou cubículo de proteção do hidrômetro, conforme Art. 144, inciso XV.",
    clauseMultaCP: "Descrição do fato gerador: Violação do lacre da porta caixa ou cubículo de proteção do hidrômetro.  Dispositivo legal infringido: Artigo 144, inciso XIV da Resolução 019/2019 - ARIS.  Data da constatação:  Protocolo:  Funcionário:  Equipe:  Penalidade prevista: Multa por violação do lacre da porta caixa ou cubículo de proteção do hidrômetro, conforme Art. 144, inciso XV.",
    category: "fraude",
  },
  {
    code: "20011",
    title: "Falta de acesso para execução de serviços",
    category: "acesso",
    clauseMulta: "Descrição do fato gerador: Impedimento involuntário de acesso a ligação de água para execução de serviços.  Dispositivo legal infringido: Artigo 144, inciso XII da Resolução 019/2019 - ARIS.  Data da constatação:  Protocolo:  Funcionário:  Equipe:  Penalidade prevista: Multa por impedimento involuntário de acesso a ligação de água e esgoto, conforme Art. 144, inciso XII.",
    clauseMultaCP: "Descrição do fato gerador: Impedimento involuntário de acesso a ligação de água para execução de serviços.  Dispositivo legal infringido: Artigo 144, inciso XII da Resolução 019/2019 - ARIS.  Data da constatação:  Protocolo:  Funcionário:  Equipe:  Penalidade prevista: Multa por impedimento involuntário de acesso a ligação de água e esgoto, conforme Art. 144, inciso XII; e obrigatoriedade de padronizar a ligação de água em 90 (noventa) dias úteis conforme Art. 144, § 3º. Entretanto, caso o usuário padronize a ligação de água em 90 dias úteis, as multas não serão aplicadas. Caso o usuário não atenda à obrigatoriedade de padronização, será aplicada multa por não padronização, juntamente com a multa pela infração cometida."
  },
  {
    code: "20012",
    title: "Falta de acesso para leitura",
    category: "acesso",
    clauseMulta: "Descrição do fato gerador: Impedimento involuntário de acesso a ligação de água para leitura.\nDispositivo legal infringido: Artigo 144, inciso XII da Resolução 019/2019 - ARIS.\nMeses sem acesso: [MESES_SEM_ACESSO]\nFuncionário: \nEquipe: \nPenalidade prevista: Multa por impedimento involuntário de acesso a ligação de água e esgoto, conforme Art. 144, inciso XII.",
    clauseMultaCP: "Descrição do fato gerador: Impedimento involuntário de acesso a ligação de água para leitura.\nDispositivo legal infringido: Artigo 144, inciso XII da Resolução 019/2019 - ARIS.\nMeses sem acesso: [MESES_SEM_ACESSO]\nFuncionário: \nEquipe: \nPenalidade prevista: Multa por impedimento involuntário de acesso a ligação de água e esgoto, conforme Art. 144, inciso XII; e obrigatoriedade de padronizar a ligação de água em 90 (noventa) dias úteis conforme Art. 144, § 3º.\nCaso o usuário padronize a ligação de água no prazo, as multas não serão aplicadas. Caso não atenda à obrigatoriedade, será aplicada multa por não padronização, juntamente com a multa pela infração cometida."
  },
  {
    code: "20013",
    title: "Notificação para Atualização Cadastral",
    clauseMulta: "NOTIFICAÇÃO PARA ATUALIZAÇÃO CADASTRAL  Prezado(a) cliente,  Conforme Comunicado Extra emitido junto à sua fatura, para atualização cadastral, identificamos que seu cadastro ainda não foi atualizado.  Em razão das mudanças decorrentes da Reforma Tributária (Emenda Constitucional nº 132/2023 e Lei Complementar nº 214), a correta identificação do cliente tornou-se obrigatória.  Conforme disposto no art. 48, inciso VI, da Norma de Referência ANA nº 11/2024, cabe ao titular do serviço público de saneamento básico estabelecer a responsabilidade dos usuários quanto à atualização cadastral, sendo dever do próprio usuário manter suas informações atualizadas junto ao Prestador de Serviços.  Notificamos V.Sa. para que no prazo de 15 dias úteis, a partir do recebimento desta notificação, providencie a atualização cadastral junto ao Prestador de Serviços.",
    clauseMultaCP: "NOTIFICAÇÃO PARA ATUALIZAÇÃO CADASTRAL  Prezado(a) cliente,  Conforme Comunicado Extra emitido junto à sua fatura, para atualização cadastral, identificamos que seu cadastro ainda não foi atualizado.  Em razão das mudanças decorrentes da Reforma Tributária (Emenda Constitucional nº 132/2023 e Lei Complementar nº 214), a correta identificação do cliente tornou-se obrigatória.  Conforme disposto no art. 48, inciso VI, da Norma de Referência ANA nº 11/2024, cabe ao titular do serviço público de saneamento básico estabelecer a responsabilidade dos usuários quanto à atualização cadastral, sendo dever do próprio usuário manter suas informações atualizadas junto ao Prestador de Serviços.  Notificamos V.Sa. para que no prazo de 15 dias úteis, a partir do recebimento desta notificação, providencie a atualização cadastral junto ao Prestador de Serviços.",
    category: "cadastral",
  },
  {
    code: "20419",
    title: "Recusa voluntária de atualização de dados cadastrais",
    clauseMulta: "Descrição do fato gerador: Recusa/Inércia em atualizar o cadastro da unidade.  Dispositivo legal infringido: Artigo 144, inciso XXVI da Resolução 19/2019, alterada pela Resolução 55/2026 – ARIS.  Data da constatação:  Protocolo:  Funcionário:  Equipe:  Penalidade prevista: Multa por recusa voluntária de atualização de dados cadastrais, conforme ART. 144, inciso XXVI.",
    clauseMultaCP: "Descrição do fato gerador: Recusa/Inércia em atualizar o cadastro da unidade.  Dispositivo legal infringido: Artigo 144, inciso XXVI da Resolução 19/2019, alterada pela Resolução 55/2026 – ARIS.  Data da constatação:  Protocolo:  Funcionário:  Equipe:  Penalidade prevista: Multa por recusa voluntária de atualização de dados cadastrais, conforme ART. 144, inciso XXVI. Além da multa, deverá providenciar a padronização obrigatória da ligação de água com instalação de caixa padrão em 90 (noventa) dias úteis, conforme Art. 144, § 3º. Caso o usuário não atenda à obrigatoriedade de padronização, será aplicada multa por não padronização, juntamente com a multa pela infração cometida.",
    category: "cadastral",
  },
];