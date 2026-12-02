require("dotenv").config({ quiet: true });
const express = require("express");
const cors = require("cors");
const routes = require("./routes/indexRoutes");

const app = express();

// Na Vercel a API fica atrás do proxy da própria Vercel, que informa o IP real do usuário
// no cabeçalho X-Forwarded-For. Confiar nesse único proxy faz o req.ip ser o IP do usuário,
// usado no limite de tentativas de login (PA-28). Fora da Vercel o cabeçalho é ignorado,
// para que ninguém consiga trocar de IP só mudando o cabeçalho.
app.set("trust proxy", process.env.VERCEL ? 1 : false);

// CORS: só o front-end publicado e o ambiente local podem chamar a API pelo navegador (PA-14).
// Para trocar a lista, defina CORS_ORIGINS com as URLs separadas por vírgula.
const ORIGENS_PADRAO = ["https://notificacao-caj-7ncb.vercel.app", "http://localhost:5173"];
const origensPermitidas = (process.env.CORS_ORIGINS || "")
  .split(",")
  .map((origem) => origem.trim().replace(/\/+$/, ""))
  .filter(Boolean);

app.use(cors({
  origin: origensPermitidas.length > 0 ? origensPermitidas : ORIGENS_PADRAO,
  methods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
  allowedHeaders: ["Content-Type", "Authorization"]
}));

app.use(express.json());
// Pluga todas as rotas (O /api indica que todas as rotas em indexRoutes terão esse prefixo)
app.use("/api", routes);

// Inicialização do Servidor
if (require.main === module) {
  const PORT = process.env.PORT || 3000;
  app.listen(PORT, () => {
    console.log(`Motor de Notificações rodando na porta ${PORT}`);
  });
}

module.exports = app;