# Guia: como o sistema lê as planilhas do Sansys e como isso vira consulta ao banco

*Para quem vai continuar a integração com a réplica do Sansys. Escrito em dezembro/2026.*

> Este arquivo está num repositório público. Não registre aqui endereços, usuários, senhas nem nomes de tabelas do Sansys.

## Resumo

- Atualmente as planilhas são lidas **no navegador**, não no servidor. Nenhuma linha delas é gravada no banco do sistema.
- **A troca para o banco já está programada e testada com dados fictícios.** Existem quatro consultas SQL, uma por planilha. O back-end entrega o resultado no mesmo formato que a tela já espera, e as regras de prazo e de padronização continuam as mesmas.
- **O trabalho que falta** é rodar as consultas na réplica real, comparar com as planilhas do mesmo dia e ajustar o SQL, mantendo os nomes das colunas devolvidas (seção 4).

## 1. Caminho dos dados

**Hoje, com planilhas:**

```
Sansys ──(usuário exporta)──► planilha .xlsx/.csv ──(upload na tela)──► navegador lê as colunas ──► regras ──► tabela na tela
```

**Com o banco:**

```
Réplica do Sansys ──► back-end (consulta SQL) ──► API devolve JSON ──► navegador recebe as mesmas colunas da planilha ──► mesmas regras ──► tabela na tela
```

No caso das Análises Pendentes, o navegador **renomeia** os campos da API para os nomes das colunas da planilha e chama a mesma função que processa as planilhas (`cruzarDados`, em `front-end/src/hooks/useControleAnalises.ts`). Por isso, se a planilha e o banco trouxerem os mesmos valores, o resultado na tela é idêntico.

## 2. Como a leitura das planilhas funciona

A biblioteca `xlsx` (SheetJS) lê a **primeira aba** do arquivo e transforma cada linha num objeto cujas chaves são os **títulos das colunas** (a primeira linha da planilha). Aceita `.xlsx`, `.xls` e `.csv`. As colunas são achadas **pelo nome**, não pela posição; a ordem delas na planilha não importa.

### 2.1. Análises Pendentes (`front-end/src/hooks/useControleAnalises.ts`)

O usuário carrega três planilhas e clica em **Processar e analisar prazos**. As planilhas são lidas com `raw: false`: o sistema recebe cada célula **como texto**, do jeito que aparece no Excel.

#### Planilha OP00002: as análises (obrigatória)

Cada linha é uma análise em aberto, e cada linha vira uma linha da tabela da tela.

| Dado | Coluna lida (a primeira que existir) | O que o sistema faz com o valor |
| --- | --- | --- |
| Data de abertura | `Data de Solicitação`, `Data de Abertura` ou `Data` | Pega o texto antes do primeiro espaço (descarta a hora). **Precisa estar em `DD/MM/AAAA`**; em outro formato, a análise fica como “Data inválida” |
| Código do serviço | `Serviço Solicitado`, `Código` ou `Serviço` | Pega o texto antes do primeiro `-` e o primeiro “pedaço” dele: `427 - Análise...` vira `427` |
| Matrícula | `Matrícula` ou `Matricula` | Usa o texto como está, no formato `123456-7`. É a chave que liga as três planilhas |
| Responsável | `Funcionário / Equipe` | Tira o número do começo: `12-Fulana` vira `Fulana` |
| Situação da OS | `Situação` ou `Situacao` | Só exibe e filtra; vazio vira `—` |

**Linhas descartadas:** as de códigos que a tela não acompanha. Só entram 426, 427, 1010, 3769, 20000, 20001, 20002 e 20003.

#### Planilha 989 Status Cliente: padronizações em andamento (opcional)

| Dado | Coluna lida | O que o sistema faz |
| --- | --- | --- |
| Matrícula | `MATRICULA`, `Matrícula` ou `Matricula` | Liga com a OP00002 |
| Situação | `SITUACAO_SERVICO`, `Situação` ou `Situacao` | Só considera a linha se o texto **contiver** `pendente`, `programado` ou `para reprogramar` (sem diferenciar maiúsculas) |

Se a matrícula aparece em várias linhas, vale a **primeira** linha com uma dessas três situações.

#### Planilha 344v3setor: padronizações executadas (opcional)

Na tela ela aparece como “344v3setor”; no código, como `989_CAJ`.

| Dado | Coluna lida | O que o sistema faz |
| --- | --- | --- |
| Matrícula | `MATRICULA`, `Matrícula` ou `Matricula` | Liga com a OP00002 |
| Situação | `SITUACAO`, `Situação` ou `Situacao` | Procura o texto `encerrado - executado` |
| Código de encerramento | `CODIGO_ENCERRAMENTO_OS` | Pega o texto antes do primeiro espaço e tira os pontos: `14.201 - Padronização` vira `14201` |

