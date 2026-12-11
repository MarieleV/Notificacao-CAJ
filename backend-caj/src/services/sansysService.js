// src/services/sansysService.js
// Dados do Sansys que substituem as planilhas. Só busca e padroniza os campos; as regras de prazo
// e de padronização continuam no front-end (useControleAnalises), as mesmas usadas com as planilhas.
const sansys = require("../db/sansys");

const USE_PLANILHAS = "Enquanto isso, use as planilhas.";

/** Erro com status HTTP e mensagem própria para o usuário. */
class SansysError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

const ERROS_DE_REDE = new Set([
  "ECONNREFUSED", "ECONNRESET", "ETIMEDOUT", "ENOTFOUND", "EAI_AGAIN", "EHOSTUNREACH", "ENETUNREACH", "EPIPE",
]);

/** Traduz a falha do banco. O detalhe técnico vai só para o log, nunca para o navegador. */
function traduzirErro(erro) {
  if (erro instanceof SansysError) return erro;
  const code = String(erro.code || "");
  console.error("Falha na consulta ao Sansys:", code, erro.message);

  if (code === "57014" || /query read timeout/i.test(erro.message)) {
    return new SansysError(504, `O Sansys demorou demais para responder. Tente de novo em alguns minutos. ${USE_PLANILHAS}`);
  }
  // 40001: a réplica cancelou a leitura para aplicar uma atualização do banco principal.
  if (code === "40001") {
    return new SansysError(503, "O Sansys interrompeu a consulta para se atualizar. Tente de novo.");
  }
  // 28xxx: login recusado; 3D000: banco inexistente; 42501: sem permissão.
  if (code.startsWith("28") || code === "3D000" || code === "42501") {
    return new SansysError(503, `O Sansys recusou o acesso do sistema. Avise o administrador. ${USE_PLANILHAS}`);
  }
  // 08xxx, 53xxx e 57Pxx: conexão perdida, servidor cheio ou desligando.
  if (ERROS_DE_REDE.has(code) || /^(08|53|57P)/.test(code) || /timeout|connection terminated/i.test(erro.message)) {
    return new SansysError(503, `Não foi possível conectar ao Sansys. ${USE_PLANILHAS}`);
  }
  return new SansysError(500, `A consulta ao Sansys falhou. Avise o administrador. ${USE_PLANILHAS}`);
}

async function consultar(acao) {
  if (!sansys.configurado()) {
    throw new SansysError(503, "A consulta ao Sansys não está configurada neste servidor. Use as planilhas.");
  }
  try {
    return await sansys.emLeitura(acao);
  } catch (erro) {
    throw traduzirErro(erro);
  }
}

const texto = (valor) => (valor === null || valor === undefined ? "" : String(valor).trim());

/** "2026-11-05 14:30:00" → "05/11/2026", o formato que as telas esperam. */
function formatarData(valor) {
  const partes = texto(valor).match(/^(\d{4})-(\d{2})-(\d{2})/);
  return partes ? `${partes[3]}/${partes[2]}/${partes[1]}` : "";
}

const formatarCep = (valor) => texto(valor).replace(/^(\d{5})(\d{3})$/, "$1-$2");

/** Aceita só AAAA-MM-DD de um dia que existe e que não está no futuro. */
function validarDesde(valor) {
  const data = /^\d{4}-\d{2}-\d{2}$/.test(String(valor || "")) ? new Date(`${valor}T00:00:00Z`) : null;
  if (!data || Number.isNaN(data.getTime()) || data.toISOString().slice(0, 10) !== valor || data.getTime() > Date.now()) {
    throw new SansysError(400, "Informe uma data inicial válida para as padronizações.");
  }
  return valor;
}

/** Os três conjuntos usados em Análises Pendentes, lidos na mesma transação. */
async function buscarAnalises(desde) {
  const data_inicio = validarDesde(desde);
  return consultar(async (client) => {
    const analises = await sansys.executar(client, "analisesEmAberto");
    const emAndamento = await sansys.executar(client, "padronizacoesEmAndamento", { data_inicio });
    const executadas = await sansys.executar(client, "padronizacoesExecutadas", { data_inicio });
    return {
      analises: analises.map((linha) => ({
        dataSolicitacao: formatarData(linha.data_solicitacao),
        codigo: texto(linha.codigo),
        matricula: texto(linha.matricula),
        funcionario: texto(linha.funcionario_equipe),
        situacao: texto(linha.situacao),
      })),
      emAndamento: emAndamento.map((linha) => ({
        matricula: texto(linha.matricula),
        situacao: texto(linha.situacao),
      })),
      executadas: executadas.map((linha) => ({
        matricula: texto(linha.matricula),
        codigoEncerramento: texto(linha.codigo_encerramento),
        situacao: texto(linha.situacao),
      })),
    };
  });
}

/**
 * Cliente de uma matrícula. O dígito é obrigatório e conferido com o do Sansys, para que um erro
 * de digitação não traga os dados de outra pessoa para a notificação.
 */
async function buscarCliente(matricula) {
  const partes = texto(matricula).match(/^(\d{1,9})-(\d)$/);
  if (!partes) throw new SansysError(400, "Informe a matrícula com o dígito, por exemplo 1298382-9.");

  const linhas = await consultar((client) =>
    sansys.executar(client, "clientePorMatricula", { matricula: partes[1] })
  );
  const encontrados = linhas.filter((linha) => texto(linha.matricula) === `${Number(partes[1])}-${partes[2]}`);
  if (encontrados.length === 0) {
    throw new SansysError(404, `A matrícula "${partes[0]}" não foi encontrada no Sansys.`);
  }

  const linha = encontrados[0];
  return {
    cliente: {
      nomeCliente: texto(linha.morador),
      logradouro: texto(linha.endereco),
      bairro: texto(linha.bairro),
      cep: formatarCep(linha.cep),
      localizacao: texto(linha.localizacao),
      categoriaTarifa: texto(linha.atividade_economica),
      numeroHidrometro: texto(linha.numero_hidrometro),
    },
    // Mais de uma linha = mais de um morador ou hidrômetro ativo: a tela pede conferência.
    totalCadastros: encontrados.length,
  };
}

module.exports = { SansysError, configurado: sansys.configurado, buscarAnalises, buscarCliente };
