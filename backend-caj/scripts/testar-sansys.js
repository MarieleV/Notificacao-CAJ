// Testa a conexão com a réplica do Sansys e as quatro consultas, passo a passo.
// Uso: npm run testar-sansys -- [matrícula com dígito] [data inicial AAAA-MM-DD]
// Mostra só contagens e tempos, nunca dados de clientes, para o resultado poder ser enviado à TI.
require("dotenv").config({ quiet: true });
const sansys = require("../src/db/sansys");

const ok = (mensagem) => console.log(`  OK     ${mensagem}`);
const aviso = (mensagem) => console.log(`  AVISO  ${mensagem}`);
const falha = (mensagem) => {
  console.log(`  FALHA  ${mensagem}`);
  process.exitCode = 1;
};
const descrever = (erro) => [erro.code, erro.message].filter(Boolean).join(" ");

async function testarConexao() {
  console.log("\n1. Conexão");
  const info = await sansys.emLeitura(async (client) => {
    const { rows } = await client.query(`
      SELECT current_setting('server_version') AS versao,
             pg_is_in_recovery() AS replica,
             current_setting('search_path') AS schemas,
             (SELECT rolsuper FROM pg_roles WHERE rolname = current_user) AS superusuario,
             (SELECT count(*)::int FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
               WHERE c.relkind IN ('r', 'p') AND n.nspname NOT IN ('pg_catalog', 'information_schema')
                 AND n.nspname NOT LIKE 'pg\\_%'
                 AND has_table_privilege(c.oid, 'INSERT, UPDATE, DELETE, TRUNCATE')) AS tabelas_com_escrita`);
    return rows[0];
  });
  ok(`conectado (PostgreSQL ${info.versao}; schemas: ${info.schemas})`);
  if (info.replica) ok("o servidor é uma réplica");
  else aviso("este servidor NÃO é uma réplica em espera. Confirme com a TI se é o endereço certo.");
  if (info.superusuario || info.tabelas_com_escrita > 0) {
    aviso(`o usuário tem permissão de escrita em ${info.tabelas_com_escrita} tabela(s). Peça à TI um usuário só de leitura.`);
  } else {
    ok("o usuário é somente leitura");
  }
}

async function testarConsulta(nome, valores, conferir) {
  const inicio = Date.now();
  try {
    const linhas = await sansys.emLeitura((client) => sansys.executar(client, nome, valores));
    const resumo = `${nome}: ${linhas.length} linha(s) em ${((Date.now() - inicio) / 1000).toFixed(1)} s`;
    if (linhas.length === 0) aviso(`${resumo}. Confira se era esperado.`);
    else ok(resumo);
    if (conferir) conferir(linhas);
  } catch (erro) {
    falha(`${nome}: ${descrever(erro)}`);
    if (erro.code === "42P01") console.log("         Tabela não encontrada: confira o SANSYS_SCHEMA com a TI.");
  }
}

function conferirAnalises(linhas) {
  const semData = linhas.filter((l) => !/^\d{4}-\d{2}-\d{2}/.test(String(l.data_solicitacao))).length;
  const semMatricula = linhas.filter((l) => !/^\d+-\d$/.test(String(l.matricula).trim())).length;
  const semResponsavel = linhas.filter((l) => !String(l.funcionario_equipe || "").trim()).length;
  if (semData) aviso(`${semData} análise(s) com data em formato inesperado`);
  if (semMatricula) aviso(`${semMatricula} análise(s) com matrícula fora do formato 123456-7`);
  if (semResponsavel) aviso(`${semResponsavel} análise(s) sem funcionário ou equipe`);
}

async function main() {
  const [matricula, desdeInformado] = process.argv.slice(2);
  const umAnoAtras = new Date();
  umAnoAtras.setFullYear(umAnoAtras.getFullYear() - 1);
  const desde = desdeInformado || umAnoAtras.toISOString().slice(0, 10);

  const faltando = sansys.variaveisFaltando();
  if (faltando.length > 0) return falha(`preencha no .env: ${faltando.join(", ")}`);

  try {
    await testarConexao();
  } catch (erro) {
    return falha(descrever(erro));
  }

  console.log(`\n2. Consultas (padronizações desde ${desde})`);
  await testarConsulta("analisesEmAberto", {}, conferirAnalises);
  await testarConsulta("padronizacoesEmAndamento", { data_inicio: desde });
  await testarConsulta("padronizacoesExecutadas", { data_inicio: desde });
  if (matricula) {
    await testarConsulta("clientePorMatricula", { matricula: matricula.split("-")[0] }, (linhas) => {
      if (linhas.length > 1) aviso("a matrícula tem mais de um morador ou hidrômetro ativo");
      if (linhas.length > 0 && !linhas[0].endereco) aviso("o endereço veio vazio");
    });
  } else {
    aviso("clientePorMatricula não foi testada: informe uma matrícula, por exemplo 123456-7");
  }
}

main()
  .catch((erro) => falha(descrever(erro)))
  .finally(async () => {
    await sansys.encerrar();
    console.log(process.exitCode ? "\nTerminou com falhas.\n" : "\nTerminou sem falhas.\n");
  });