Só contam as linhas cujo código de encerramento está entre estes **19**:
14201, 14203, 14211, 14213, 14231, 14233, 14254, 14261, 14271, 14601, 14603, 14604, 14605, 14631, 14633, 14654, 14901, 14903 e 14931.

Se a matrícula aparece em várias linhas válidas, a situação “encerrado - executado” tem preferência.

#### Regras aplicadas depois de juntar as três

- **Decorridos:** dias entre a data de abertura e hoje. O dia da abertura é o dia 0. Para 426, 427, 1010 e 3769, só dias úteis; para 20000 a 20003, dias corridos, contando sábados, domingos e feriados.
- **Atraso:** passando do prazo do código, a situação é **Vencida**; senão, **No Prazo**. O sistema calcula, não é preciso trazer do banco:

  | Código | Prazo | Atraso |
  | --- | --- | --- |
  | 426 | 90 dias úteis | (decorridos − 90) + 1 |
  | 427 | 15 dias úteis | (decorridos − 15) + 1 |
  | 1010 e 3769 | 1 dia útil | (decorridos − 1) + 1 |
  | 20000 a 20003 | 15 dias corridos | decorridos − 15 |

- **Padronizada:** sim, se a matrícula tem uma situação válida na 989 **ou** está “encerrado - executado” com código aprovado na 344.

### 2.2. Base de Dados do Cliente (relatório 075)

Carregada na tela **Redigir Notificação** (`front-end/src/hooks/useRedatorNotificacao.ts`) e usada também no Retorno de Defesa e na Tabela de Multas. Fica guardada no navegador por até 7 dias.

As colunas são achadas por **parte do nome** (expressão regular, sem diferenciar maiúsculas); vale a primeira coluna que combinar:

| Dado | Coluna cujo nome contém | Vai para no documento |
| --- | --- | --- |
| Matrícula | `matrícula`, `matricula` ou `mat` | Chave da busca: precisa ser **igual** ao texto digitado, por exemplo `123456-7` |
| Nome | `morador`, `cliente`, `nome` ou `proprietario` | Nome do cliente no Auto de Infração |
| Endereço | `endereço`, `logradouro`, `rua` ou `avenida` | Endereço |
| Bairro | `bairro` | Bairro |
| CEP | `cep` | CEP |
| Localização | `localização` | Localização |
| Categoria | `ativ...econômica`, `categoria` ou `tarifa` | Categoria |
| Hidrômetro | `número...hidrômetro`, `hidrometro` ou `medidor` | Nº do hidrômetro |

Linhas sem matrícula são descartadas. Campos que faltarem saem no documento como marcadores, por exemplo `{NOME_CLIENTE_MORADOR}`.

## 3. O que já está pronto para o banco

| Planilha | Consulta SQL | Rota da API | Onde o navegador usa |
| --- | --- | --- | --- |
| OP00002 | `analises-em-aberto.sql` | `GET /api/sansys/analises?desde=AAAA-MM-DD` (as três consultas de uma vez) | Botão **Buscar do Sansys** em Análises Pendentes |
| 989 Status Cliente | `padronizacoes-em-andamento.sql` | (mesma rota) | (mesmo botão) |
| 344v3setor | `padronizacoes-executadas.sql` | (mesma rota) | (mesmo botão) |
| Base de Dados do Cliente (075) | `cliente-por-matricula.sql` | `GET /api/sansys/clientes/123456-7` | Botão **Buscar** da matrícula |

- **As consultas** ficam em `backend-caj/src/db/sansys/` e existem **só na branch `feature/consultas-sansys` do Gitea**. Ela não pode ir para o GitHub, que é público.
- **A conexão** (`backend-caj/src/db/sansys.js`) é separada da do banco de usuários, só de leitura, com no máximo 3 conexões e 30 segundos por consulta. As configurações ficam nas variáveis `SANSYS_*` do `.env` (modelo em `backend-caj/.env.example`). Sem elas, as telas continuam só com as planilhas.
- **O serviço** (`backend-caj/src/services/sansysService.js`) converte as datas para `DD/MM/AAAA`, confere o dígito da matrícula e traduz as falhas do banco em mensagens para o usuário.
- **As planilhas continuam funcionando** como alternativa. A tela mostra de onde veio a tabela (“Planilhas” ou “Sansys”) e a hora.

## 4. Contrato entre o SQL e o código

Pode mudar o SQL à vontade (tabelas, junções, filtros), desde que cada consulta **continue devolvendo colunas com estes nomes** e use os mesmos parâmetros. A lista oficial está em `CONSULTAS`, no `backend-caj/src/db/sansys.js`. Se faltar uma coluna, a API avisa qual.

