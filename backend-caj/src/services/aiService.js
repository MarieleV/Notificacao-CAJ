// src/services/aiService.js
const { GoogleGenerativeAI } = require("@google/generative-ai");

// Modelos do Gemini, na ordem em que são tentados. Os dois podem ser trocados
// por variável de ambiente, sem mudar o código (o Google aposenta modelos antigos).
//  - GEMINI_MODEL: o principal.
//  - GEMINI_MODEL_RESERVA: usado quando o principal está sobrecarregado (503) ou sem cota (429).
//    O gemini-3.8-flash devolve 503 com frequência para chaves gratuitas; o Flash-Lite é menos
//    disputado e tem cota gratuita maior.
const MODELO_PRINCIPAL = String(process.env.GEMINI_MODEL || "").trim() || "gemini-3.8-flash";
const MODELO_RESERVA = String(process.env.GEMINI_MODEL_RESERVA || "").trim() || "gemini-3.5-flash-lite";
const MODELOS = [...new Set([MODELO_PRINCIPAL, MODELO_RESERVA])];

const statusDoErro = (err) => {
  const status = Number(err?.status);
  if (status) return status;
  const m = String(err?.message || "").match(/\[(\d{3})\b/);
  return m ? Number(m[1]) : null;
};

// 500/503: servidor do Google sobrecarregado ou com falha passageira — vale esperar e repetir.
const ehSobrecarga = (err) => [500, 503].includes(statusDoErro(err));
// 429: cota da chave esgotada para aquele modelo — repetir no mesmo modelo não adianta.
const ehCotaEsgotada = (err) => statusDoErro(err) === 429;

const ESPERA_MS = 1500;
const esperar = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Tenta cada modelo da lista. Em cada um: se der sobrecarga, espera e tenta mais uma vez;
 * se der cota esgotada (ou a sobrecarga continuar), passa para o próximo modelo.
 * Outros erros (chave inválida, modelo inexistente etc.) são lançados na hora.
 */
async function gerarComModelos(genAI, prompt) {
  let ultimoErro;
  for (const nome of MODELOS) {
    const model = genAI.getGenerativeModel({ model: nome, generationConfig: { temperature: 0.1 } });
    for (let tentativa = 1; tentativa <= 2; tentativa++) {
      try {
        return await model.generateContent(prompt);
      } catch (err) {
        ultimoErro = err;
        if (!ehSobrecarga(err) && !ehCotaEsgotada(err)) throw err;
        console.warn(`[aiService] ${nome} indisponível (${statusDoErro(err)}, tentativa ${tentativa}).`);
        if (ehCotaEsgotada(err) || tentativa === 2) break; // vai para o próximo modelo
        await esperar(ESPERA_MS);
      }
    }
  }
  throw ultimoErro;
}

const LABELS = [
  "Descrição do fato gerador",
  "Dispositivo legal infringido",
  "Data da constatação",
  "Protocolo",
  "Meses sem acesso",
  "Funcionário",
  "Equipe",
  "Penalidade prevista",
];
const RE_LABELS = new RegExp(`(${LABELS.join("|")})\\s*:`, "gi");
const norm = (s) => String(s || "").replace(/\s+/g, " ").trim();

const isSemProtocolo = (p) => !p || /^n[ãa]o se aplica$/i.test(String(p).trim());

// Divide uma cláusula em { rotulo: valor } independente de usar \n ou espaços duplos
const parseClausula = (texto) => {
  const str = String(texto);
  const campos = {};
  const matches = [...str.matchAll(RE_LABELS)];
  matches.forEach((m, i) => {
    const inicio = m.index + m[0].length;
    const fim = i + 1 < matches.length ? matches[i + 1].index : str.length;
    campos[m[1].toLowerCase()] = str.slice(inicio, fim).trim();
  });
  return campos;
};

// Texto livre = modelo sem os rótulos de infração (hoje, só a carta do 20013, Notificação
// para Atualização Cadastral). Não passa pela IA: sai exatamente como no modelo (PA-18).
const ehTextoLivre = (campos) => !campos["descrição do fato gerador"] && !campos["penalidade prevista"];

// Nos modelos, os parágrafos da carta são separados por dois ou mais espaços.
const formatarTextoLivre = (texto) =>
  String(texto)
    .split(/\s{2,}|\r?\n/)
    .map((p) => p.trim())
    .filter(Boolean)
    .join("\n");

const preencherCampo = (texto, rotulo, valor) =>
  texto.replace(
    new RegExp(`(${rotulo}:)[ \\t]*(?=\\r?\\n|$)`, "im"),
    (_, r) => `${r} ${valor}`
  );

const generateNotificationText = async (apiKey, baseTexts, metadata = {}, erroChave = null) => {
  const textos = Array.isArray(baseTexts) ? baseTexts.filter(Boolean) : [];
  if (textos.length === 0) throw new Error("Nenhum texto base recebido.");

  const funcionario = metadata.funcionario || "Não informado";
  const equipe = metadata.equipe || "Não informada";

  const parsed = textos.map(parseClausula);
  const mesesLinha =
    parsed.map((p) => p["meses sem acesso"]).find((v) => v && v.trim()) || "";
  const temMeses = Boolean(mesesLinha);

  // ── CASO 1: apenas 20012 → sem IA, texto exato do modelo ─────────────────
  if (textos.length === 1 && temMeses) {
    let texto = textos[0];
    texto = preencherCampo(texto, "Funcionário", funcionario);
    texto = preencherCampo(texto, "Equipe", equipe);
    return texto.trim();
  }

  // Cabeçalho fixo montado pelo código (a IA não toca nesses campos)
  const linhasFixas = [
    `Data da constatação: ${metadata.dataConstatacao || "Não informada"}`,
  ];
  if (!isSemProtocolo(metadata.protocolo)) {
    linhasFixas.push(`Protocolo: ${String(metadata.protocolo).trim()}`);
  }
  if (temMeses) linhasFixas.push(`Meses sem acesso: ${norm(mesesLinha)}`);
  linhasFixas.push(`Funcionário: ${funcionario}`, `Equipe: ${equipe}`);

  // Cartas (texto livre) saem inteiras, sem IA; só as infrações no formato padrão vão para a IA.
  const cartas = textos.filter((_, i) => ehTextoLivre(parsed[i])).map(formatarTextoLivre);
  const infracoesPadrao = parsed.filter((p) => !ehTextoLivre(p));

  // ── CASO 2: só cartas (20013 sozinho) → sem IA, carta + identificação ────
  if (infracoesPadrao.length === 0) {
    return [...cartas, linhasFixas.join("\n")].join("\n\n");
  }

  // ── CASO 3: demais códigos e combinações (inclui 20012 + outros) ─────────
  // Se houver carta junto (20013 + outros), ela vem depois das infrações consolidadas.
  const comCartas = (texto) => [texto, ...cartas].join("\n\n");

  // Chave do Gemini do próprio usuário, lida do banco (cifrada) pelo controller.
  const apiKeyLimpa = String(apiKey || "").trim();
  if (!apiKeyLimpa) {
    if (erroChave) throw erroChave;
    const erro = new Error("Cadastre sua chave do Gemini em “Minha chave do Gemini”, no rodapé da barra lateral.");
    erro.status = 400;
    throw erro;
  }

  const genAI = new GoogleGenerativeAI(apiKeyLimpa);

  // Entrega à IA só o conteúdo jurídico de cada infração
  const infracoes = infracoesPadrao
    .map((p, i) => {
      const ehAcessoLeitura = Boolean(p["meses sem acesso"]);
      const cabecalho = `INFRAÇÃO ${i + 1}${
        ehAcessoLeitura ? " (falta de acesso para leitura)" : ""
      }`;
      return [
        cabecalho,
        `Descrição: ${norm(p["descrição do fato gerador"])}`,
        `Dispositivo legal: ${norm(p["dispositivo legal infringido"])}`,
        `Penalidade: ${norm(p["penalidade prevista"])}`,
      ].join("\n");
    })
    .join("\n\n");

  const multiplas = infracoesPadrao.length > 1;

  const prompt = `
Você é o assistente jurídico do sistema. Consolide ${
    multiplas ? "as infrações abaixo em UMA ÚNICA notificação coesa" : "a infração abaixo"
  }, devolvendo EXATAMENTE as 3 linhas pedidas, sem mais nada.

SAÍDA (3 linhas, nesta ordem, cada uma começando com o rótulo):
Descrição do fato gerador: ...
Dispositivo legal infringido: ...
Penalidade prevista: ...

REGRAS:
- Responda apenas com essas 3 linhas. Sem saudação, markdown, asteriscos ou comentários.
- Mantenha espaços normais entre todas as palavras.
- Descrição do fato gerador: una os fatos em uma frase fluida (ex.: "A e B", "A, B e C"), sem repetir termos comuns.
- Dispositivo legal infringido: liste todos os artigos/incisos, sem repetir a norma, e termine com a norma uma só vez (ex.: "Artigo 144, inciso XII e Artigo 144, inciso I da Resolução 019/2019 - ARIS.").
- Penalidade prevista: mencione a multa de CADA infração, com seu respectivo artigo. Se houver obrigação de padronização (90 dias úteis, Art. 144, § 3º) ou condição de isenção de multa, escreva-a UMA ÚNICA vez no final, sem duplicar.
- Não omita nenhuma obrigação, prazo ou condição presente nas penalidades originais, e não invente nada novo.

INFRAÇÕES:
${infracoes}
`.trim();

  let corpo;
  try {
    const result = await gerarComModelos(genAI, prompt);
    corpo = result.response.text().replace(/[*#`]/g, "").trim();
  } catch (err) {
    console.error("[aiService] Erro Gemini:", err.message);
    if (ehCotaEsgotada(err)) {
      const erro = new Error(
        "A cota gratuita da sua chave do Gemini acabou por hoje. Tente de novo amanhã ou use uma chave com faturamento ativado no Google AI Studio."
      );
      erro.status = 429;
      throw erro;
    }
    if (ehSobrecarga(err)) {
      const erro = new Error(
        "O Gemini está sobrecarregado no momento e não respondeu, nem pelo modelo reserva. Aguarde alguns minutos e gere de novo."
      );
      erro.status = 503;
      throw erro;
    }
    throw new Error(`Falha na API do Gemini: ${err.message}`);
  }

  // ── Montagem final: cabeçalho fixo entre dispositivo legal e penalidade ──
  const pegar = (rotulo, proximo) => {
    const re = new RegExp(
      `${rotulo}\\s*:\\s*([\\s\\S]*?)${proximo ? `(?=\\n\\s*${proximo}\\s*:|$)` : "$"}`,
      "i"
    );
    const m = corpo.match(re);
    return m ? m[1].trim() : "";
  };

  const descricao = pegar("Descrição do fato gerador", "Dispositivo legal infringido");
  const dispositivo = pegar("Dispositivo legal infringido", "Penalidade prevista");
  const penalidade = pegar("Penalidade prevista", null);

  // Se a IA fugiu do formato, devolve o texto dela (não perde conteúdo)
  if (!descricao || !dispositivo || !penalidade) return comCartas(corpo);

  return comCartas([
    `Descrição do fato gerador: ${descricao}`,
    `Dispositivo legal infringido: ${dispositivo}`,
    ...linhasFixas,
    `Penalidade prevista: ${penalidade}`,
  ].join("\n"));
};

module.exports = { generateNotificationText };