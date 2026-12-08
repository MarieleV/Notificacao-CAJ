// src/middlewares/limiteLogin.js
const { rateLimit, ipKeyGenerator } = require("express-rate-limit");
const { PROXIES_CONFIAVEIS } = require("../config/proxy");

// Limite de tentativas de login (PA-28, ajustado no PA-31): impede testar senhas sem parar.
// Só as tentativas que falham contam; quem acerta a senha não é bloqueado.
// A contagem é por IP + usuário: no escritório da CAJ todos saem para a internet com o
// mesmo IP, e contar só por IP faria os erros de uma pessoa bloquearem o login de todas.
// Na Vercel, cada instância da função conta separadamente (a contagem fica na memória),
// então o limite é aproximado. Para um limite exato, a contagem teria de ficar no banco.
const JANELA_MINUTOS = 15;
const MAX_TENTATIVAS_ERRADAS = 10;

// Mesmo formato em que o login é guardado (userService): sem espaços nas pontas e em minúsculas.
const usuarioDaRequisicao = (req) =>
  String((req.body && req.body.usuario) || "").trim().toLowerCase().slice(0, 50);

const limiteLogin = rateLimit({
  windowMs: JANELA_MINUTOS * 60 * 1000,
  limit: MAX_TENTATIVAS_ERRADAS,
  skipSuccessfulRequests: true,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  keyGenerator: (req) => `${ipKeyGenerator(req.ip)}|${usuarioDaRequisicao(req)}`,
  // Sem proxy confiável, o X-Forwarded-For é ignorado de propósito (config/proxy.js);
  // sem isto, a biblioteca escreve um aviso no console quando alguém manda esse cabeçalho.
  validate: { xForwardedForHeader: PROXIES_CONFIAVEIS > 0 },
  handler: (req, res) => {
    const resetTime = req.rateLimit && req.rateLimit.resetTime;
    const minutos = resetTime
      ? Math.max(1, Math.ceil((resetTime.getTime() - Date.now()) / 60000))
      : JANELA_MINUTOS;
    res.status(429).json({
      detail: `Muitas tentativas de login sem sucesso. Aguarde ${minutos} ${minutos === 1 ? "minuto" : "minutos"} e tente de novo.`,
    });
  },
});

module.exports = { limiteLogin, JANELA_MINUTOS, MAX_TENTATIVAS_ERRADAS };
