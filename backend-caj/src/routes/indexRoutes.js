const express = require("express");
const router = express.Router();

// Importação dos Controllers
const aiController = require("../controllers/aiController");
const documentController = require("../controllers/documentController");
const authController = require("../controllers/authController");
const userController = require("../controllers/userController");
const funcionarioController = require("../controllers/funcionarioController");
const sansysController = require("../controllers/sansysController");
const { requireAuth, requireAdmin } = require("../middlewares/authMiddleware");
const { limiteLogin } = require("../middlewares/limiteLogin");
const { limiteApi } = require("../middlewares/limiteApi");

// Rotas públicas de autenticação (com limite de tentativas erradas por IP + usuário, PA-28 e PA-31)
router.post("/auth/login", limiteLogin, authController.login);

// Daqui para baixo, todas as rotas exigem token JWT válido. O limite geral vem antes do
// requireAuth, que consulta o banco a cada requisição (PA-31).
router.use(limiteApi);
router.use(requireAuth);

router.get("/auth/me", authController.me);
router.put("/auth/senha", authController.trocarSenha);

// Chave do Gemini do próprio usuário (guardada cifrada no banco)
router.get("/auth/gemini", authController.geminiStatus);
router.put("/auth/gemini", authController.salvarGemini);
router.delete("/auth/gemini", authController.removerGemini);

// Gestão de usuários (somente admin)
router.get("/usuarios", requireAdmin, userController.list);
router.post("/usuarios", requireAdmin, userController.create);
router.put("/usuarios/:id", requireAdmin, userController.update);
router.put("/usuarios/:id/senha", requireAdmin, userController.resetSenha);
router.delete("/usuarios/:id", requireAdmin, userController.remove);

// Funcionários (buscas do Redator e da Ouvidoria; só para usuários logados)
router.get("/funcionarios", funcionarioController.list);

// Dados do Sansys, só para leitura (substituem as planilhas quando o servidor está configurado)
router.get("/sansys/status", sansysController.status);
router.get("/sansys/analises", sansysController.analises);
router.get("/sansys/clientes/:matricula", sansysController.cliente);

// Rotas da IA
router.post("/gerar", aiController.generateNotification);

// Rotas de Documentos
router.post("/exportar_parecer_word", documentController.exportParecerWord);
router.post("/exportar_parecer_pdf", documentController.exportParecerPdf);
router.post("/exportar_word", documentController.exportInfracaoWord);
router.post("/exportar_pdf", documentController.exportInfracaoPdf);

module.exports = router;
