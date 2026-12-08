// src/middlewares/limiteApi.js
const crypto = require("crypto");
const { rateLimit, ipKeyGenerator } = require("express-rate-limit");
const { PROXIES_CONFIAVEIS } = require("../config/proxy");

// Limite geral das rotas logadas (PA-31). Fica antes do requireAuth, que consulta o banco
// a cada requisição, e evita que alguém dispare requisições sem parar (banco, Word/PDF, Gemini).
// A contagem é por sessão (pelo token de login), e não por IP, para que o escritório da CAJ,
// onde todos saem com o mesmo IP, não divida um único limite. Requisições sem token contam por IP.
// O limite é folgado para não atrapalhar quem gera notificações em lote.
// Como no login, a contagem fica na memória de cada instância na Vercel (limite aproximado).
const JANELA_MINUTOS = 5;
const MAX_REQUISICOES = 300;

const chaveDaRequisicao = (req) => {
  const [scheme, token] = String(req.headers.authorization || "").split(" ");
  if (scheme === "Bearer" && token) {
    // Guarda só um resumo do token, nunca o token em si.
    return `sessao:${crypto.createHash("sha256").update(token).digest("hex").slice(0, 32)}`;
  }
  return `ip:${ipKeyGenerator(req.ip)}`;
};

const limiteApi = rateLimit({
  windowMs: JANELA_MINUTOS * 60 * 1000,
  limit: MAX_REQUISICOES,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  keyGenerator: chaveDaRequisicao,
  // Mesmo motivo do limiteLogin: sem proxy confiável, o X-Forwarded-For é ignorado de propósito.
  validate: { xForwardedForHeader: PROXIES_CONFIAVEIS > 0 },
  handler: (req, res) => {
    const resetTime = req.rateLimit && req.rateLimit.resetTime;
    const minutos = resetTime
      ? Math.max(1, Math.ceil((resetTime.getTime() - Date.now()) / 60000))
      : JANELA_MINUTOS;
    res.status(429).json({
      detail: `Muitas requisições em pouco tempo. Aguarde ${minutos} ${minutos === 1 ? "minuto" : "minutos"} e tente de novo.`,
    });
  },
});

module.exports = { limiteApi, JANELA_MINUTOS, MAX_REQUISICOES };