| Consulta | Parâmetros | Colunas obrigatórias | Equivalente na planilha |
| --- | --- | --- | --- |
| `analises-em-aberto.sql` | nenhum | `data_solicitacao` | Data de Solicitação |
| | | `codigo` | Serviço Solicitado (só o número) |
| | | `matricula` | Matrícula (`123456-7`) |
| | | `funcionario_equipe` | Funcionário / Equipe (só o nome) |
| | | `situacao` | Situação |
| | | `protocolo` | (não existe na planilha; reservada para uso futuro) |
| `padronizacoes-em-andamento.sql` | `:data_inicio` | `matricula`, `codigo`, `situacao` | MATRICULA, (código), SITUACAO_SERVICO |
| `padronizacoes-executadas.sql` | `:data_inicio` | `matricula`, `codigo_encerramento`, `situacao` | MATRICULA, CODIGO_ENCERRAMENTO_OS, SITUACAO |
| `cliente-por-matricula.sql` | `:matricula` (só o número, sem o dígito) | `matricula`, `morador`, `endereco`, `bairro`, `cep`, `localizacao`, `atividade_economica`, `numero_hidrometro` | Colunas da seção 2.2 |

Os parâmetros são escritos `:nome`, como no DBeaver, para a mesma consulta poder ser testada lá; o back-end os troca por `$1`, `$2` e envia os valores separados do SQL.

## 5. Cuidados ao comparar planilha × banco

| Ponto | Por que importa |
| --- | --- |
| **Formato da matrícula** | Tem de sair como `123456-7`, igual à planilha, nas quatro consultas. Se uma consulta devolver `0123456-7` ou `1234567`, as análises não se ligam às padronizações e a busca não acha o cliente |
| **Texto das situações** | As regras procuram os textos `pendente`, `programado`, `para reprogramar` e `encerrado - executado`. Se o banco escrever diferente da planilha, nada é marcado como padronizado |
| **Datas** | O banco devolve data e hora; o back-end já converte para `DD/MM/AAAA` no fuso de Brasília. Se aparecer “Data inválida”, a coluna de data veio vazia ou num tipo inesperado |
| **Código do serviço** | Basta o número (`427`). Na planilha vinha `427 - descrição`; o sistema aceita os dois |
| **Responsável** | Na planilha vinha `12-Fulana`; do banco, só o nome. Se o nome vier diferente (abreviado, em maiúsculas), o filtro por responsável e o trabalho em lote mudam |
| **Linhas repetidas** | Uma análise deve aparecer uma vez. Se uma ordem tiver duas programações e a consulta gerar duas linhas, a análise aparece duplicada. Hoje a consulta usa a última programação (pendente de confirmação) |
| **Data inicial das padronizações** | No botão, o usuário escolhe “Padronizações desde” (padrão: um ano atrás). Para comparar, use a mesma data inicial usada para extrair a 989 e a 344 |
| **Mais de um morador ou hidrômetro** | Se a consulta do cliente devolver mais de uma linha, a tela usa a primeira e pede conferência |

## 6. Como testar

O passo a passo completo está na seção 19.3 da `documentacao-tecnica.md`. Em resumo:

1. Na branch `feature/consultas-sansys`, preencher as variáveis `SANSYS_*` em `backend-caj/.env`.
2. Em `backend-caj`, rodar `npm run testar-sansys -- 123456-7 2026-01-01`. O script testa a conexão, diz se o usuário é só de leitura, roda as quatro consultas e mostra contagens e tempos, sem dados de clientes.
3. Subir o back-end e o front-end (seção 16 da documentação) e, em Análises Pendentes, processar as planilhas do dia e depois clicar em **Buscar do Sansys**. Os indicadores e a tabela devem ser iguais.
4. Buscar algumas matrículas e comparar com a planilha do cliente.

## 7. Onde está cada coisa

| O quê | Arquivo |
| --- | --- |
| Leitura das três planilhas, regras e botão do Sansys | `front-end/src/hooks/useControleAnalises.ts` |
| Leitura da Base de Dados do Cliente | `front-end/src/hooks/useRedatorNotificacao.ts` (`handleFileUpload`) |
| Busca por matrícula (Sansys, com a planilha como reserva) | `front-end/src/hooks/useBuscaCliente.ts` |
| Chamadas da API do Sansys no navegador | `front-end/src/services/sansys.ts` |
| Leitura das datas (`DD/MM/AAAA`) | `front-end/src/utils/dates.ts` |
| Conexão com a réplica e contrato das consultas | `backend-caj/src/db/sansys.js` |
| Conversões e mensagens de erro | `backend-caj/src/services/sansysService.js` |
| Rotas | `backend-caj/src/routes/indexRoutes.js` |
| Teste de conexão e consultas | `backend-caj/scripts/testar-sansys.js` |
| Consultas SQL | `backend-caj/src/db/sansys/*.sql` (só na branch `feature/consultas-sansys`) |
