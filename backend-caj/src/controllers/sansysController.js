// src/controllers/sansysController.js
const sansysService = require("../services/sansysService");

const tratarErro = (res, error) => {
  if (error instanceof sansysService.SansysError) {
    return res.status(error.status).json({ detail: error.message });
  }
  console.error("Erro no Sansys:", error.message);
  res.status(500).json({ detail: "Erro interno ao consultar o Sansys." });
};

// Só diz se as variáveis foram preenchidas, sem abrir conexão. As telas usam para mostrar o botão.
const status = (req, res) => {
  res.json({ configurado: sansysService.configurado() });
};

const analises = async (req, res) => {
  try {
    res.json(await sansysService.buscarAnalises(req.query.desde));
  } catch (error) {
    tratarErro(res, error);
  }
};

const cliente = async (req, res) => {
  try {
    res.json(await sansysService.buscarCliente(req.params.matricula));
  } catch (error) {
    tratarErro(res, error);
  }
};

module.exports = { status, analises, cliente };
