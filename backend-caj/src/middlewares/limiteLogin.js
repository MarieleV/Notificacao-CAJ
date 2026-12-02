// src/middlewares/limiteLogin.js
const { rateLimit } = require("express-rate-limit");

// Limite de tentativas de login por IP (PA-28): impede testar senhas sem parar.
// Só as tentativas que falham contam; quem acerta a senha não é bloqueado.
// Na Vercel, cada instância da função conta separadamente (a contagem fica na memória),
// então o limite é aproximado. Para um limite exato, a contagem teria de ficar no banco.
const JANELA_MINUTOS = 15;
const MAX_TENTATIVAS_ERRADAS = 10;

const limiteLogin = rateLimit({
  windowMs: JANELA_MINUTOS * 60 * 1000,
  limit: MAX_TENTATIVAS_ERRADAS,
  skipSuccessfulRequests: true,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  // Fora da Vercel o X-Forwarded-For é ignorado de propósito (trust proxy desligado, src/index.js);
  // sem isto, a biblioteca escreve um aviso no console quando alguém manda esse cabeçalho.
  validate: { xForwardedForHeader: Boolean(process.env.VERCEL) },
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
