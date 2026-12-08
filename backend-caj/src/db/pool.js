// src/db/pool.js
const { Pool } = require("pg");

let pool;

/**
 * SSL da conexão. DATABASE_SSL=false desliga (banco em contêiner, na rede interna do Docker) e
 * DATABASE_SSL=true liga. Sem a variável, só fica desligado para o banco local.
 */
function configurarSsl(connectionString) {
  const valor = String(process.env.DATABASE_SSL || "").trim().toLowerCase();
  if (valor && valor !== "true" && valor !== "false") {
    throw new Error("DATABASE_SSL deve ser true ou false.");
  }
  const usarSsl = valor ? valor === "true" : !/localhost|127\.0\.0\.1/.test(connectionString);
  return usarSsl ? { rejectUnauthorized: false } : false;
}

/**
 * Pool de conexões com o Postgres dos usuários (Supabase ou contêiner).
 * Use a connection string do "Transaction pooler" (porta 6543) em ambiente serverless (Vercel).
 */
function getPool() {
  if (!pool) {
    const connectionString = process.env.DATABASE_URL;
    if (!connectionString) {
      throw new Error("DATABASE_URL não configurada.");
    }
    pool = new Pool({
      connectionString,
      ssl: configurarSsl(connectionString),
      max: 3,
    });
  }
  return pool;
}

function query(text, params) {
  return getPool().query(text, params);
}

module.exports = { getPool, query };
