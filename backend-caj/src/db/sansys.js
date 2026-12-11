// src/db/sansys.js
// Conexão com a réplica do banco do Sansys (PostgreSQL da CAJ), separada do banco de usuários
// (pool.js) e só para leitura. Sem as variáveis SANSYS_*, o sistema funciona só com as planilhas.
//
// ATENÇÃO: os arquivos .sql ficam em src/db/sansys/ e mostram a estrutura do banco da empresa.
// Eles existem só no repositório interno (Gitea) e não podem ir para um repositório público.
const fs = require("fs");
const path = require("path");
const { Pool, types: tiposPadrao } = require("pg");

const PASTA_SQL = path.join(__dirname, "sansys");
const TIMEOUT_PADRAO_MS = 30000;
const VARIAVEIS_OBRIGATORIAS = ["SANSYS_HOST", "SANSYS_DATABASE", "SANSYS_USER", "SANSYS_PASSWORD"];

// Contrato entre os arquivos .sql e o resto do código: parâmetros (:nome no SQL) e colunas devolvidas.
// Se a TI pedir mudança numa consulta, basta manter esses nomes.
const CONSULTAS = {
  analisesEmAberto: {
    arquivo: "analises-em-aberto.sql",
    parametros: [],
    colunas: ["data_solicitacao", "protocolo", "codigo", "matricula", "funcionario_equipe", "situacao"],
  },
  padronizacoesEmAndamento: {
    arquivo: "padronizacoes-em-andamento.sql",
    parametros: ["data_inicio"],
    colunas: ["matricula", "codigo", "situacao"],
  },
  padronizacoesExecutadas: {
    arquivo: "padronizacoes-executadas.sql",
    parametros: ["data_inicio"],
    colunas: ["matricula", "codigo_encerramento", "situacao"],
  },
  clientePorMatricula: {
    arquivo: "cliente-por-matricula.sql",
    parametros: ["matricula"],
    colunas: ["matricula", "morador", "endereco", "bairro", "cep", "localizacao", "atividade_economica", "numero_hidrometro"],
  },
};

const ler = (nome) => String(process.env[nome] || "").trim();

function variaveisFaltando() {
  return VARIAVEIS_OBRIGATORIAS.filter((nome) => !ler(nome));
}

function configurado() {
  return variaveisFaltando().length === 0;
}

function numeroPositivo(nome, padrao) {
  const valor = ler(nome);
  if (!valor) return padrao;
  if (!/^[1-9]\d*$/.test(valor)) throw new Error(`${nome} deve ser um número inteiro maior que zero.`);
  return Number(valor);
}

function configurarSsl() {
  const valor = ler("SANSYS_SSL").toLowerCase();
  if (valor && valor !== "true" && valor !== "false") throw new Error("SANSYS_SSL deve ser true ou false.");
  return valor === "true" ? { rejectUnauthorized: false } : false;
}

// Devolve datas como texto ("2026-11-05 14:30:00"), sem passar pelo Date do JavaScript, que
// poderia mudar o dia conforme o fuso do servidor. 1082 = date, 1114 = timestamp, 1184 = timestamptz.
const TIPOS_DE_DATA = new Set([1082, 1114, 1184]);
const types = {
  getTypeParser: (oid, formato) => (TIPOS_DE_DATA.has(oid) ? (valor) => valor : tiposPadrao.getTypeParser(oid, formato)),
};

let pool;

function getPool() {
  if (!pool) {
    const faltando = variaveisFaltando();
    if (faltando.length > 0) throw new Error(`Faltam variáveis do Sansys: ${faltando.join(", ")}.`);
    pool = new Pool({
      host: ler("SANSYS_HOST"),
      port: numeroPositivo("SANSYS_PORT", 5432),
      database: ler("SANSYS_DATABASE"),
      user: ler("SANSYS_USER"),
      password: process.env.SANSYS_PASSWORD,
      ssl: configurarSsl(),
      application_name: "notificacao-caj", // para a TI identificar estas conexões
      max: 3,
      connectionTimeoutMillis: 5000,
      idleTimeoutMillis: 30000,
      // Se a rede cair no meio, desiste pouco depois do limite que o próprio banco aplica.
      query_timeout: numeroPositivo("SANSYS_TIMEOUT_MS", TIMEOUT_PADRAO_MS) + 5000,
      types,
    });
    // Sem estes avisos, uma queda da réplica derrubaria a API inteira.
    pool.on("error", (erro) => console.error("Conexão ociosa com o Sansys caiu:", erro.message));
    pool.on("connect", (client) => client.on("error", () => {}));
  }
  return pool;
}

/** Lê o .sql e troca os parâmetros :nome (formato do DBeaver) por $1, $2... (formato do pg). */
function carregarSql({ arquivo, parametros }) {
  let sql;
  try {
    sql = fs.readFileSync(path.join(PASTA_SQL, arquivo), "utf8");
  } catch (erro) {
    if (erro.code !== "ENOENT") throw erro;
    throw Object.assign(new Error(`Consulta ${arquivo} não encontrada em src/db/sansys.`), { code: "SQL_AUSENTE" });
  }
  parametros.forEach((nome, i) => {
    // (?<!:) preserva as conversões de tipo do Postgres, como ::date.
    sql = sql.replace(new RegExp(`(?<!:):${nome}\\b`, "g"), `$${i + 1}`);
  });
  return sql;
}

/**
 * Executa `acao(client)` numa transação somente leitura, com limite de tempo por consulta.
 * As configurações valem só dentro da transação, e por isso funcionam também atrás de um PgBouncer.
 */
async function emLeitura(acao) {
  const timeout = numeroPositivo("SANSYS_TIMEOUT_MS", TIMEOUT_PADRAO_MS);
  const client = await getPool().connect();
  try {
    await client.query("BEGIN TRANSACTION READ ONLY");
    await client.query(
      `SELECT set_config('statement_timeout', $1, true), set_config('TimeZone', 'America/Sao_Paulo', true),
              set_config('DateStyle', 'ISO, DMY', true)`,
      [String(timeout)]
    );
    if (ler("SANSYS_SCHEMA")) {
      await client.query("SELECT set_config('search_path', $1, true)", [ler("SANSYS_SCHEMA")]);
    }
    const resultado = await acao(client);
    await client.query("COMMIT");
    client.release();
    return resultado;
  } catch (erro) {
    client.release(true); // fecha a conexão: ela pode ter ficado com a consulta pela metade
    throw erro;
  }
}

/** Executa uma das CONSULTAS com os valores informados e devolve as linhas. */
async function executar(client, nome, valores = {}) {
  const consulta = CONSULTAS[nome];
  const { rows, fields } = await client.query(
    carregarSql(consulta),
    consulta.parametros.map((parametro) => valores[parametro])
  );
  const devolvidas = new Set(fields.map((campo) => campo.name));
  const ausentes = consulta.colunas.filter((coluna) => !devolvidas.has(coluna));
  if (ausentes.length > 0) {
    throw new Error(`${consulta.arquivo} não devolveu as colunas: ${ausentes.join(", ")}.`);
  }
  return rows;
}

async function encerrar() {
  if (pool) await pool.end();
  pool = undefined;
}

module.exports = { configurado, variaveisFaltando, emLeitura, executar, encerrar };
