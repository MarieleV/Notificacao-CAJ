# Documentação Técnica: Sistema de Gestão e Notificações CAJ

*Repositório Notificacao-CAJ · Companhia Águas de Joinville · elaborada a partir da análise do código-fonte (outubro/2026) e atualizada em dezembro/2026*

## 1. Visão geral

O **Notificacao-CAJ** é uma plataforma web usada pelos setores de Fiscalização, Atendimento, Notificação e Ouvidoria da Companhia Águas de Joinville (CAJ) para reduzir o trabalho manual na redação de documentos regulatórios. As regras de negócio seguem a Resolução ARIS nº 019/2019 (Art. 144 e Art. 69) e a Instrução Normativa CAJ nº 83/2025, que permite rever multas quando o cliente padroniza a ligação de água.

O sistema:

- Redige notificações extrajudiciais (Autos de Infração) com apoio do Google Gemini e exporta em Word e PDF;
- Gera pareceres de Ouvidoria (recursos) e respostas de defesa a partir de templates e de uma árvore de decisão;
- Cruza planilhas extraídas do sistema comercial (Sansys) para controlar análises vencidas e identificar casos já padronizados;
- Calcula diferenças de faturamento de água e esgoto e gera os laudos de apuração.

### 1.1. Módulos (telas)

| Módulo | Rota | Finalidade |
| --- | --- | --- |
| Redigir Notificação | `/` | Seleciona códigos de infração, busca dados do cliente, gera o texto com IA e exporta o Auto de Infração |
| Retorno de Defesa | `/resposta-defesa` | Preenche um template de resposta a defesa prévia e exporta o parecer |
| Tabela de Multas | `/multas` | Calculadora de diferenças de faturamento (água e esgoto) e emissão de laudos |
| Análises Pendentes | `/controle-analises` | Cruza três planilhas e mostra prazos vencidos e casos padronizados |
| Ouvidoria e Recursos | `/ouvidoria` | Árvore de decisão que gera o parecer de recurso, com guia de tratativas no Sansys |
| Usuários (só administradores) | `/usuarios` | Cadastro de usuários, perfis, ativação e redefinição de senha |

Todas as telas exigem login (`/login`). Usuário e senha ficam no banco do back-end (seção 5.6).

### 1.2. Ambientes e licença

- Front-end publicado na Vercel: `https://notificacao-caj-7ncb.vercel.app`
- API publicada na Vercel: `https://notificacao-caj.vercel.app/api`
- Licença: BSD 3-Clause. Status: em desenvolvimento.

> **Como ler este documento.** Os problemas e riscos identificados na análise estão reunidos na seção 17, numerados como PA-01, PA-02 etc. Eles são citados ao longo do texto.

## 2. Arquitetura

O projeto é um monorepo com duas aplicações independentes, que podem ser publicadas separadamente.

- **Front-end** (`/front-end`): SPA em React + TypeScript. Concentra a interface, a leitura de planilhas, os cálculos do dia a dia e a montagem da maior parte dos textos.
- **Back-end** (`/backend-caj`): API REST em Node.js (Express 5, CommonJS), executada como função serverless na Vercel. Faz o que não convém fazer no navegador: autenticar usuários, chamar a IA e desenhar os arquivos Word e PDF. O único dado guardado no servidor é a tabela de usuários, num Postgres do Supabase. Quando configurado, também lê a réplica do banco do Sansys, sem gravar nada (seção 5.8).

```
Navegador (SPA React)  ──fetch / JSON + JWT──►  API Express (Vercel)  ──►  Google Gemini (gemini-3.8-flash)
  │ sessionStorage · localStorage · IndexedDB          │
  │ planilhas .xlsx lidas no próprio navegador          ├─ Postgres (Supabase): tabela usuarios
                                                        └─ docx e pdfkit ──► arquivo (Blob) ──► download
```

### 2.1. Onde cada dado fica

No servidor fica só a tabela `usuarios` (login, nome, hash da senha, perfil, status e a chave do Gemini de cada usuário, cifrada). Todo o estado de trabalho fica no navegador:

| Armazenamento | Duração | O que guarda |
| --- | --- | --- |
| Memória (RAM) | Até recarregar a página | Planilhas brutas do Controle de Análises; textos temporários da calculadora |
| `sessionStorage` | Enquanto a aba estiver aberta | Formulários das telas, texto gerado, lotes de casos (Redator, Retorno de Defesa e Tabela de Multas) |
| `localStorage` | Até clicar em **Sair** ou 7 dias sem atualização | Estado do Controle de Análises (chave `@ControleAnalises:state`) |
| `localStorage` | Até o token vencer (8h) ou clicar em Sair | Token JWT e dados do usuário logado (`caj_auth_token` e `caj_auth_user`) |
| IndexedDB (`redator-db`) | Até clicar em **Sair** ou 7 dias sem atualização | Base de dados de clientes carregada no Redator |

A seção 9 detalha esse modelo e as regras de privacidade.

### 2.2. Decisões de arquitetura

- **Roteamento por hash** (`createHashRouter`): as URLs têm a forma `/#/multas`, o que dispensa regras de reescrita no servidor de hospedagem.
- **Lógica separada da interface:** cada tela tem um hook dedicado em `hooks/` com estado, regras e ações; o arquivo da tela só renderiza.
- **Back-end sem estado de trabalho:** cada requisição traz tudo de que precisa (token JWT, texto final, dados do cliente). O banco é consultado só para autenticar, gerir usuários e ler a chave do Gemini do usuário logado.
- **Textos montados no front-end:** os pareceres da Ouvidoria e das defesas são templates em TypeScript; a IA só é usada na tela de notificações.

## 3. Stack tecnológico

### 3.1. Front-end

| Item | Uso |
| --- | --- |
| React 18, TypeScript, Vite 6 (6.4.6) | Base da SPA e build |
| React Router 7 | Roteamento (`createHashRouter`, `Outlet`, `NavLink`) |
| Tailwind CSS 4 (4.3.5, plugin do Vite) | Estilização por classes utilitárias |
| Lucide React | Ícones |
| `xlsx` (SheetJS) 0.20.3 | Leitura de planilhas no navegador. Instalado do site do SheetJS, não do npm (seção 15) |
| `fetch` nativo | Comunicação com a API |

### 3.2. Back-end

| Item | Uso |
| --- | --- |
| Node.js + Express 5 + `cors` | Servidor HTTP e CORS |
| `@google/generative-ai` | SDK do Gemini |
| `docx` | Geração de arquivos Word |
| `pdfkit` | Geração de arquivos PDF |
| `pg` | Conexão com o Postgres (Supabase) |
| `jsonwebtoken` e `bcryptjs` | Tokens de acesso (JWT) e hash de senhas |
| `express-rate-limit` | Limites de requisições: tentativas de login por IP + usuário e rotas logadas por sessão |
| `dotenv` | Leitura do `.env` em execução local |
| `crypto` (nativo do Node.js) | Cifra AES-256-GCM da chave do Gemini de cada usuário |
| Vercel (`@vercel/node`, `vercel.json`) | Deploy serverless |

### 3.3. Dependências

O `package.json` do front-end veio de um template do Figma Make. As bibliotecas do template que não eram usadas (Material UI, Emotion, Radix, `react-hook-form`, `date-fns`, `recharts`, `jspdf` etc.) foram removidas junto com a pasta `components/ui`, que era a única que as importava. As datas são tratadas por `utils/dates.ts`, escrito à mão, e os PDFs são gerados no back-end.

## 4. Estrutura do repositório

```
Notificacao-CAJ
├─ docker-compose.yml · .env.example   sobe o sistema completo com Docker (seção 16)
├─ backend-caj
│  ├─ public/logo-docx-vale.jpg        logo usado nos documentos
│  ├─ scripts/criar-admin.js           cria a tabela de usuários e o primeiro admin
│  ├─ scripts/testar-sansys.js         testa a conexão e as consultas do Sansys
│  ├─ src
│  │  ├─ index.js                      entrada do Express
│  │  ├─ config/proxy.js               quantos proxies a API aceita como confiáveis
│  │  ├─ routes/indexRoutes.js         rotas /api/*
│  │  ├─ middlewares/authMiddleware.js requireAuth e requireAdmin
│  │  ├─ middlewares/limiteLogin.js    limite de tentativas de login (PA-28 e PA-31)
│  │  ├─ middlewares/limiteApi.js      limite geral das rotas logadas (PA-31)
│  │  ├─ controllers/                  ai, auth, document, funcionario, sansys, user
│  │  ├─ services/                     ai, auth, document, sansys, user
│  │  ├─ db/                           pool.js (conexão), schema.sql (tabela usuarios) e sansys.js (réplica do Sansys)
│  │  ├─ data/funcionarios.js          lista de funcionários (entregue só a usuários logados)
│  │  └─ utils/                      crypto.js (cifra a chave do Gemini)
│  ├─ .env.example · vercel.json · package.json · Dockerfile · .dockerignore
└─ front-end
   ├─ index.html · vite.config.ts · package.json · .env.example · Dockerfile · .dockerignore · nginx.conf
   ├─ public/logo.resolucao.boa.(png|jpg)
   └─ src
      ├─ main.tsx · App.tsx
      ├─ routes/routes.ts
      ├─ contexts/AuthContext.tsx      sessão do usuário logado
      ├─ pages/                        5 telas de trabalho + Login, GerenciarUsuarios e Pagina404
      ├─ hooks/                        9 hooks (um por tela + useFiltroMatriculaLote, useBuscaCliente, useFuncionarios e useSessionStorage)
      ├─ components/                   Layout, ProtectedRoute, AdminRoute, AlterarSenhaModal, ChaveGeminiModal, shared/, ouvidoria/
      ├─ services/                     api, auth, http, usuarios, funcionarios, sansys, notificacoes, defesas, categorias, ouvidoria
      ├─ utils/                        dates, masks, kvStorage, dadosLocais, controleAnalises, baseCliente
      └─ styles/                       index.css, tailwind.css, theme.css
```

## 5. Back-end (`backend-caj`)

### 5.1. Entrada e rotas

`src/index.js` carrega o `.env` (`dotenv`), cria o app Express, ativa o CORS só para as origens permitidas (`CORS_ORIGINS`, URLs separadas por vírgula; se vazia, o front-end publicado `https://notificacao-caj-7ncb.vercel.app` e o ambiente local `http://localhost:5173`), habilita JSON no corpo e monta as rotas sob `/api`. O servidor só escuta uma porta (padrão 3000) quando o arquivo é executado diretamente; na Vercel o app é exportado como função.

Só `POST /api/auth/login` é pública. As demais rotas passam por `requireAuth`, e as de usuários também por `requireAdmin` (seção 5.6).

| Método e rota | Controller | Usada por |
| --- | --- | --- |
| `POST /api/auth/login` | `authController.login` | Tela de login (pública) |
| `GET /api/auth/me` | `authController.me` | Dados do usuário do token |
| `PUT /api/auth/senha` | `authController.trocarSenha` | Troca da própria senha (barra lateral) |
| `GET /api/funcionarios` | `funcionarioController.list` | Buscas de funcionário do Redator e da Ouvidoria (usuário logado) |
| `GET`, `PUT`, `DELETE /api/auth/gemini` | `authController.geminiStatus`, `salvarGemini` e `removerGemini` | Situação, cadastro e remoção da própria chave do Gemini (barra lateral) |
| `GET`, `POST /api/usuarios` | `userController.list` e `create` | Gestão de Usuários (admin) |
| `PUT`, `DELETE /api/usuarios/:id` | `userController.update` e `remove` | Gestão de Usuários (admin) |
| `PUT /api/usuarios/:id/senha` | `userController.resetSenha` | Gestão de Usuários (admin) |
| `GET /api/sansys/status` | `sansysController.status` | Diz se a conexão com o Sansys está configurada (usuário logado) |
| `GET /api/sansys/analises?desde=AAAA-MM-DD` | `sansysController.analises` | Análises Pendentes |
| `GET /api/sansys/clientes/:matricula` | `sansysController.cliente` | Busca por matrícula do Redator, do Retorno de Defesa e da Tabela de Multas |
| `POST /api/gerar` | `aiController.generateNotification` | Redator de Notificação |
| `POST /api/exportar_word` | `exportInfracaoWord` | Redator de Notificação |
| `POST /api/exportar_pdf` | `exportInfracaoPdf` | Redator de Notificação |
| `POST /api/exportar_parecer_word` | `exportParecerWord` | Ouvidoria e Retorno de Defesa |
| `POST /api/exportar_parecer_pdf` | `exportParecerPdf` | Ouvidoria e Retorno de Defesa |

### 5.2. Controllers

Os controllers só validam a entrada e traduzem o resultado em resposta HTTP. Erros saem como `{ detail: mensagem }` com status 400 (entrada inválida) ou 500 (falha interna).

- `generateNotification`: exige `textos_base` (lista). Repassa `dataConstatacao`, `protocolo`, `funcionario` e `equipe` ao serviço de IA.
- Exportação de parecer: exige `texto_final`; usa `tipoCaso` apenas no nome do arquivo do cabeçalho `Content-Disposition`. Os demais campos enviados pelas telas (`protocolo`, `numeroProcesso`, `decisao` etc.) são ignorados. Por isso as telas de Ouvidoria e de Defesa podem enviar payloads diferentes para as mesmas rotas.
- Exportação de Auto de Infração: exige `texto_final` e repassa o corpo inteiro ao serviço.

### 5.3. Serviço de IA (`aiService.js`)

Usa o modelo definido em `GEMINI_MODEL` (padrão **gemini-3.8-flash**; o `gemini-2.5-flash` deixou de aceitar chaves novas em novembro/2026) com a chave do **próprio usuário logado**. O `aiController` lê a chave cifrada do banco (`userService.getGeminiKey`) e a decifra só no servidor; o navegador não envia a chave na geração. Sem chave cadastrada, a geração responde 400 com “Cadastre sua chave do Gemini em “Minha chave do Gemini”, no rodapé da barra lateral.”. Os casos que não usam IA funcionam mesmo sem a chave: só o código 20012 e só o código 20013.

**Notificação para Atualização Cadastral (20013).** O modelo do 20013 é uma carta, sem fato gerador nem penalidade, e por isso nunca vai para a IA (`ehTextoLivre`). Sozinho, sai a carta exata do modelo, um parágrafo por linha, seguida de uma linha em branco e das linhas Data da constatação, Protocolo, Funcionário e Equipe. Junto com outros códigos, a IA consolida só as outras infrações, e a carta vem depois delas, inteira, separada por uma linha em branco (PA-18).

O prompt instrui o modelo a agir como assistente jurídico e a **consolidar** as infrações selecionadas num formato obrigatório, sem saudações:

1. Descrição do fato gerador
2. Dispositivo legal infringido
3. Data da constatação, Protocolo, Funcionário e Equipe (preenchidos pelo código com os metadados, ou “Não informada/o”)
4. Penalidade prevista

Quando há mais de uma infração, o modelo deve somar as informações nos campos 1, 2 e 4 de forma coesa. A resposta é devolvida como texto simples (`texto_gerado`).

**Modelo reserva e novas tentativas (`gerarComModelos`).** Desde novembro/2026 o `gemini-3.8-flash` devolve 503 (“high demand”) com frequência para chaves gratuitas, que o Google deixa por último quando falta capacidade; a cota gratuita dele também é pequena (cerca de 20 pedidos por dia por chave, segundo relatos de desenvolvedores). Por isso o serviço tenta os modelos em ordem:

1. o principal (`GEMINI_MODEL`, padrão `gemini-3.8-flash`): em 500 ou 503, espera 1,5 s e tenta mais uma vez; em 429 (cota esgotada), passa direto ao reserva;
2. o reserva (`GEMINI_MODEL_RESERVA`, padrão `gemini-3.5-flash-lite`), com a mesma regra.

Se todos falharem, a API responde 429 (“A cota gratuita da sua chave do Gemini acabou por hoje...”) ou 503 (“O Gemini está sobrecarregado no momento...”). Outros erros, como chave inválida ou modelo inexistente, são devolvidos na hora, sem repetir.

### 5.4. Serviço de documentos (`documentService.js`)

Desenha os arquivos do zero, sem templates do Word. Há dois tipos de documento.

**Parecer (Ouvidoria e Defesa)** – `buildParecerWord` e `buildParecerPdf`. Documento simples: o `texto_final` linha a linha, A4, margem de cerca de 2 cm, fonte 11 pt (Arial no Word, Helvetica no PDF), texto justificado.

**Auto de Infração** – `buildInfracaoWord` e `buildInfracaoPdf`. Documento estruturado em quadros:

1. Cabeçalho com logo, “COMPANHIA ÁGUAS DE JOINVILLE”, “AUTO DE INFRAÇÃO - CFC” e data e hora de geração (fuso America/Sao\_Paulo).
2. Quadro de dados do cliente: matrícula, categoria, nº do hidrômetro, cliente, endereço, bairro, localização e CEP.
3. Texto da infração (o `texto_final` revisado), o parágrafo de **Defesa** (prazo de 15 dias úteis, contraditório e ampla defesa) e os **canais de atendimento** (textos fixos no código).
   - Só quando a penalidade é **Multa + Padronização** (campo `padronizacao: true` no corpo da requisição): bloco **Informações para padronização da ligação de água**, como última parte do quadro principal, colado aos canais de atendimento (no Word, uma linha a mais da mesma tabela; um quadro separado empurrava o Word para 2 páginas), com os passos a) a d) (solicitar o deslocamento do cavalete/ramal, adquirir a caixa padrão CAJ, instalar e pedir vistoria, deslocamento pela CAJ após a aprovação) e o aviso **Importante** de não deslocar o cavalete por conta própria. O texto fica nas constantes `PADRONIZACAO_TITULO` e `PADRONIZACAO_ITENS`, as mesmas no Word e no PDF. Com **Apenas Multa**, ou sem o campo, o documento sai sem esse quadro.
4. Quadro do destinatário.
5. **Aviso de Recebimento (AR)** com tentativas, nome legível, documento e data de recebimento.

Campos de cliente não informados saem como marcadores (`{NOME_CLIENTE_MORADOR}`, `{AUTO_INFRACAO}` etc.). No PDF, o objetivo é que o documento e o AR caibam numa folha só: o texto das infrações começa em 9 pt e, se não couber, a fonte é reduzida até 7,5 pt (o `buildInfracaoPdf` monta rascunhos descartáveis e fica com a maior fonte que cabe). Se nem assim couber, o quadro principal continua na página seguinte, com borda em cada página, e os blocos de Defesa, Canais e padronização, o Destinatário e o AR nunca são cortados: se não couberem no resto da página, passam inteiros para a próxima (PA-20).

No Word, o mesmo objetivo de caber numa folha é buscado de outro jeito, porque o Word não permite medir o texto antes de montar o arquivo. O documento é compacto (margens de 1,27 cm em cima e embaixo, logo de 72 px e linhas finas de 4 pt entre os quadros), e a fonte **só do texto da notificação** é escolhida pelo tamanho do texto (`tamanhoFonteInfracaoWord`): 10 pt, 9 pt, 8 pt ou 7,5 pt, conforme um “peso” que soma os caracteres, 60 por parágrafo e 850 quando há o bloco de padronização. As faixas (`FAIXAS_FONTE_WORD`) foram calibradas em dezembro/2026 contando as páginas no próprio Word: sem padronização, cabem numa página textos de até cerca de 3.600 de peso; com padronização, até cerca de 2.400 (umas três vezes uma notificação comum de um código). Acima disso, o Destinatário e o AR passam **inteiros** para a página 2, porque os parágrafos dos dois quadros ficam presos ao seguinte (`keepNext`). Se a calibração ficar defasada (outra versão do Word, textos muito diferentes), os valores a ajustar são `FAIXAS_FONTE_WORD` e `PESO_PADRONIZACAO`.

**Regras de formatação do texto** (compartilhadas por Word e PDF):

- `**texto**` vira negrito.
- Apenas no parecer, ficam inteiras em negrito (função `isFullBoldLine`) as linhas que começam com:
  - um número de dois dígitos seguido de ponto (`01.`, `02.`, `04.` etc.), `OBJETO:` ou `DECISÃO:`;
  - um numeral romano de `I` a `XXXIX` seguido do travessão “–” (`IV – DA DECISÃO ADMINISTRATIVA`);
  - um numeral romano seguido de hífen comum, só quando o resto da linha está todo em maiúsculas (`VI - CONCLUSÃO`). Assim os incisos citados da resolução, que usam hífen e texto normal (`V - Derivação do ramal predial antes do hidrômetro`), não ficam em negrito.
- `[EDIÇÃO PECULIAR]` e `<adicionar fato novo ao processo>` são marcadores de revisão e saem em vermelho (`#FF0000`) no Word, no PDF e na pré-visualização da Ouvidoria. A lista fica em `RED_MARKERS`, repetida no `documentService.js` e no `useProcessoOuvidoria`; as duas precisam ser mantidas iguais.
- Na resposta de defesa, os campos ainda não preenchidos (`R$ XXX,XX`, `XX/XX/XXXX`, `$$$$$$$$$$$`, “indeferida/deferida parcialmente” etc.) também saem em vermelho. Isso só acontece quando a requisição traz `marcar_pendencias: true`, enviado pelo Retorno de Defesa; os pareceres da Ouvidoria não mudam. A regra fica em `PENDENCIAS_REGEX`, repetida no `documentService.js` e em `utils/pendenciasDefesa.ts` (front-end); as duas precisam ser mantidas iguais. No PDF, o parágrafo com campo pendente sai alinhado à esquerda, porque justificado em várias cores fica com espaços desiguais; preenchido, volta a ser justificado.
- No PDF do parecer, o espaço entre um trecho em negrito e o seguinte fica no fim do trecho anterior (`moverEspacoInicial`), porque o PDFKit apara os espaços das pontas ao justificar (PA-67).
- O logo é lido de `public/logo-docx-vale.jpg`; se o arquivo não for encontrado, o documento é gerado sem ele. Na Vercel, a pasta `public` entra no pacote da função pelo `includeFiles` do `vercel.json` (PA-16).

### 5.5. Utilitário de criptografia (`crypto.js`)

| Função | O que faz |
| --- | --- |
| `cifrar` / `decifrar` | Cifram e decifram texto com AES-256-GCM usando a `ENCRYPTION_KEY` (64 caracteres hexadecimais). O resultado tem o formato `v1:<iv>:<tag>:<conteúdo>`; um valor alterado ou uma chave mestra diferente faz `decifrar` falhar. Sem `ENCRYPTION_KEY` válida, as duas funções lançam erro |

### 5.6. Autenticação e usuários

- **Banco.** `db/pool.js` abre um pool de conexões (`pg`, no máximo 3) com o Postgres indicado em `DATABASE_URL`, com SSL fora do ambiente local. Para a Vercel, recomenda-se o *Transaction pooler* do Supabase (porta 6543). `db/schema.sql` cria a tabela `usuarios` (`id`, `usuario` único, `nome`, `senha_hash`, `perfil` `admin` ou `usuario`, `ativo`, `criado_em`, `atualizado_em`) e ativa o RLS sem políticas, o que bloqueia o acesso pela API pública do Supabase.
- **Login (`authService`).** Compara a senha com o hash (bcrypt). Quando o usuário não existe, compara com um hash fictício, para que o tempo de resposta não revele quais logins existem. Usuários inativos não entram. A rota tem limite de 10 tentativas erradas por IP + usuário a cada 15 minutos, e as rotas logadas, de 300 requisições a cada 5 minutos por sessão (seção 15). O token é um JWT (HS256) assinado com `JWT_SECRET` (mínimo de 32 caracteres; sem ele, ninguém autentica) e vale por `JWT_EXPIRES_IN` (padrão `8h`).
- **`requireAuth`.** Exige `Authorization: Bearer <token>`, valida o token e consulta o usuário no banco a cada requisição. Assim, desativar um usuário ou mudar o perfil vale na hora. Responde 401 com `detail` (“Token de acesso ausente.”, “Sessão expirada...”, “Token inválido.”, “Usuário inativo ou inexistente.”).
- **`requireAdmin`.** Responde 403 para quem não tem perfil `admin`.
- **Regras de usuários (`userService`).** Login de 3 a 50 caracteres (letras minúsculas, números, ponto, hífen ou sublinhado), guardado em minúsculas; nome de 2 a 120 caracteres; senha de no mínimo 8 caracteres. Login repetido devolve 409. O admin não pode rebaixar, desativar nem excluir a própria conta. A troca da própria senha exige a senha atual.
- **Chave do Gemini por usuário.** Fica na coluna `gemini_api_key_enc`, cifrada com AES-256-GCM (`utils/crypto.js`) pela chave mestra `ENCRYPTION_KEY` (64 caracteres hexadecimais) do servidor. O formato é `v1:<iv>:<tag>:<conteúdo>`, e o GCM detecta qualquer alteração do valor. A API só informa se a chave existe e os 4 últimos caracteres; nunca devolve a chave. Ao salvar, exige de 20 a 200 caracteres, sem espaços. Se a `ENCRYPTION_KEY` for trocada, as chaves salvas deixam de ser lidas: a tela mostra “Não cadastrada” e o usuário precisa cadastrar de novo.
- **Primeiro administrador.** `npm run criar-admin -- <usuario> "<Nome>" "<senha>"` executa o `schema.sql` e cria o admin. Se o login já existir, ele é promovido a admin, reativado e recebe a nova senha.

### 5.7. Deploy

O `vercel.json` usa `@vercel/node` com `src/index.js` como entrada, roteia todas as requisições para ele e inclui a pasta `public` no pacote. O CORS é aplicado só pelo Express. O back-end lê as variáveis `DATABASE_URL`, `JWT_SECRET`, `JWT_EXPIRES_IN`, `ENCRYPTION_KEY`, `GEMINI_MODEL` e `GEMINI_MODEL_RESERVA` (opcionais), `CORS_ORIGINS`, `PORT`, `DATABASE_SSL` e `TRUST_PROXY` (modelo em `.env.example`). As duas últimas são opcionais e não precisam ser cadastradas na Vercel: sem elas, o SSL só fica desligado para o banco local e a API confia em 1 proxy na Vercel e em nenhum fora dela (`config/proxy.js`). Na Vercel, elas são cadastradas em *Settings → Environment Variables*. O `.env` local está no `.gitignore`.

### 5.8. Réplica do Sansys (`db/sansys.js` e `sansysService.js`)

Conexão opcional, separada do banco de usuários. Sem as variáveis `SANSYS_HOST`, `SANSYS_DATABASE`, `SANSYS_USER` e `SANSYS_PASSWORD`, o sistema funciona só com as planilhas e as telas não mostram nada de novo. É o caso da Vercel, que não alcança a rede da CAJ.

- **Só leitura.** Toda consulta roda numa transação `READ ONLY`, com no máximo 3 conexões, identificadas como `notificacao-caj`, e limite de 30 segundos por consulta (`SANSYS_TIMEOUT_MS`).
- **Consultas.** Os textos SQL ficam em `src/db/sansys/*.sql`, só no repositório interno (seção 19.3). O código conhece apenas o nome do arquivo, os parâmetros e as colunas devolvidas (`CONSULTAS`, em `db/sansys.js`). Se a TI mudar uma consulta, basta manter esses nomes. Os parâmetros (`:matricula`, `:data_inicio`) são enviados separados do SQL, o que evita injeção.
- **Datas.** São lidas como texto, no fuso de Brasília, e devolvidas em `DD/MM/AAAA`. Assim, o fuso do servidor não muda o dia.
- **Cliente.** A matrícula precisa do dígito (`123456-7`), conferido com o do Sansys, para um erro de digitação não trazer outra pessoa. A resposta traz só os campos da notificação, sem CPF, telefone ou e-mail. Se houver mais de um morador ou hidrômetro ativo, `totalCadastros` é maior que 1 e a tela pede conferência.
- **Falhas.** Réplica fora do ar ou acesso recusado respondem 503; consulta lenta, 504. A mensagem orienta a usar as planilhas, o detalhe técnico vai só para o log, e o resto do sistema continua funcionando.
- **Diagnóstico.** `npm run testar-sansys -- <matrícula> <AAAA-MM-DD>` testa a conexão, diz se o servidor é uma réplica e se o usuário é somente leitura e roda as quatro consultas. Mostra só contagens e tempos, sem dados de clientes.

## 6. Camada de serviços do front-end (`src/services`)

### 6.0. `auth.ts`, `http.ts` e `usuarios.ts`

- `auth.ts` define `API_BASE_URL` (`VITE_API_URL` ou, na falta dela, `https://notificacao-caj.vercel.app/api`) e cuida da sessão: `loginApi` chama `/auth/login` e grava o token e o usuário no `localStorage`; `getToken` descarta o token vencido (lê o `exp` do JWT, sem validar a assinatura, que é papel do back-end); `clearSession` apaga a sessão e dispara o evento `caj:auth-logout`.
- `http.ts` tem `apiFetch` (prefixa a URL, envia `Authorization: Bearer` e encerra a sessão se a API responder 401) e `throwApiError` (lança o `detail` devolvido pela API).
- `usuarios.ts` chama as rotas de gestão de usuários (`listarUsuarios`, `criarUsuario`, `atualizarUsuario`, `redefinirSenhaUsuario`, `excluirUsuario`), a troca da própria senha (`trocarMinhaSenha`) e a chave do Gemini do usuário (`obterStatusChaveGemini`, `salvarChaveGemini`, `removerChaveGemini`). Salvar ou remover a chave dispara o evento `caj:gemini-chave-alterada`.

### 6.1. `api.ts`

Concentra as chamadas à API. As requisições passam por `apiFetch` (`http.ts`), que usa a URL base de `auth.ts` (`VITE_API_URL` ou, na falta dela, `https://notificacao-caj.vercel.app/api`), envia o token JWT e encerra a sessão quando a API responde 401.

| Função | Rota | Retorno |
| --- | --- | --- |
| `gerarNotificacaoApi` | `/gerar` | JSON com `texto_gerado` |
| `exportarWordApi` / `exportarPdfApi` | `/exportar_word` e `/exportar_pdf` | `Blob` |
| `exportarParecerWord` / `exportarParecerPDF` | `/exportar_parecer_word` e `/exportar_parecer_pdf` | `Blob` (Ouvidoria e Retorno de Defesa) |

Os tipos `GerarNotificacaoPayload`, `ExportarDocumentoPayload` e `ExportarParecerPayload` descrevem os corpos enviados. No `ExportarParecerPayload` só `texto_final` é obrigatório; a Ouvidoria envia também `numeroProcesso`, `tipoCaso` e `decisao`, e o Retorno de Defesa, `protocolo`, `autoInfracao`, `matricula` e `marcar_pendencias`. Em caso de erro HTTP, todas as funções chamam `throwApiError` (`http.ts`), que lança o `detail` devolvido pela API. Se a resposta não trouxer `detail`, usa uma mensagem padrão. Assim, uma chave do Gemini inválida aparece ao usuário com a mensagem real, e não como erro de comunicação. As telas incluem essa mensagem nos alertas de falha de download.

### 6.1.1. `sansys.ts`

`obterStatusSansys` diz se o servidor tem a conexão configurada (consultado uma vez por carregamento da página; em caso de erro, `false`). `buscarAnalisesSansys` e `buscarClienteSansys` chamam as rotas da seção 5.8.

### 6.2. `notificacoes.ts`

Biblioteca de **24 códigos de infração** (`INFRACTION_CODES`), cada um com `code`, `title`, `category`, `clauseMulta` e `clauseMultaCP`. É a **fonte única dos códigos** do sistema: o Retorno de Defesa usa os mesmos códigos, títulos e categorias (seção 6.3). O tipo `CodigoInfracao` lista os 24 códigos; para incluir um código, acrescente-o em `CodigoInfracao`, em `INFRACTION_CODES` e o texto da defesa em `TEXTOS_DEFESA` (`defesas.ts`). O build não confere tipos, então não avisa se o texto da defesa faltar: teste o código novo nas duas telas.

- `clauseMulta`: descrição do fato, dispositivo legal (quase todos no Art. 144 da Resolução 019/2019) e penalidade de multa.
- `clauseMultaCP`: a mesma cláusula acrescida da **padronização obrigatória** da ligação em 90 dias úteis (Art. 144, § 3º), com a advertência de multa adicional por não padronização.
- Os códigos incluem `20400` a `20418`, uma variante `20402 HD`, os códigos de acesso `20011` (serviços) e `20012` (leitura, com o marcador `[INFORMAR MESES SEM ACESSO]`), `20013` (notificação de atualização cadastral) e `20419` (recusa de atualização cadastral).
- As cores das etiquetas de categoria ficam em `categorias.ts` (seção 6.4).

### 6.3. `defesas.ts`

Guarda só o **texto da defesa de cada código** (`TEXTOS_DEFESA`, indexado por `CodigoInfracao`). A lista exibida na tela (`DEFESAS_TEMPLATES`) é montada a partir de `INFRACTION_CODES`: os **mesmos 24 códigos do Redigir Notificação**, na mesma ordem, com os mesmos títulos e categorias, mais o modelo genérico `Prazo` (prorrogação da padronização) no fim, que não é um código de infração. O 20402 (lacre do cavalete) e o 20402 HD (lacre do hidrômetro) têm textos separados. Os textos dos códigos 20402 HD, 20011, 20012 e 20013, incluídos em novembro/2026, seguem o padrão dos demais e devem ser revisados pela CAJ. A exportação do parecer usa as funções de `api.ts` (seção 6.1).

Cada template começa por `Defesa A.I. nº {DEFESA_AI}`, cita o dispositivo aplicável, traz o marcador `[descrever aqui o fundamento específico para a decisão]` e lista as penalidades mantidas com valores `R$ XXX,XX` a preencher. A hook substitui `{DEFESA_AI}` e o fundamento; o restante é revisado pelo operador. Os valores das multas, inclusive a de padronização, e o inciso do modelo `Prazo` (marcador `$$$$$$$$$$$`) são preenchidos pelo funcionário que faz o cálculo. O 20419 traz o valor da multa por recusa de atualização cadastral, R$ 501,28 (PA-65).

### 6.4. `categorias.ts`

`CATEGORY_COLORS` associa cada categoria a uma cor de etiqueta: fraude (vermelho), infraestrutura (laranja), uso (verde), acesso (azul) e cadastral (roxo). É usado pelas listas de códigos do Redator de Notificação e do Retorno de Defesa.

### 6.5. `ouvidoria.ts`

Só tipos que regem o fluxo da Ouvidoria:

- `DecisaoType`: `deferir`, `indeferir`, `parcial` ou `null`.
- `TipoCasoType`: `leitura`, `servico`, `corte_cavalete`, `hd`, `bypass`, `clandestina`, `la_padronizada`, `la_cadastral`, `prorrogacao`, `termo_prorrogacao`.
- `PrazoTermoType`: `30`, `60` ou `90` (dias úteis concedidos no termo de prorrogação).
- `DefesaType`: `com_defesa` ou `sem_defesa`.

## 7. Utilitários do front-end (`src/utils`)

### 7.1. `dates.ts`

- **Rótulos:** `MONTHS_SHORT` e `WEEKDAYS_SHORT`, usados pelos seletores de data.
- **Dias úteis:** `isNonBusinessDay`, `addBusinessDays` e `businessDaysBetween` descartam sábados, domingos e as datas de um `Set` com feriados e emendas, de 30/08/2025 a 31/12/2027. Fora desse período só se descontam fins de semana. **A lista precisa ser atualizada todo ano**, incluindo as datas do ano seguinte em `FERIADOS_E_FDS`.
- **Faixa da lista de feriados:** `FERIADOS_INICIO` e `FERIADOS_FIM` são calculados a partir da própria lista. `foraDaFaixaDeFeriados(...datas)` indica se alguma data sai da faixa, e `avisoForaDaFaixaDeFeriados` dá o texto do aviso. Os avisos aparecem:
  - na **Calculadora de dias úteis** (Retorno de Defesa e Ouvidoria), quando a data inicial ou a final saem da faixa;
  - nas **Análises Pendentes**, quando há análise com prazo em dias úteis aberta fora da faixa;
  - numa faixa amarela no topo de todas as telas (`avisoFimDaListaDeFeriados`, no `Layout`), a partir de 120 dias antes do fim da lista e depois que ela acaba, porque os prazos de 60 dias úteis contam a partir de hoje.
- “Hoje” vem do relógio do computador do usuário.
- **Conversão:** `parseFullDate` (`DD/MM/AAAA`, validando o calendário), `formatFullDate`, `labelFullDate`, `parseMonthYear` (`MM/AAAA`), `formatMonthYear` e `labelMonth`.
- **Regras de negócio:** `calculateEndDate` (data inicial + N dias úteis), `get60BusinessDaysFromToday` (hoje + 60 dias úteis, usado nas prorrogações de padronização) e `getBusinessDaysDifference` (dias úteis entre duas datas, em qualquer ordem; devolve 0 se uma data for inválida, por isso quem chama deve validar a data antes com `parseFullDate`, como faz o Controle de Análises).

### 7.2. `masks.ts`

`maskMonthYear` (digitação livre para `MM/AAAA`), `maskBRL` (`1360` vira `13,60`), `fmtBRL` (formato `R$` completo) e `formatName` (capitaliza nomes e mantém “da”, “de”, “do”, “das”, “dos” e “e” em minúsculo).

### 7.3. `kvStorage.ts`

Camada assíncrona sobre IndexedDB (banco `redator-db`, loja `kv`) com `kvSet` e `kvGet`. A conexão é aberta na primeira operação e reaproveitada nas seguintes; se o navegador a fechar, se outra aba pedir uma versão nova do banco ou se a abertura falhar, a próxima operação abre outra. Cada valor é gravado com a data da gravação, e `kvGet` apaga e ignora o que tiver mais de 7 dias; `kvDelete` e `kvClear` apagam uma chave ou tudo (seção 9.3). Hoje guarda apenas a base de clientes, gravada pelo Redator e lida também pelo filtro de matrícula de Retorno de Defesa e Tabela de Multas (`useFiltroMatriculaLote`).

### 7.4. Lista de funcionários (`services/funcionarios.ts` e `useFuncionarios`)

A lista de 29 funcionários (`matricula` numérica e `nome`) fica no back-end, em `src/data/funcionarios.js`, e é entregue por `GET /api/funcionarios` só a usuários logados. No front-end, `listarFuncionarios` (`services/funcionarios.ts`) busca a lista uma vez por carregamento da página e a reaproveita; se a busca falhar, tenta de novo na próxima vez. O hook `useFuncionarios` entrega `funcionarios` e `erroFuncionarios` às buscas de funcionário do Redator e da Ouvidoria, que mostram a mensagem de erro no lugar da lista se ela não carregar. Para incluir ou remover alguém, edite `src/data/funcionarios.js` e publique o back-end.

### 7.5. `controleAnalises.ts`

Regras do Controle de Análises compartilhadas entre a tela e as importações de casos:

- `AnaliseProcessada` (tipo de cada linha da tabela), `CONTROLE_ANALISES_KEY` (`@ControleAnalises:state`);
- `filtrarAnalises` e `ordenarAnalises`: os filtros e a ordenação da tabela (seção 12.4);
- `lerCasosDoControleAnalises`: lê o estado salvo, recalcula a lista filtrada e ordenada a partir de `resultados`, dos filtros e da ordenação salvos e a devolve. Se o filtro não deixar nenhum caso, devolve todos os resultados; se não houver nada salvo, devolve `null`.
- `CasoLote` e `importarCasosDoControleAnalises`: convertem os casos lidos em lote de trabalho (`Matrícula`, `Responsável`, `Código`, `Status`) e devolvem também a origem e a mensagem para a tela, ou o aviso quando não há dados. É a única conversão, usada pelo Redator e pelo filtro de matrícula em lote (Retorno de Defesa e Tabela de Multas).

### 7.6. `baseCliente.ts`

Tudo o que é comum à Base de Dados do Cliente: a chave no IndexedDB (`BASE_CLIENTE_KEY`), o formato de cada linha gravada pelo Redator (`LinhaBaseCliente`), os dados do cliente exibidos e enviados nos documentos (`ClienteLocalizado` e `CLIENTE_VAZIO`) e a busca por matrícula (`buscarClienteNaBase`). É usado pelo Redator e pelo filtro de matrícula em lote.

## 8. Navegação, layout e estilos

### 8.1. Roteamento

`main.tsx` monta o React e importa `styles/index.css`; `App.tsx` envolve o `RouterProvider` com o `AuthProvider`. As rotas (`routes/routes.ts`) usam `createHashRouter`:

- `/login` é a única rota pública e fica fora do `Layout`;
- as demais ficam dentro de `ProtectedRoute`, que manda para `/login` quem não está autenticado (guardando a página de origem para voltar depois do login);
- `/usuarios` fica também dentro de `AdminRoute`, que manda para `/` quem não é administrador. O back-end repete essa checagem.

| Caminho | Tela | Acesso |
| --- | --- | --- |
| `/login` | `Login` | Público |
| `/` (index) | `RedatorNotificacao` | Logado |
| `/resposta-defesa` | `RespostaDefesa` | Logado |
| `/multas` | `CalculadoraMulta` | Logado |
| `/controle-analises` | `ControleAnalises` | Logado |
| `/ouvidoria` | `ProcessoOuvidoria` | Logado |
| `/usuarios` | `GerenciarUsuarios` | Administrador |
| `*` | `Pagina404` (precisa ser sempre a última rota) | Logado |

**Sessão (`contexts/AuthContext.tsx`).** Expõe `user`, `isAuthenticated`, `isAdmin`, `login` e `logout`. Encerra a sessão quando o token vence (com um temporizador), quando a API responde 401 (evento `caj:auth-logout`) e quando outra aba faz logout (evento `storage`). Só o `logout` (botão **Sair**) apaga também os dados de trabalho do navegador e recarrega a página (seção 9.3).

### 8.2. Layout (`components/Layout.tsx`)

Barra lateral escura e recolhível (largura de 16 rem para 5 rem, com transição), com logo, descrição do sistema e cinco itens de menu em **Módulos**. Para administradores, aparece também a seção **Administração**, com o item **Usuários** (subtítulo “Cadastro e Acessos”). O rodapé mostra o nome do usuário logado e o perfil (“Administrador” ou “Dep. Atendimento”), além de três botões: **Minha chave do Gemini** (abre o `ChaveGeminiModal`), **Alterar minha senha** (abre o `AlterarSenhaModal`) e **Sair**. O conteúdo da rota aparece no `<Outlet />`, com rolagem própria. Quando recolhida, os itens mostram só o ícone e o nome aparece como dica ao passar o mouse.

O título de cada tela (`PageHeader`) é igual ao rótulo do menu; a descrição abaixo do título explica o que a tela faz.

| Rótulo no menu e título da tela | Subtítulo no menu | Descrição na tela |
| --- | --- | --- |
| Redigir Notificação | Assistente de IA | Assistente de redação jurídica com inteligência artificial |
| Retorno de Defesa | Pareceres de Resposta | Respostas a defesas com base no código de infração |
| Tabela de Multas | Cálculo e Referência | Apuração do valor correto vs. cobrado |
| Análises Pendentes | Controle de Prazos | Gestão de prazos e priorização de serviços |
| Ouvidoria e Recursos | Análise de Processos | Pareceres de recursos e manifestações de ouvidoria |
| Usuários (só administradores) | Cadastro e Acessos | Cadastre quem pode acessar o sistema e defina os perfis de acesso. |

### 8.3. Página 404

Ícone, texto explicativo e dois botões: **Voltar** (`navigate(-1)`) e **Ir para o início** (link para `/`). É filha do `Layout`, então a barra lateral continua visível para navegar; ocupa só a área de conteúdo (`min-h-full`), sem rolagem extra.

### 8.4. Estilos

- `index.css` importa `tailwind.css` e `theme.css`.
- `tailwind.css` carrega o Tailwind 4 com `source(none)` e declara explicitamente os arquivos a varrer (`@source '../**/*.{js,ts,jsx,tsx}'`).
- `theme.css` define os **tokens visuais do Sistema CAJ** num bloco `@theme`, e as telas usam essas classes em vez de cores fixas:
  - `brand` (azul CAJ `#1a5fa8`, com `-hover`, `-soft`, `-subtle` e `-line`) para ações, foco e realces;
  - `navy` (marinho `#0a1f33`, com `-raised`, `-line`, `-text`, `-muted` e `-accent`) para a barra lateral;
  - `ink`, `ink-body` e `ink-muted` para títulos, corpo e texto auxiliar; `canvas` (`#f3f6f9`) para o fundo das páginas;
  - `success`, `warning` e `danger` (com `-soft` e `-line`) para estados e prazos;
  - escala `gray` recalibrada para um cinza-azulado.
- A fonte é a **IBM Plex Sans**, carregada do Google Fonts no `index.html`.
- As animações `fadeIn`, `slideUp` e `scaleIn` (classes `animate-*`) estão definidas em `theme.css`.
- Não há tema escuro: o sistema usa só o tema claro.

## 9. Persistência de estado

### 9.1. `useSessionStorage`

Hook genérico que se comporta como `useState`, mas lê o valor inicial do `sessionStorage` e grava a cada mudança (em JSON). Se a chave mudar, relê o valor salvo na nova chave, e cada valor é gravado sempre na chave a que pertence. Falhas de leitura geram um aviso no console; falhas de gravação (em geral, espaço cheio) também aparecem na tela (seção 9.3). Cada tela usa um prefixo de chave próprio.

### 9.2. O que cada tela guarda e onde

| Tela | Armazenamento | Conteúdo | Não persiste |
| --- | --- | --- | --- |
| Redator | `sessionStorage` (`redator_*`) | Etapa, texto gerado, códigos, variante marcada e variante usada na última geração, dados do formulário, lote de casos (`excelDataResp`) | Estados visuais (menus abertos, carregando) |
| Redator | IndexedDB (`baseCliente`) | Base de dados de clientes carregada da planilha | – |
| Retorno de Defesa | `sessionStorage` (`defesa_*`) | Etapa, código, nº da defesa, motivo, meses sem acesso, texto gerado, dados usados na última geração (`defesa_emitido`), parâmetros da calculadora de prazos; filtro de matrícula (lote de casos, caso aberto, origem, responsável, matrícula e dados do cliente) | Modo preview/edição; se o texto já foi baixado ou copiado |
| Tabela de Multas | `sessionStorage` (`calc_*`) | Linhas de água e esgoto, períodos, nº do AI, data da retirada, consumo base e referência, textos dos laudos (também o editado) e laudos como foram gerados; filtro de matrícula (mesmos campos da Defesa) | Estados visuais (botão “Copiado”) |
| Ouvidoria | `sessionStorage` (`ouv_*`, mais de 40 chaves) | Fluxo, campos do processo, variáveis dos templates, opções da guia Sansys, calculadora de prazos | Etapa e **texto gerado** |
| Análises Pendentes | `localStorage` (`@ControleAnalises:state`) | Nomes dos arquivos, resultados processados, filtros e ordenação | Planilhas brutas (só em memória); lista filtrada (recalculada a partir dos resultados e dos filtros) |
| Sessão (todas as telas) | `localStorage` (`caj_auth_token`, `caj_auth_user`) | Token JWT e dados públicos do usuário logado (id, login, nome, perfil) | – |

Consequências práticas: ao recarregar a página, o Controle de Análises mantém a tabela de resultados, mas exige novo upload das planilhas para reprocessar; a Ouvidoria mantém os campos preenchidos, mas o texto gerado se perde.

Todas as telas têm um botão **Limpar** com confirmação. No Redator, ele limpa o formulário e preserva as planilhas carregadas; no Controle de Análises, remove também a chave do `localStorage`.

### 9.3. Validade, limpeza e falhas ao salvar (`utils/dadosLocais.ts`)

O estado do Controle de Análises e a base de clientes têm dados pessoais (nomes, endereços, matrículas). Por isso:

- **Validade de 7 dias.** Os dois são gravados com a data da gravação (`salvoEm`). Ao ler, o que tiver mais de 7 dias sem atualização (`VALIDADE_DADOS_LOCAIS_MS`) é apagado e tratado como inexistente: `lerEstadoSalvoControle` (`controleAnalises.ts`) para o Controle e `kvGet` (`kvStorage.ts`) para a base de clientes. Dados gravados antes dessa regra, sem data, também são descartados.
- **Sair apaga tudo.** O botão **Sair** (`logout` do `AuthContext`) apaga o estado do Controle de Análises, todo o `sessionStorage` (formulários e lotes das telas) e o IndexedDB (`kvClear`), encerra a sessão e recarrega a página, o que zera também o que estava só na memória. Quando o token apenas vence (8h), nada é apagado: o sistema só pede login de novo.
- **Falha ao salvar.** Se o navegador recusar uma gravação (`sessionStorage`, `localStorage` ou IndexedDB), `avisarFalhaAoSalvar` registra no console e dispara o evento `caj:falha-ao-salvar`. O `Layout` mostra então uma faixa vermelha no topo dizendo o que não foi salvo e sugerindo usar “Limpar tela” nas telas que não estão em uso. Depois de fechada, a faixa só volta após recarregar a página. O limite do `sessionStorage` e do `localStorage` é de cerca de 5 MB por site.

## 10. Hooks (`src/hooks`)

Cada tela tem um hook que concentra estado, regras e ações. O componente da tela só lê o que o hook devolve.

### 10.1. `useRedatorNotificacao`

- **Base de clientes.** A planilha é lida no navegador e cada linha é mapeada por nome de coluna (expressões regulares) para `matricula`, `morador`, `endereco`, `bairro`, `cep`, `localizacao`, `ativEconomica` e `numeroHidrometro`; linhas sem matrícula são descartadas. O resultado fica num cache de módulo e no IndexedDB. Ao abrir a tela, o hook restaura a base do IndexedDB (`baseHydrated` indica o fim da leitura).
- **Lote de casos.** Pode vir de uma planilha própria ou do botão **Importar do Controle de Análises**, que usa `importarCasosDoControleAnalises` (`utils/controleAnalises.ts`, seção 7.5) para obter a mesma lista filtrada e ordenada da tela de análises (ou todos os resultados, se o filtro não deixar nenhum), já convertida em Matrícula, Responsável, Código e Status. As colunas de responsável e de matrícula são descobertas por nome. O usuário escolhe um responsável e navega pelos casos dele (`navegarCaso`, de forma circular); casos já exportados são marcados como processados.
- **Chave do Gemini.** Ao abrir a tela, consulta se o usuário tem chave cadastrada (`obterStatusChaveGemini`) e devolve `chaveGeminiCadastrada` (`true`, `false` ou `null` enquanto consulta). Volta a consultar quando a chave é salva ou removida (evento `caj:gemini-chave-alterada`). Também apaga a `redator_apiKey` que versões antigas guardavam no `sessionStorage`.
- **Validações antes de gerar.** Pelo menos um código; matrícula, data da constatação, protocolo, funcionário e equipe preenchidos (e meses sem acesso, se houver o código 20012); e a matrícula digitada precisa ter sido buscada na base.
- **Geração.** Para cada código escolhe `clauseMulta` ou `clauseMultaCP` conforme a variante, troca `[INFORMAR MESES SEM ACESSO]` por “N meses sem acesso” no 20012 e envia tudo à API. A chave do Gemini não vai na requisição: o servidor usa a do usuário logado.
- **Exportação.** Exige o nº do Auto de Infração, envia texto, dados do cliente e identificadores, baixa `Notificacao_<matrícula>.docx` ou `.pdf` e marca a matrícula como processada.

### 10.2. `useRespostaDefesa`

- Aceita **um único código** por vez (selecionar outro substitui o anterior; selecionar o mesmo desmarca).
- Exige o nº da Defesa A.I. Ao gerar, substitui `{DEFESA_AI}` e, se informado, o marcador do fundamento do indeferimento. O texto continua com `R$ XXX,XX`, `XX/XX/XXXX` e a alternativa “indeferida/deferida parcialmente” para o operador resolver na revisão.
- O ponto final do motivo e dos meses sem acesso é retirado, porque o modelo já traz o ponto.
- O 20012 mostra o campo **Meses sem acesso para leitura** (opcional), que substitui `[INFORMAR MESES SEM ACESSO]`. Um número sai como “3 meses”; outro texto sai como foi digitado.
- Os campos por preencher aparecem em vermelho, e a tela lista o que falta (`listarPendencias`, em `utils/pendenciasDefesa.ts`). Copiar ou baixar com campo pendente pede confirmação, e o operador pode seguir, para completar no Word.
- Se os dados da tela passam a dar um texto diferente do gerado (código, nº da defesa, motivo ou matrícula), mostra o aviso “Texto desatualizado” (`isTextoDesatualizado`). O texto não é apagado.
- Ao trocar de caso no lote, apaga o nº da defesa, o motivo, os meses sem acesso e o texto do caso anterior, e mantém o código escolhido. Pede confirmação quando há dados preenchidos, a não ser que o texto já tenha sido baixado ou copiado.
- Contém a calculadora de dias úteis (prazo de 15 dias ou personalizado, a partir de uma data).
- Usa o filtro de matrícula em lote (`useFiltroMatriculaLote("defesa")`, seção 10.6).
- Exporta Word e PDF por `exportarParecerWord/PDF` (`services/api.ts`, as mesmas da Ouvidoria) com o nome `Resposta_Defesa_<matrícula>`, ou `Resposta_Defesa_<data>` (data local) quando não há matrícula informada. A matrícula é a de quando o texto foi gerado, e não a que estiver na tela.

### 10.3. `useCalculadoraMulta`

- Mantém duas tabelas (água e esgoto) de `ManualRow`: mês, consumo regular, consumo irregular, valor correto, serviço correto, valor cobrado e serviço cobrado. Os valores corretos são calculados fora do sistema e digitados.
- `handleGeneratePeriod` cria uma linha por mês de um período (`MM/AAAA a MM/AAAA`), sem duplicar meses existentes, e ordena as linhas por mês (`ordenarPorMes`). `addRow`, `removeRow` e `changeRow` editam linhas, aplicando máscaras (moeda, mês/ano, números). `applyFillRange` replica um valor numa faixa de linhas (arrastar como no Excel).
- `calculateResults` calcula, por linha, total correto, total cobrado, diferença e o volume recuperado (consumo regular menos consumo irregular), e soma os totais, com valores arredondados para centavos (`centavos`). Consumo irregular maior que o regular mostra aviso na linha.
- `handleGenerateText` monta o laudo de água ou de esgoto com os dados complementares (nº do AI, data da retirada, maior consumo após a regularização e referência); campos vazios saem como marcadores entre colchetes. O período do laudo (“de ... até ...”) usa o primeiro e o último mês válidos, ordenados por data, independentemente da ordem das linhas na tabela.
- Os ids das linhas vêm de um contador do módulo. Como as linhas ficam no `sessionStorage`, `syncUid` ajusta o contador para começar depois do maior id salvo, evitando ids repetidos após recarregar a página.
- Consumos e valores colados são lidos por `lerNumero` (`utils/masks.ts`), que aceita vírgula ou ponto; ponto seguido de três dígitos é milhar. O que não dá para entender é recusado com aviso ao colar ou marcado em vermelho ao digitar. Nos campos em R$, a digitação continua preenchendo a partir dos centavos.
- O laudo só é gerado com todos os meses válidos e sem repetição (`errosDeMes`) e com os consumos legíveis. Se os dados da tela mudam depois de gerar, aparece “Laudo desatualizado”; o texto não é apagado. Se o laudo ainda tem marcador de dado complementar, a tela lista o que falta e copiar pede confirmação (`pendenciasDoLaudo`). Os laudos ficam no `sessionStorage`.
- Ao trocar de caso no lote, pede confirmação e apaga tabelas, dados complementares e laudos do caso anterior.
- Usa o filtro de matrícula em lote (`useFiltroMatriculaLote("calc")`, seção 10.6). O botão Limpar também limpa o filtro.

### 10.4. `useControleAnalises`

- Recebe três planilhas: **OP00002** (obrigatória, as análises), **989 Cliente** (situação do serviço para o cliente) e **989 CAJ** (situação e códigos de encerramento da OS na CAJ). As colunas são localizadas por vários nomes possíveis.
- `processarDados` descarta serviços de códigos que a tela não acompanha e calcula, para cada análise, os dias desde a abertura (úteis ou corridos, conforme o código), atraso, situação (No Prazo, Vencida ou Data inválida) e se está **padronizada** (regras na seção 12.4).
- Filtra por busca global, códigos (separados por vírgula), funcionário, situação, status do cliente e situação da OS (múltipla escolha), e ordena por qualquer coluna (`requestSort`).
- As regras de filtro e ordenação ficam em `utils/controleAnalises.ts` (seção 7.5).
- Grava resultados, filtros e ordenação no `localStorage` quando algum deles muda. A lista filtrada não é gravada, porque pode ser recalculada.

- `buscarDoSansys` busca os mesmos dados na réplica (seção 5.8) e os entrega a `cruzarDados`, a mesma função usada com as planilhas. Por isso as regras de prazo e de padronização são idênticas. A tela mostra a origem da tabela (Planilhas ou Sansys) e a hora, e as planilhas já carregadas continuam disponíveis para comparar.

### 10.5. `useProcessoOuvidoria`

O maior hook do sistema. Concentra:

- os campos do processo e as variáveis dos templates;
- as **flags derivadas** do caso (`isLeitura`, `isServico`, `isCorte`, `isRecursoLSTC`, `isFatoNovo`, `isParcial`, `isIndeferir` etc.) e as flags de visibilidade (`showDataGeracaoAI`, `showMesesSemAcesso`, `showDataRecebimentoAR` etc.), que mostram na tela só os campos que o template escolhido usa; as seções 3 a 5 são numeradas dinamicamente;
- `isForaDoPrazo`: verdadeiro quando passam mais de 30 dias úteis entre a emissão da fatura e a manifestação (prazo de revisão da IN 83/2025);
- `handleTipoCasoChange` e `handleDecisaoChange`, que limpam as escolhas que deixam de fazer sentido;
- `handleGenerateParecer`, que escolhe e preenche o template (seção 13);
- `getParte1Text` e `getParte2Text`, que montam os textos de tratativa no Sansys;
- pré-visualização com negrito (`**texto**`) e destaque vermelho dos marcadores `[EDIÇÃO PECULIAR]` e `<adicionar fato novo ao processo>` (mesma regra do Word e do PDF); ao copiar, os marcadores `**` são removidos;
- exportação Word e PDF com o nome `Parecer_<tipoCaso>_<processo ou matrícula>`;
- a calculadora de dias úteis, que fecha ao clicar fora.

### 10.6. `useFiltroMatriculaLote`

Hook reutilizável que leva para Retorno de Defesa e Tabela de Multas o mesmo trabalho em lote do Redator. Recebe um prefixo (`defesa` ou `calc`), e cada tela guarda o próprio filtro no `sessionStorage`. A posição no lote vem do id do caso (`casoAtualId` e `posicaoNoLote`, em `utils/controleAnalises.ts`), porque a mesma matrícula pode aparecer mais de uma vez; o Redator usa a mesma função. A tela pode passar uma função chamada antes da troca, que limpa os próprios campos ou cancela a troca (usada pelo Retorno de Defesa e pela Tabela de Multas).

- **Importar do Controle de Análises:** usa `importarCasosDoControleAnalises` (seção 7.5), a mesma função do Redator, que já devolve os casos em Matrícula, Responsável, Código e Status. Avisa por modal se não houver dados ou se a tabela estiver vazia.
- **Lote por responsável:** lista os responsáveis, seleciona o primeiro caso do escolhido e navega entre os casos dele (`navegarCaso`, anterior e próximo).
- **Busca do cliente:** usa o `useBuscaCliente` (seção 10.7). A planilha só pode ser carregada no Redator. Sem Sansys e sem planilha, o botão Buscar fica desabilitado e explica o motivo.
- `limparFiltro` zera lote, responsável, matrícula e dados do cliente.

### 10.7. `useBuscaCliente`

Busca por matrícula compartilhada pelo Redator e pelo filtro em lote. Com o Sansys configurado, consulta o Sansys; se ele falhar e houver planilha carregada, usa a planilha e avisa. Sem o Sansys configurado, usa só a planilha. Ao trocar de caso depressa, só a busca mais recente vale, para que os dados de um cliente não entrem na notificação de outro. O Redator não gera nem exporta enquanto a busca não termina.

## 11. Componentes

### 11.1. Compartilhados (`components/shared`)

| Componente | Função |
| --- | --- |
| `ui.tsx` | Kit de interface: `Button` (variantes e tamanhos), `Badge`, `Alert`, `PageHeader`, `FeedbackModal` (sucesso, aviso ou erro), `LoadingOverlay`, `EmptyState`, estilos de tabela (`table`) e classes de formulário (`inputClass`, `labelClass`, `hintClass` etc.) |
| `Modal` | Janela modal genérica com título e botão de fechar; reexporta as classes de formulário do `ui.tsx` |
| `DatePicker` | Seletor de data completa (`DD/MM/AAAA`) com calendário em popover |
| `MonthYearPicker` | Seletor de um mês/ano (`MM/AAAA`), em tamanho `sm` ou `md` |
| `MonthYearRangePicker` | Seletor de período; guarda `MM/AAAA a MM/AAAA` e exibe “Jan/2026 até Mar/2026” |
| `SectionBlock` | Cartão com cabeçalho numerado (ou com ícone), título, descrição e ação à direita |
| `CalculadoraDiasUteis` | Botão e popover da calculadora de dias úteis de Retorno de Defesa e Ouvidoria. Só apresenta: o cálculo continua nos hooks das telas |
| `FiltroMatriculaLote` | Interface do filtro de matrícula em lote (seção 10.6): importação, responsável, navegação entre casos, matrícula e Buscar |

Os três seletores de data fecham ao clicar fora e unificaram implementações que antes estavam duplicadas nas telas.

### 11.1.1. Autenticação (`components/`)

- `ProtectedRoute` e `AdminRoute`: guardas de rota (seção 8.1).
- `AlterarSenhaModal`: troca da própria senha (senha atual, nova senha com no mínimo 8 caracteres e confirmação).
- `ChaveGeminiModal`: “Minha chave do Gemini”. Mostra se a chave está cadastrada (com os 4 últimos caracteres), recebe uma nova chave (que substitui a atual) e permite removê-la. A chave não fica salva no navegador.

### 11.2. Ouvidoria (`components/ouvidoria`)

`EditableCopyBlock` mostra um texto sugerido num campo editável com botões **Copiar** e **Desfazer Edição**. Enquanto o usuário não edita, o texto acompanha as mudanças do formulário; depois de editado, deixa de ser sobrescrito. É usado na guia Sansys.

### 11.3. Definidos dentro das telas

- `ComponenteProtegido`: *error boundary* usado no Redator e no Controle de Análises; em caso de erro, mostra um aviso com botão para recarregar em vez de uma tela em branco.
- Cartões de indicador (KPI) na Calculadora e no Controle de Análises.
- Formulários da Gestão de Usuários (`UsuarioForm`, `RedefinirSenhaForm` e `ExcluirConfirmacao`), exibidos dentro do `Modal`.

## 12. Telas (`src/pages`)

As telas de trabalho têm o mesmo esqueleto: cabeçalho (`PageHeader`) com título e botão **Limpar**, seguido de blocos numerados (`SectionBlock`) que o operador percorre de cima para baixo.

### 12.0. Login (`Login`)

Cartão centralizado, fora da barra lateral, com logo, campos **Usuário** e **Senha** (com botão para mostrar a senha) e o botão **Entrar**. Mostra a mensagem de erro devolvida pela API. Depois do login, volta para a página que o usuário tentou abrir; quem já está logado é levado direto para ela.

### 12.1. Redigir Notificação (`RedatorNotificacao`)

Se o usuário ainda não cadastrou a chave do Gemini, um aviso no topo indica onde cadastrar: **Minha chave do Gemini**, no ícone ✨ do rodapé da barra lateral. Sem chave, a geração com IA responde com essa mesma orientação; o código 20012 sozinho, que não usa IA, gera normalmente.

1. **Seleção de Códigos de Infração.** Lista suspensa com busca por código, título ou categoria, seleção múltipla, etiquetas coloridas por categoria e botão **Confirmar Seleção**. Os códigos escolhidos aparecem como etiquetas removíveis. Um seletor alterna entre **Apenas Multa** e **Multa + Padronização**.
2. **Dados da Notificação.** Dois cartões de carga: **Base de Dados do Cliente** (planilha para busca por matrícula) e **Análises Pendentes** (importa do Controle de Análises ou carrega uma planilha). Com um lote carregado, o operador escolhe o responsável e navega entre os casos dele (anterior e próximo, com contagem). Em seguida preenche: matrícula (botão **Buscar**, que preenche nome, endereço, bairro, CEP, localização, categoria e hidrômetro), data da constatação (máscara `DD/MM/AAAA`), protocolo, funcionário (lista pesquisavel, grava “Nome (Mat. N)”), equipe e, só para o código 20012, os meses sem acesso. O botão **Gerar** só libera com os campos obrigatórios preenchidos.
3. **Revisão e Edição do Texto.** O texto aparece formatado (negrito e marcadores em destaque); clicar nele abre o modo de edição, e sair do campo volta à pré-visualização. Há botões para alternar o modo e **Copiar Texto**.
4. **Exportação e Entrega.** Campo do nº do Auto de Infração e botões **PDF** e **Word**, desabilitados enquanto o número não for informado. Se o texto foi gerado com **Multa + Padronização**, o Word e o PDF levam o quadro **Informações para padronização da ligação de água** (seção 5.4); com **Apenas Multa**, não. Vale a penalidade usada **na hora de gerar** o texto (`redator_varianteGerada`, no `sessionStorage`), e não a marcada no momento do download, para que trocar a opção depois de gerar não produza um documento com o texto de uma penalidade e o quadro da outra. Para mudar a penalidade, gere o texto de novo.

A tela é envolvida por um *error boundary* e usa um modal para avisos de upload e importação.

### 12.2. Retorno de Defesa (`RespostaDefesa`)

O cabeçalho tem o botão da **Calculadora de Dias Úteis**, uma janela flutuante: data inicial, prazo (15 dias ou personalizado) e data final calculada, com botão de copiar.

1. **Seleção do Código de Infração:** escolhe-se uma infração (busca por código, título ou categoria).
2. **Dados da Notificação:** filtro de matrícula em lote (seção 10.6), nº da Defesa A.I. (obrigatório) e fundamento do indeferimento (opcional). No 20012, também os meses sem acesso (opcional).
3. **Revisão e Edição do Texto:** o operador completa os campos em vermelho (decisão, valores, datas, prazos) e ajusta o texto; um aviso lista o que falta. Se os dados da tela mudarem depois de gerar, aparece o aviso “Texto desatualizado”.
4. **Exportação e Entrega:** botões PDF e Word.

### 12.3. Tabela de Multas (`CalculadoraMulta`)

Acima dos blocos numerados fica o **Filtro de Matrícula** (seção 10.6), para trabalhar os casos importados do Controle de Análises.

1. **Lançamento de Água** e 2. **Lançamento de Esgoto.** Cada bloco tem um seletor de período que gera uma linha por mês e uma tabela editável com consumo regular e irregular, valor e serviço corretos, valor e serviço cobrados e a diferença calculada por linha. A tabela permite adicionar e remover linhas, pular para a célula de baixo com **Enter** e **arrastar um valor** para replicá-lo em várias linhas, como no Excel. Cartões de indicador mostram o volume recuperado, o valor correto, o valor cobrado e a diferença a lançar (a cobrar do cliente ou cobrada a mais).
2. **Emissão de Laudos de Apuração.** O operador informa nº do AI (só números), data da retirada da irregularidade, maior consumo mês cheio após a regularização e o mês de referência. Os botões **Gerar** e **Copiar** produzem o laudo de água e o de esgoto; os textos continuam editáveis.

**Fórmulas usadas pela tela:** total correto = valor correto + serviço correto; total cobrado = valor cobrado + serviço cobrado; diferença = total correto − total cobrado (valor positivo: cobrar do cliente; negativo: devolver); volume recuperado = consumo regular − consumo irregular. Os valores corretos são calculados fora do sistema e digitados.

### 12.4. Análises Pendentes (`ControleAnalises`)

1. **Importação de Relatórios.** Três campos de upload (`.csv`, `.xlsx` ou `.xls`): Relatório **OP00002** (obrigatório), **989 Cliente** e **989 CAJ**. O botão de processamento só habilita com a OP00002 carregada. Com a conexão do Sansys configurada, aparece também **Buscar do Sansys**, que dispensa as planilhas. O campo **Padronizações desde** limita a busca das padronizações (padrão: um ano atrás); as análises em aberto vêm todas.
2. **Indicadores e Monitoramento Detalhado.** Cartões com o total de análises, as padronizadas e as vencidas, mais um quarto indicador, e uma barra de proporção. A tabela lista todas as análises, da mais atrasada para a mais recente, com filtros (busca global, código, status do cliente, situação da OS, responsável, situação) e ordenação clicável nas colunas: data de abertura, código, matrícula, status do cliente, status da CAJ, situação da OS, padronizado, dias transcorridos, dias de atraso, situação e funcionário.

**Códigos acompanhados:** 426, 427, 1010, 3769, 20000, 20001, 20002 e 20003. Análises de outros códigos são ignoradas.

**Cálculo do atraso (desde dezembro/2026).** O prazo depende do código (`PRAZOS_SERVICO`, em `utils/controleAnalises.ts`):

| Código | Prazo | Contagem | Atraso |
| --- | --- | --- | --- |
| 426 | 90 | dias úteis | (decorridos − prazo) + 1 |
| 427 | 15 | dias úteis | (decorridos − prazo) + 1 |
| 1010 e 3769 | 1 | dias úteis | (decorridos − prazo) + 1 |
| 20000, 20001, 20002 e 20003 | 15 | dias corridos | decorridos − prazo |

A coluna **Decorridos** mostra os dias entre a abertura e hoje, com a unidade (“úteis” ou “corridos”); o dia da abertura é o dia 0. Passando do prazo, a situação é *Vencida*; caso contrário, *No Prazo*. O “+1” nos dias úteis é regra de negócio confirmada pela CAJ: com prazo de 15 dias úteis e 16 decorridos, o atraso é 2. Nos dias corridos não há “+1”: aberta em 01/12, o prazo vai até 16/12, e em 17/12 o atraso é 1 dia. Até dezembro/2026, os códigos 20000 a 20003 tinham prazo de 1 dia útil; de 14 a 16/12/2026, os 15 dias corridos foram aplicados por engano a todos os códigos. Os prazos dos resultados salvos no navegador são recalculados sempre que a tela, ou a importação de casos em outra tela, lê esses resultados.

**Data de abertura ilegível.** Se a data de abertura não puder ser lida no formato DD/MM/AAAA (vazia, número de série do Excel, formato americano etc.), o prazo não é calculado: a situação é *Data inválida*, os dias transcorridos aparecem como “—” e um aviso acima dos indicadores mostra quantas análises estão nessa condição. Elas têm filtro próprio na coluna Situação, ficam entre as vencidas e as no prazo na ordem inicial e vão para o fim ao ordenar pela data.

**Regra de “padronizada”.** Desde 03/11/2026, uma análise é marcada como padronizada quando **pelo menos uma** das condições é verdadeira:

1. o status do cliente (planilha 989) contém pendente, programado ou para reprogramar;
2. a OS está “encerrado - executado” na planilha da CAJ (344v3setor) **e** o código de encerramento está entre os 19 aprovados: 14201, 14203, 14211, 14213, 14231, 14233, 14254, 14261, 14271, 14601, 14603, 14604, 14605, 14631, 14633, 14654, 14901, 14903 e 14931.

Quando uma matrícula aparece em várias linhas, vale, na planilha do cliente, a primeira linha com um dos três status acima; na da CAJ, só contam as linhas com código aprovado, e a “encerrado - executado” tem preferência.

### 12.5. Ouvidoria e Recursos (`ProcessoOuvidoria`)

O cabeçalho tem a Calculadora de Dias Úteis e o botão Limpar. A tela tem cinco blocos, com a numeração ajustada conforme o caso.

1. **Dados Globais da Manifestação:** morador (nome padronizado por `formatName`), matrícula, tipo de manifestação, nº do processo, nº do Auto de Infração, funcionário (busca por nome ou matrícula), data de emissão da fatura e data da manifestação. Com as duas datas, a tela avisa se o recurso está dentro ou fora do prazo de 30 dias úteis, ou se a manifestação é anterior à fatura.
2. **Tipo de Infração (Objeto):** alterna **Recurso** e **Não é recurso** e escolhe o enquadramento (leitura, serviço, corte, hidrômetro, by-pass, clandestina, LA padronizada, LA cadastral, prorrogação, termo de prorrogação). Para serviço, escolhe-se impedimento voluntário ou involuntário; para corte, cavalete ou ramal. Com a origem **Ouvidoria CAJ** e **Recurso** marcado, os pareceres de leitura, serviço (voluntário e involuntário) e violação de corte usam o mesmo texto do Recurso; só o cabeçalho muda para “À Ouvidoria / Protocolo / Morador cadastrado / Matrícula”.
3. **Veredicto Final e Conclusão** (ou **Análise de Defesa**): botões **Deferir**, **Deferir Parcialmente** e **Indeferir**, com perguntas de apoio conforme a escolha (motivo do deferimento, fato novo, fatura quitada, houve defesa prévia, foi multado). Em LA padronizada, atualização cadastral e prorrogação, este bloco não aparece, porque os textos não citam defesa prévia. No **Termo de Prorrogação de Prazo** há só **Deferir** e **Indeferir**; ao deferir, a tela pede a data de recebimento do A.I. e os dias concedidos (30, 60 ou 90 dias úteis) e mostra o novo prazo, com aviso se ele já passou.
4. **Variáveis e Datas da Irregularidade:** mostra apenas os campos que o template escolhido usa (datas de geração do AI, constatação, recebimento do AR, aplicação da sanção, decisão anterior; meses sem acesso; protocolo do serviço; recebedor; referência da fatura; dados da defesa prévia). No termo de prorrogação, este bloco não aparece.
5. **Revisão e Exportação:** gera o parecer (campos obrigatórios: matrícula, nº do processo e, quando houver botões de decisão, a decisão e as perguntas de apoio; o que falta é listado abaixo do botão), mostra a pré-visualização editável e exporta em PDF ou Word.

O painel recolhível **Tratativas de Resposta – Guia Sansys** orienta o pós-decisão. O operador informa canal de resposta (e-mail, telefone ou ambos), contatos, se aplica a IN 83/2025, se a fatura foi alterada, se há restituição de multa e o tipo de indeferimento, e o painel mostra, em blocos editáveis e copiáveis (`EditableCopyBlock`): o texto de encerramento no Sansys (cód. 3773), a geração do cód. 426 (prorrogação de prazo, com o status da multa), a alteração de fatura (cód. 10024/10082, com vencimento da nova fatura 20 dias úteis após a decisão), o e-mail de resposta ao cliente e a abertura do cód. 1073 para contato ativo (cód. 1170). Há também lembretes de anexos (PDF do parecer em todos os casos; PDF da fatura corrigida nos retornos por telefone).

### 12.6. Usuários (`GerenciarUsuarios`, só administradores)

Tabela com nome, login, perfil (etiqueta **Admin** ou **Usuário**) e status (**Ativo** ou **Inativo**), com botão para atualizar a lista e **Novo usuário**. Cada linha tem as ações **Editar** (nome e perfil), **Redefinir senha**, **Desativar/Reativar** e **Excluir**, que abrem formulários no `Modal`. As ações de desativar e excluir ficam bloqueadas na linha do próprio administrador. As regras de validação são as do back-end (seção 5.6).

## 13. Fluxo de decisão da Ouvidoria

### 13.1. Como o parecer é montado

`handleGenerateParecer` escolhe o template pela combinação **é recurso? × tipo de caso × decisão**, preenche as variáveis e substitui campos vazios por marcadores como `[DATA GERAÇÃO AI]`, para o operador completar. Nos casos com botões de decisão (leitura, serviço, corte e termo de prorrogação), a decisão começa vazia e o operador precisa escolhê-la. Nos demais casos ela assume “deferir” automaticamente; para o guia Sansys vale `resultado`, que trata hidrômetro, by-pass e clandestina como indeferimento e a prorrogação à parte (PA-32 e PA-33). Em deferimento parcial, o texto termina com o lembrete em vermelho `<adicionar fato novo ao processo>`.

Trechos que exigem julgamento humano são marcados com `[EDIÇÃO PECULIAR]` ou com texto entre colchetes e devem ser revisados antes da assinatura.

### 13.2. Tipos de caso

| Tipo | Dispositivo (Res. ARIS 019/2019, Art. 144) | Observações |
| --- | --- | --- |
| `leitura` | inciso XII | Impedimento de acesso para leitura; informa meses sem acesso |
| `servico` | inciso XII | Impedimento voluntário ou involuntário para execução de serviços |
| `corte_cavalete` | inciso X (cavalete) ou XXII (ramal) | Violação de corte; pergunta se houve multa |
| `hd` | inciso VI | Danificação do hidrômetro |
| `bypass` | inciso V | Derivação antes do hidrômetro |
| `clandestina` | inciso VII | Ligação clandestina |
| `la_padronizada` | – | Cliente padronizou e pede cancelamento das multas |
| `la_cadastral` | – | Cliente atualizou o cadastro e pede cancelamento da multa |
| `prorrogacao` | – | Cliente pede prazo para padronizar, antes da sanção |
| `termo_prorrogacao` | – | Recurso que pede mais prazo para padronizar; termo curto de deferimento ou indeferimento |

As opções do campo **Qual foi o fato gerador?** dependem da resposta a **É recurso?**. Com **Sim**: leitura, serviço, corte, hd, by-pass, clandestina e termo de prorrogação. Com **Não**: leitura, serviço, LA padronizada, LA cadastral e prorrogação. Violação de corte só existe para recurso, porque não há template para “Não é recurso”. Ao trocar a resposta, o tipo volta para leitura. Se a sessão tiver guardado “Não é recurso” com corte, a tela também volta para leitura.

### 13.3. Template por situação

| Situação | Resultado |
| --- | --- |
| **Recurso**, leitura ou serviço, **deferir** por *LA padronizada* | Texto curto: exclusão das multas pela IN 83/2025 e fatura corrigida em anexo ou, se a fatura foi quitada, orientação para pedir a restituição |
| **Recurso**, leitura ou serviço, **deferir** por *fato novo* | Quatro variações (notificado ou multado; no serviço, voluntário ou involuntário). Inclui os dados da defesa prévia, se houver; quando multado e a fatura foi quitada, orienta a restituição por e-mail; encerra com as vantagens da caixa padrão |
| **Recurso**, leitura ou serviço, **parcial** | Exclui as multas pela IN 83/2025, trata a fatura (quitada: restituição; não quitada: corrigida; pendente: não cita fatura), prorroga a padronização por 60 dias úteis e lista os passos para padronizar |
| **Recurso**, leitura ou serviço, **indeferir** | Ratifica a decisão. Compara o pedido de revisão com o prazo de 30 dias úteis da IN 83/2025, com as datas calculadas; só diz “fora do prazo” quando as datas confirmam (PA-34) |
| **Recurso**, corte, **deferir** | Dois formatos: “DEFERIR a manifestação” (apenas notificado) ou “RETIFICAR... RETIRANDO a(s) penalidade(s)” (multado). Texto no singular ou plural conforme haja padronização; cita o inciso X ou XXII. Multado: fatura corrigida ou, se quitada, orientação para pedir a restituição |
| **Recurso**, corte, **parcial** | Confirma a violação do corte (com imagens), retira só a multa de não padronização (multado: fatura corrigida; se quitada, restituição dessa multa; se pendente, não cita fatura) e prorroga o prazo por 60 dias úteis |
| **Recurso**, corte, **indeferir** | Ratifica a decisão anterior e mantém a sanção; orienta parcelamento por e-mail |
| **Recurso**, hd, by-pass ou clandestina | Texto único de manutenção das penalidades, com campos de veredicto a completar |
| **Recurso**, termo de prorrogação, **deferir** | Termo curto: objeto, decisão e prorrogação de 30, 60 ou 90 dias úteis além dos 90 iniciais, com a data do novo prazo |
| **Recurso**, termo de prorrogação, **indeferir** | Termo curto: objeto e decisão |
| **Não é recurso**, leitura ou serviço | Parecer à Ouvidoria em cinco partes (I – Dos Fatos a V – Conclusão), com versão de revisão (deferir ou parcial) e de ratificação (indeferir) |
| **Não é recurso**, LA padronizada, LA cadastral ou prorrogação | Textos curtos (cancelamento de multa ou nova prorrogação de 60 dias úteis, contados da data da decisão) |

Se houve defesa prévia (exceto em LA padronizada, LA cadastral, prorrogação e termo de prorrogação, que não a citam), a tela pede data e protocolo da defesa e do indeferimento, e o texto inclui o parágrafo padrão com a citação do Art. 144.

## 14. Prazos e regras de negócio

Todos os prazos são em **dias úteis** (sem sábados, domingos, feriados e emendas cadastrados em `dates.ts`), exceto o dos códigos 20000 a 20003 nas Análises Pendentes, em dias corridos.

| Prazo | Valor | Onde aparece |
| --- | --- | --- |
| Defesa contra o Auto de Infração | 15 dias úteis | Texto fixo do Auto de Infração |
| Padronização após a infração | 90 dias úteis | Cláusulas “Multa + Padronização” (Art. 144, § 3º) |
| Atualização cadastral | 15 dias úteis | Código 20013 |
| Revisão da fatura pela IN 83/2025 | 30 dias úteis a partir da emissão da fatura | Aviso de prazo e texto de indeferimento da Ouvidoria |
| Prorrogação da padronização | 60 dias úteis a partir de hoje | Pareceres de deferimento parcial e prorrogação (`get60BusinessDaysFromToday`) |
| Termo de prorrogação | Recebimento do A.I. + 90 dias úteis + 30, 60 ou 90 dias úteis | Termo deferido e guia Sansys (`novoPrazoTermo`) |
| Vencimento da nova fatura | 20 dias úteis após a decisão | Guia Sansys |
| Análises (Controle) | Conforme o código: 426, 90; 427, 15; 1010 e 3769, 1 dia útil; 20000 a 20003, 15 dias **corridos** (seção 12.4) | Análises Pendentes |

Observações:

- Os textos dizem que a prorrogação conta “a partir da data desta decisão”, e o código conta 60 dias úteis a partir de **hoje**. A CAJ confirmou que as duas coisas estão certas: o parecer é gerado no dia da decisão, então a data da decisão é a data de hoje (PA-23).

## 15. Segurança e privacidade

- **Dados pessoais no navegador.** A base de clientes (nome, endereço, matrícula) fica no IndexedDB, e as matrículas e nomes de funcionários das análises, no `localStorage`. Os dois são apagados ao clicar em **Sair** e descartados depois de 7 dias sem atualização (seção 9.3). Em computadores compartilhados, oriente os usuários a sempre clicar em Sair.
- **Autenticação.** Exceto `POST /api/auth/login`, todas as rotas exigem token JWT (`requireAuth`), e a gestão de usuários exige perfil de administrador (`requireAdmin`). As senhas são guardadas só como hash bcrypt. O token vale 8 horas por padrão e fica no `localStorage` (`caj_auth_token`), por isso continua valendo em outras abas e depois de fechar o navegador, até vencer ou o usuário sair. A API só aceita chamadas do navegador vindas das origens permitidas (`CORS_ORIGINS`).
- **Segredos do servidor.** `JWT_SECRET`, `DATABASE_URL` e `ENCRYPTION_KEY` ficam só nas variáveis de ambiente (Vercel ou `.env` local, fora do Git).
- **Chave do Gemini.** Cada usuário cadastra a própria em “Minha chave do Gemini”. Ela vai uma vez ao servidor, é guardada cifrada no banco (AES-256-GCM com `ENCRYPTION_KEY`) e nunca volta ao navegador. O Redator apaga a `redator_apiKey` que versões antigas deixavam no `sessionStorage`. Quem tiver acesso ao banco sem a `ENCRYPTION_KEY` não consegue ler as chaves.
- **Documentos gerados.** Os arquivos não são gravados no servidor; são devolvidos na própria resposta e baixados no navegador.
- **Lista de funcionários.** Fica no back-end e só é entregue a usuários logados (`GET /api/funcionarios`). Não aparece no JavaScript publicado do front-end.
- **Limites de requisições** (`express-rate-limit`; PA-28 e PA-31). Os dois respondem 429 com mensagem em português no campo `detail` e com os cabeçalhos `RateLimit` e `Retry-After`; o front-end mostra a mensagem e não encerra a sessão (só a 401 encerra).
  - **Login** (`middlewares/limiteLogin.js`): no máximo 10 tentativas erradas a cada 15 minutos por **IP + usuário** (o usuário em minúsculas, como é guardado). Login certo não conta. Passando do limite, aquele usuário naquele IP recebe “Muitas tentativas de login sem sucesso. Aguarde N minutos e tente de novo.” até a janela acabar, mesmo com a senha certa. A contagem inclui o usuário porque, no escritório da CAJ, todos saem para a internet com o mesmo IP: contando só por IP, os erros de uma pessoa bloqueariam o login de todas. Quem trabalha de casa tem IP próprio.
  - **Rotas logadas** (`middlewares/limiteApi.js`, antes do `requireAuth`, que consulta o banco a cada requisição): no máximo 300 requisições a cada 5 minutos **por sessão** (pelo token de login, guardado só como resumo SHA-256), para o escritório não dividir um único limite; requisições sem token contam por IP. Passando do limite: “Muitas requisições em pouco tempo. Aguarde N minutos e tente de novo.”. A rota de login não entra nessa conta.
  - A contagem fica na memória de cada instância da função na Vercel, então os limites são aproximados; para um limite exato, a contagem teria de ficar no banco. Para ler o IP real, o Express confia no proxy da Vercel (`trust proxy` = 1) quando a variável `VERCEL` existe. No Docker, a variável `TRUST_PROXY` faz o mesmo com o Nginx do site. Sem nenhuma das duas, o `X-Forwarded-For` é ignorado.
- **Verificação automática no GitHub (PA-29).** Ativada em *Settings → Advanced Security* do repositório `MarieleV/Notificacao-CAJ` (só a cópia do GitHub é analisada, não a do Gitea interno; mantenha a `develop` e a `main` enviadas com `git push origin`):
  - **Dependabot:** *Dependency graph*, *Dependabot alerts*, *Malware alerts*, *Dependabot security updates* e *Grouped security updates* (um pull request por pasta). Os pull requests do Dependabot vão para a `main`, que é o branch padrão; pelo gitflow, não faça o merge deles direto na `main`: refaça a mesma atualização numa branch criada a partir da `develop` e feche o pull request. O `xlsx` não vem do npm (veja abaixo) e não é acompanhado pelo Dependabot.
  - **Secret Protection** e **Push protection:** o GitHub procura senhas e chaves no repositório e recusa o `git push` de um commit que contenha uma. Se isso acontecer, não force: tire a chave do código e troque-a.
  - **CodeQL** (*Default setup*, conjunto *Default*, JavaScript/TypeScript): roda a cada push e pull request para a `main` e para branches protegidos e uma vez por semana. **Copilot Autofix** só sugere correções para os alertas do CodeQL. As opções de *AI Scan* e *Agentic autofix* ficam desligadas, porque consomem créditos pagos.
  - **Private vulnerability reporting:** canal privado para alguém relatar uma falha sem abrir uma issue pública.
  - Os resultados ficam na aba **Security and quality** do repositório (*Dependabot*, *Code scanning* e *Secret scanning*). A `develop` e a `main` são branches protegidos pela regra **Proteger develop e main** (*Settings → Rules → Rulesets*: só *Restrict deletions* e *Block force pushes*), e por isso o CodeQL analisa as duas. A regra não exige pull request nem verificações: o merge das branches de trabalho na `develop` continua sendo feito no computador, e a passagem da `develop` para a `main`, por pull request no GitHub. Se um `git push` da `main` for recusado com “fetch first”, é porque a `main` do GitHub tem um merge feito pelo site que a local não tem: rode `git pull --no-rebase origin main` antes, e nunca use `--force`.
- **Pendências de segurança (dezembro/2026).** Nenhuma. As falhas nas bibliotecas do back-end (PA-25), no `react-router` (PA-26), no `xlsx` (PA-27) e nas ferramentas de desenvolvimento do front-end (PA-30) e a falta de limites de requisições (PA-28 e PA-31) foram corrigidas, e a verificação automática no GitHub foi ativada (PA-29); o `npm audit` completo está zerado nas duas pastas. Para conferir de novo, rode `npm audit --omit=dev` (só o que vai para produção) e `npm audit` (inclui as ferramentas de desenvolvimento) em cada pasta.
- **Leitor de planilhas (`xlsx`).** Vem do site do próprio SheetJS (`https://cdn.sheetjs.com/xlsx-0.20.3/xlsx-0.20.3.tgz`), e não do npm, onde o pacote parou na versão 0.18.5, com falhas. Por isso o `npm outdated` e o Dependabot não avisam de versões novas: confira de tempos em tempos em cdn.sheetjs.com e, para atualizar, troque o endereço no `package.json` com `npm install https://cdn.sheetjs.com/xlsx-<versão>/xlsx-<versão>.tgz`.
- **Repositório.** O `.env` não deve ser versionado, mesmo vazio. Confirme que a divulgação pública do projeto está autorizada pela CAJ e que o link público não expõe dados internos.

## 16. Execução local e deploy

**Pré-requisitos:** Node.js, npm e um banco Postgres (o projeto usa o Supabase).

**Back-end** (`backend-caj`):

```bash
cd backend-caj
npm install
cp .env.example .env   # preencher DATABASE_URL, JWT_SECRET e ENCRYPTION_KEY
npm run criar-admin -- admin "Nome do Administrador" "SenhaForte123"   # só na primeira vez
npm run dev            # com recarga automática; ou npm start
```

A API escuta na porta 3000 (ou `PORT`). Para gerar um `JWT_SECRET`: `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"`. O passo a passo completo está em `backend-caj/INFO.md`.

**Front-end** (`front-end`):

```bash
cd front-end
npm install
npm run dev         # desenvolvimento
npm run build       # gera a versão de produção
```

O Vite define o alias `@` para `src`.

**Com Docker** (sistema completo: site, API e banco de usuários)

Precisa só do Docker com Docker Compose. Na raiz do projeto:

```bash
cp .env.example .env              # preencher POSTGRES_PASSWORD, JWT_SECRET e ENCRYPTION_KEY
docker compose up -d --build      # constrói e sobe tudo
docker compose exec backend node scripts/criar-admin.js admin "Nome do Administrador" "SenhaForte123"   # só na primeira vez
```

O sistema abre em `http://localhost:8080`. Outros comandos:

| Comando | Para quê |
| --- | --- |
| `docker compose ps` | Ver se os três contêineres estão *healthy* |
| `docker compose logs -f backend` | Acompanhar as mensagens da API |
| `docker compose up -d --build` | Aplicar mudanças no código |
| `docker compose down` | Parar tudo; os usuários continuam salvos |

**Cuidado:** `docker compose down -v` apaga também o banco de usuários.

- O `.env` da raiz vale só para o Docker. Os de `backend-caj` e `front-end` continuam valendo para rodar sem ele e não entram nas imagens.
- Só o site abre uma porta, e por padrão só para o próprio computador. No servidor, defina `ENDERECO=0.0.0.0`.
- O banco do Docker começa vazio: os usuários do Supabase não aparecem nele.
- `GET /api/saude` diz se a API está no ar (usado pelo Docker); não exige login nem consulta o banco.

**Pontos de atenção para quem for rodar o projeto:**

- Por padrão, o front-end chama a API de produção. Para testar o back-end local, defina `VITE_API_URL=http://localhost:3000/api` no `.env` do front-end (veja `.env.example`).
- Sem `ENCRYPTION_KEY`, ninguém consegue salvar a chave do Gemini. Em bancos criados antes desta versão, rode no SQL Editor do Supabase: `ALTER TABLE usuarios ADD COLUMN IF NOT EXISTS gemini_api_key_enc TEXT;`
- Sem `DATABASE_URL` e `JWT_SECRET`, ninguém consegue fazer login.
- Publicação: dois projetos na Vercel, um para cada pasta. O back-end usa o `vercel.json` existente e precisa das variáveis de ambiente da seção 5.7.
- Está planejada a mudança para um servidor interno da CAJ, com dados vindos direto do Sansys (seção 19). As variáveis `SANSYS_*` já existem nos `.env.example` e podem ficar vazias.

## 17. Pontos de atenção e dívida técnica

Lista de problemas e riscos encontrados na leitura do código, em três faixas de prioridade. Os itens marcados como *a confirmar* dependem de teste ou de verificação no ambiente real.

**Situação em dezembro/2026:** 77 itens resolvidos (PA-01, 02, 03, 04, 05, 06, 07, 08, 09, 11, 12, 13, 14, 15, 16, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32, 33, 35, 36, 37, 38, 39, 40, 41, 42, 43, 44, 45, 46, 47, 51, 52, 53, 54, 55, 56, 57, 58, 59, 60, 61, 62, 67, 69, 70, 71, 72, 74, 75, 76, 77, 78, 79, 80, 83 e 84, mais os PA-34, 48, 50, 63, 64, 65 e 66, respondidos pela CAJ em 17/12/2026) e 6 abertos, todos à espera da CAJ (PA-10, 49, 68, 73, 81 e 82). O PA-10 já foi resolvido em parte (seção 17.5) e depende da CAJ revisar os textos novos de defesa. Os itens PA-32 a PA-49 vieram da revisão da tela **Ouvidoria e Recursos** de 15/12/2026, que gerou os pareceres de 64 combinações de caso, decisão e defesa prévia, com dados fictícios; o PA-49 depende de resposta da CAJ. Os downloads em Word e PDF não fizeram parte dessa revisão. Os itens PA-51 a PA-66 vieram da revisão da tela **Retorno de Defesa** de 16/12/2026, que gerou os 25 modelos com dados fictícios, com Word e PDF; a aparência dos arquivos não foi conferida. Os itens PA-69 a PA-81 vieram da revisão da tela **Tabela de Multas** de 16/12/2026, com dados fictícios; as somas foram conferidas com 60 meses de valores aleatórios e estavam certas.

### 17.1. Prioridade alta (podem gerar documento ou cálculo errado, ou expor o sistema)

| ID | Onde | Problema | Sugestão |
| --- | --- | --- | --- |
| PA-10 | `defesas.ts` | Os textos novos de defesa (20402 HD, 20011, 20012 e 20013) ainda não foram revisados pela CAJ | CAJ revisar os textos (seção 17.5) |

### 17.2. Prioridade média

| ID | Onde | Problema | Sugestão |
| --- | --- | --- | --- |
| PA-49 | `useProcessoOuvidoria` | Violação de corte, indeferir, apenas notificado: o texto diz “MANTENDO a sanção aplicada”, mas não houve multa | CAJ confirmar o texto |
| PA-68 | `defesas.ts` | O 20401 (desperdício de água no racionamento) cita o inciso XIII com o trecho “quando estas possam afetar a eficiência dos serviços”, igual ao do inciso I (20400) | Conferir com o texto oficial da Resolução se o trecho pertence ao inciso XIII |
| PA-73 | `useCalculadoraMulta`, `CalculadoraMulta` | Quando o cliente pagou a mais, o laudo diz “Valor a ser lançado: -R$ 200,00” e o resumo da tela diz “foi cobrado apenas” um valor maior que o correto | CAJ informar a frase do laudo; o resumo da tela já pode ser corrigido |
| PA-81 | `useCalculadoraMulta` | O laudo só identifica o caso pelo nº do AI | CAJ informar se deve trazer matrícula e nome do cliente |
| PA-82 | `notificacoes.ts`, `defesas.ts` | O 20418 (violação do lacre da porta caixa ou cubículo de proteção do hidrômetro) cita o inciso XIV nas notificações e o XV no texto de defesa. Em 17/12/2026 as notificações tinham passado para o XV e voltaram para o XIV, a pedido da CAJ | CAJ confirmar se o texto de defesa também deve citar o XIV |

### 17.3. Prioridade baixa (manutenção)

Nenhum item aberto.

### 17.4. Itens resolvidos

| ID | Resolução |
| --- | --- |
| PA-01 | `useCalculadoraMulta`: o contador de ids começa depois do maior id salvo no `sessionStorage` (`syncUid`), e o laudo usa o primeiro e o último mês válidos em ordem cronológica (`getPeriodBounds`) |
| PA-02 | A calculadora legada do back-end, que nenhuma tela usava, foi removida: a rota `POST /api/calcular_multa`, o `calculatorController`, o `calculatorService`, o `formatters.js` (usado só por ela) e o `tarifas.ts` do front-end. A Tabela de Multas continua calculando tudo no navegador (seção 12.3) |
| PA-03 | A opção **Violação de Corte** foi retirada de “Não é recurso”, que não tinha template e gerava só o marcador `[COLE AQUI A VERSÃO PARA VIOLAÇÃO DE CORTE QUANDO NÃO FOR RECURSO]`. Uma sessão antiga com essa combinação volta para leitura. Se a CAJ criar o texto para esse caso, basta devolver a opção e incluir o template |
| PA-04 | Textos dos templates da Ouvidoria corrigidos: “bem civil da” → “bem como da”, “proferida Pelo Prestador” → “proferida pelo Prestador” e “regularly” → “regularmente” |
| PA-05 | Datas de abertura ilegíveis não viram mais 0 dia útil “No Prazo”: a análise fica como **Data inválida**, sem cálculo de prazo, com aviso na tela, filtro próprio e ordenação no fim da lista (seção 12.4). O “+1” no atraso foi confirmado pela CAJ como regra de negócio. Em dezembro/2026, os códigos 20000 a 20003 passaram a 15 dias corridos, sem o “+1”; os demais continuam em dias úteis (seção 12.4) |
| PA-06 | A faixa da lista de feriados (`FERIADOS_INICIO` a `FERIADOS_FIM`) é calculada da própria lista, e o sistema avisa quando um cálculo sai dela: na Calculadora de dias úteis e numa faixa no topo das telas a partir de 120 dias antes do fim da lista (seção 7.1). Continua sendo preciso **atualizar a lista todo ano**; a de 2028 deve entrar até o fim de 2027 |
| PA-07 | Regra única para o vermelho: `[EDIÇÃO PECULIAR]` e `<adicionar fato novo ao processo>` saem em vermelho no Word, no PDF (antes só o segundo) e na pré-visualização da Ouvidoria (antes só o primeiro), pela lista `RED_MARKERS` |
| PA-08 | A regra de negrito de linha inteira (`isFullBoldLine`, no `documentService`) reconhece qualquer item numerado com dois dígitos (`\d{2}\.`), numerais romanos de `I` a `XXXIX` (antes só de `I` a `V`) com travessão e, com hífen comum, só títulos em maiúsculas (`VI - CONCLUSÃO`), para não pôr em negrito os incisos citados da resolução (`V - Derivação do ramal...`) |
| PA-09 | A URL da API vem de `VITE_API_URL` e fica só em `auth.ts`; `CATEGORY_COLORS` fica só em `services/categorias.ts`; as funções `exportarParecerWord/PDF` e o tipo `ExportarParecerPayload` ficam só em `api.ts`, usados pela Ouvidoria e pelo Retorno de Defesa (o `ExportPayload` de `defesas.ts` foi removido) |
| PA-11 | Não confirmado: no repositório, `defesas.ts` não tem linhas começando com hífen nem antes de `text:` nem dentro dos textos. Era resíduo da cópia do arquivo recebido |
| PA-12 | O Controle de Análises deixou de gravar a lista filtrada e grava só quando os dados mudam; o estado do Controle e a base de clientes expiram depois de 7 dias sem atualização e são apagados ao clicar em **Sair**, junto com o `sessionStorage`; falhas ao salvar (espaço cheio) aparecem numa faixa na tela, e não só no console (seção 9.3). Os lotes continuam no `sessionStorage`, com limite de cerca de 5 MB, agora com aviso visível |
| PA-13 | A conversão dos casos do Controle de Análises em lote ficou num lugar só (`importarCasosDoControleAnalises`, seção 7.5), sem os nomes de campo alternativos que nunca eram usados; a chave, o formato e a busca da base de clientes ficaram em `baseCliente.ts` (seção 7.6). As telas continuam trocando os casos pelo `localStorage`, de propósito: o Controle salva e as outras telas leem na hora de importar |
| PA-14 | API e dados sensíveis: a API exige login (JWT); o CORS aceita só as origens de `CORS_ORIGINS` (sem `*`); a chave do Gemini é de cada usuário, guardada cifrada no banco e nunca devolvida ao navegador; a lista de funcionários saiu do front-end e é entregue por `GET /api/funcionarios`, só a usuários logados |
| PA-15 | `throwApiError` (`http.ts`) repassa o `detail` da API nas funções de `api.ts` e `defesas.ts`; os alertas de download mostram a mensagem recebida |
| PA-16 | O `vercel.json` declara `"includeFiles": ["public/**"]` no build do `@vercel/node`, e assim o `logo-docx-vale.jpg` entra no pacote da função. Confirmar após o próximo deploy que o logo aparece no Word e no PDF |
| PA-18 | O 20419 já seguia o formato padrão desde o PA-24 e não tinha problema. O 20013 é uma carta, e o prompt obrigava a IA a devolver só as 3 linhas do formato padrão, o que fazia a carta ser resumida ou reescrita e, às vezes, perder a data, o protocolo, o funcionário e a equipe. Agora o 20013 não passa pela IA: sozinho, sai a carta exata mais as linhas de identificação, sem precisar da chave do Gemini; junto com outros códigos, a carta vem inteira depois das infrações consolidadas pela IA (seção 5.3). Formato definido pela equipe em novembro/2026 |
| PA-19 | `animate-fadeIn` foi definida; o `index.html` usa `lang="pt-BR"`, tem título (“Sistema CAJ - Notificações e Multas”), descrição do sistema e ícone (o logo da CAJ); a barra lateral e o login falam em notificações “Extrajudiciais”; a página 404 continua dentro do `Layout`, mas ocupa só a área de conteúdo (`min-h-full` no lugar de `min-h-screen`); o título de cada tela passou a ser igual ao rótulo do menu; e o tema escuro sem uso (`.dark` e `@custom-variant dark`) foi removido do `theme.css` |
| PA-20 | Confirmado e corrigido no `buildInfracaoPdf`. Com 4 ou 5 códigos curtos o PDF saía certo, mas a partir de cerca de 2.800 caracteres de texto (por exemplo, 5 códigos com padronização) as bordas e o AR eram desenhados fora da página e o arquivo ficava com 3 a 16 páginas desalinhadas. Agora a fonte do texto das infrações é reduzida de 9 até 7,5 pt para tudo caber numa folha; se não couber, o quadro principal continua na página seguinte, com borda em cada página, e o Destinatário e o AR passam inteiros para a próxima página, sem corte (seção 5.4). Testado com 0, 1, 4, 5, 6, 8, 12 e 20 códigos |
| PA-21 | README reescrito conforme o código: 5 módulos mais a gestão de usuários; login, banco e variáveis `DATABASE_URL`, `JWT_SECRET`, `JWT_EXPIRES_IN` e `ENCRYPTION_KEY`; `npm run criar-admin`; `VITE_API_URL`; calculadora de dias úteis só em Retorno de Defesa e Ouvidoria; sem Date-fns, Axios e `GEMINI_API_KEY` (a chave do Gemini é de cada usuário, cadastrada no sistema) |
| PA-22 | O `funcionarioSelecionado` fixo em `null` foi removido do Redator; o `useSessionStorage` passou a reler o valor quando a chave muda, sem gravar o valor antigo na chave nova; e o `kvStorage` abre uma única conexão com o IndexedDB e a reaproveita, abrindo outra só se ela for fechada ou falhar |
| PA-23 | Não era erro: a CAJ confirmou que o parecer é gerado no dia da decisão, então o prazo de 60 dias úteis contado a partir de hoje (`get60BusinessDaysFromToday`) é o mesmo que “a contar da data desta decisão”, como dizem os textos. Código e textos ficam como estão |
| PA-24 | Código 20419 (`notificacoes.ts`): as cláusulas `clauseMulta` e `clauseMultaCP` citavam “Resolução 19/2029”; agora citam “Resolução 19/2019, alterada pela Resolução 55/2026 – ARIS” |
| PA-25 | `npm audit fix` em `backend-caj` corrigiu as 4 falhas conhecidas nas bibliotecas usadas pelo Express, mudando só o `package-lock.json` (nenhuma versão do `package.json` mudou): `proxy-addr` 2.0.7 → 2.0.8 (crítica, falsificação de IP), `body-parser` 2.2.2 → 2.4.0 e `nanoid` 5.1.11 → 5.1.16 (altas, travamento do servidor por requisição maliciosa), `qs` 6.15.2 → 6.17.1 (moderada) e `iconv-lite` 0.7.2 → 0.7.3. O `npm audit` ficou zerado. Testado com a API rodando localmente: login certo e errado, rota sem token (401), JSON malformado (400), corpo grande demais (413), lista de funcionários e download de Word e PDF |
| PA-26 | O `react-router` passou de 7.13.0 para 7.18.7, a mais recente da série 7 (continua com versão fixa no `package.json`), e o `npm audit --omit=dev` do front-end deixou de apontá-lo. As falhas corrigidas afetavam sobretudo o modo com servidor do React Router, que o sistema não usa (ele usa `createHashRouter` no navegador), mas incluíam também um redirecionamento aberto em `<Link>` e `useNavigate`. `npm run build` sem erros. Testado no navegador com o build de produção e a API simulada: redirecionamento para o login sem sessão, volta à tela pedida depois do login, os 6 itens do menu, a página 404 e o botão voltar, sem erros no console |
| PA-27 | O `xlsx` passou da versão 0.18.5 do npm, abandonada e com falhas de gravidade alta (poluição de protótipo e travamento ao ler planilha maliciosa), para a 0.20.3, a mais recente, instalada do site do SheetJS (`https://cdn.sheetjs.com/xlsx-0.20.3/xlsx-0.20.3.tgz`; o `package-lock.json` guarda o hash de integridade do arquivo). O código não mudou: o sistema só usa `XLSX.read` e `XLSX.utils.sheet_to_json`. A leitura foi comparada lado a lado nas duas versões, com planilhas de teste e as mesmas opções do Redator e do Controle de Análises: em `.xlsx` e `.xls` o resultado foi idêntico (datas, matrículas numéricas e em texto, acentos e células vazias). Em `.csv` a versão nova lê melhor: a antiga voltava as datas um dia no fuso de Brasília e lia “05/11/2026” como data americana, entregando “5/10/26”, que o Controle marcava como **Data inválida**; a nova mantém o texto como está na planilha. Testado também no navegador com o build de produção: base de clientes do Redator em `.xlsx`, `.xls` e `.csv` e relatório OP do Controle em `.xlsx` e `.csv` (com `;` e acentos), com prazos e situação calculados, sem erros no console. Como o pacote não vem do npm, o Dependabot não avisa de versões novas (seção 15) |
| PA-28 | O login passou a ter limite de tentativas: no máximo 10 erradas por IP a cada 15 minutos, com `express-rate-limit` só em `POST /api/auth/login` (`middlewares/limiteLogin.js`). Login certo não conta, e o bloqueio responde 429 com mensagem em português no formato `{ detail }`, que a tela de login já mostra. Na Vercel, o Express confia no proxy da plataforma para ler o IP real (`trust proxy` = 1, só quando existe a variável `VERCEL`). A contagem fica na memória de cada instância, então o limite é aproximado (seção 15). Testado com a API rodando localmente: 10 erradas dão 401 e a 11ª dá 429 com `Retry-After: 900`; durante o bloqueio, até a senha certa recebe 429; 20 logins certos seguidos não contam; na Vercel, cada IP tem sua contagem; rodando localmente, trocar o `X-Forwarded-For` não fura o bloqueio |
| PA-29 | A verificação automática foi ativada nas configurações do GitHub, sem mudar o código (gratuito em repositório público): Dependabot (alertas de falhas e de malware e pull requests de correção agrupados por pasta), Secret Protection com Push protection, CodeQL (*Default setup*, JavaScript/TypeScript) com Copilot Autofix e Private vulnerability reporting (detalhes e cuidados com o gitflow na seção 15). A primeira análise do CodeQL rodou na `main` de antes do PA-28 (a configuração ficou presa em “Setting up” durante uma falha do GitHub Actions em 02/12/2026) e abriu 2 alertas *Missing rate limiting* em `indexRoutes.js`: o login sem limite, já resolvido pelo PA-28, e as rotas logadas sem limite, resolvido pelo PA-31. A `develop` e a `main` foram protegidas contra exclusão e push forçado, o que também faz o CodeQL analisar a `develop` (seção 15). Ainda não há testes automatizados nem ESLint. O SonarCloud foi avaliado e ficou como opcional: vale se a equipe quiser acompanhar a qualidade do código (repetição e complexidade), mas o plano gratuito não analisa bibliotecas, não funciona com o Gitea interno e envia o código a um serviço externo, o que exige a autorização da CAJ |
| PA-31 | Origem: 2 alertas *Missing rate limiting* (gravidade alta) do CodeQL em `indexRoutes.js`. Dois ajustes: (1) o limite de login (PA-28) passou a contar por **IP + usuário**, e não só por IP, porque no escritório da CAJ todos saem com o mesmo IP e 10 erros somados de várias pessoas bloqueariam o login de todas; (2) as rotas logadas ganharam um limite geral (`middlewares/limiteApi.js`), antes do `requireAuth`, de 300 requisições a cada 5 minutos por sessão (pelo token, guardado só como resumo SHA-256), com as requisições sem token contadas por IP (seção 15). Testado com a API rodando localmente: com 10 erros de um usuário, só ele fica bloqueado (inclusive escrito com maiúsculas e espaços), e outro usuário no mesmo IP entra normalmente; uma sessão recebe 429 na 301ª requisição, enquanto outra sessão no mesmo IP e o login seguem funcionando; sem token, a 301ª dá 429; os testes do PA-25 e do PA-28 continuam iguais. Os alertas devem fechar sozinhos na próxima análise do CodeQL |
| PA-30 | As ferramentas de desenvolvimento do front-end foram atualizadas dentro das mesmas séries, com versões fixas no `package.json`: Vite 6.3.5 → 6.4.6 (o servidor de desenvolvimento deixava ler arquivos protegidos, com desvios próprios do Windows) e Tailwind CSS e `@tailwindcss/vite` 4.1.12 → 4.3.5 (a versão antiga dependia do `tar`, com várias falhas; a nova não usa mais o `tar`). O `npm audit fix` (sem `--force`) atualizou o resto (`postcss`, `nanoid`, `source-map-js`, `browserslist`, `baseline-browser-mapping`). O `npm audit` completo do front-end ficou zerado. Nada disso vai para o site publicado. Testado: `npm run build` sem erros; capturas das 8 telas (login, as 6 do menu e a 404) com o build antigo e o novo idênticas pixel a pixel; `npm run dev` abrindo todas as telas sem erros e recusando o `.env` e arquivos fora do projeto (403). Não usar `npm audit fix --force`, que pode trocar a versão principal do Vite |
| PA-35 | “foi confirmed a violação” → “foi confirmada a violação” (violação de corte, parcial) |
| PA-45 | Campos que apareciam na tela da Ouvidoria e o texto não usava. A tela deixou de mostrar: data e tipo de recebimento no recurso deferido por LA padronizada; fatura no fato novo apenas notificado (e o guia Sansys não cita mais a fatura quando o cliente foi só notificado e o recurso é deferido); data da decisão anterior no corte parcial e no corte deferido apenas notificado; protocolo do serviço quando não é recurso; e a pergunta e os dados da defesa prévia em LA padronizada, atualização cadastral e prorrogação. Em By-pass e Ligação Clandestina, o protocolo do indeferimento passou a entrar no texto e o nº do processo aparece no início (“Recurso protocolo”). Em Hidrômetro danificado, a fatura continua na tela porque o guia Sansys a usa |
| PA-46 | Português dos pareceres da Ouvidoria revisado: concordância, crase e vírgulas; saiu o “04.” solto do by-pass e foram completadas as frases da atualização cadastral e da prorrogação que terminavam em vírgula. Na violação de corte, parcial, “não é possível” virou “não é possível a exclusão”. Conferido comparando os textos de antes e depois em 84 combinações |
| PA-42 | O botão **Visualizar** da revisão do parecer volta a sair do modo de edição: o clique não tira mais o foco do texto antes da hora |
| PA-43 | Com a manifestação anterior à emissão da fatura, a tela mostra o aviso “Confira as datas”, em vez de “Dentro do prazo” |
| PA-44 | O cartão **Deferir parcialmente** passou a dizer 60 dias úteis, como o parecer |
| PA-47 | Na Ouvidoria, a matrícula do analista escolhido aparece abaixo do campo; o botão diz “.docx”, o formato que é baixado; e, enquanto faltar algo, o botão de emitir fica desabilitado e a tela lista o que falta (`pendenciasParecer`), no lugar do alerta genérico |
| PA-38 | O parágrafo da defesa prévia sai uma vez só. No fato novo ficou a versão do Art. 69, que traz a data das sanções, agora com o protocolo do indeferimento; no recurso de serviço indeferido, a que vem antes da decisão; em “não é recurso”, a da parte II |
| PA-39 | Hidrômetro danificado com defesa prévia cita o inciso VI, com a redação já usada no Retorno de Defesa (`defesas.ts`). Conferir com o texto oficial da Resolução |
| PA-40 | A pergunta “A fatura foi quitada?” também aparece no fato novo multado, e a resposta vale para o parecer e para o guia Sansys (`perguntaFaturaQuitada` e `temRestituicao`). Os pareceres de recurso que retiram multa também perguntam (PA-50) |
| PA-41 | Violação de corte, parcial, apenas notificado: o parecer e o guia Sansys não dizem mais que a fatura foi corrigida, porque ainda não há multa em fatura |
| PA-32 | Em Hidrômetro danificado, By-pass e Ligação Clandestina, o guia Sansys diz “Processo Indeferido. FAT X inalterada”, de acordo com o parecer. O guia usa `resultado`, e não a decisão gravada, que nesses casos é “deferir”. O campo da fatura passou a aparecer também em By-pass e Clandestina, porque o guia o usa; as opções da IN 83/2025 e o bloco do cód. 426 não aparecem nesses casos |
| PA-33 | Em Prorrogação, o guia Sansys diz “Prorrogado prazo da padronização até [data]”, sem citar a fatura, e mostra o bloco do cód. 426, sempre como apenas notificado |
| PA-36 | **Limpar tela** recria o guia Sansys (`versaoLimpeza`) e descarta os textos editados nele |
| PA-37 | Se os dados da tela passam a gerar uma minuta diferente da emitida, aparece o aviso “Minuta desatualizada” (`isMinutaDesatualizada`). O texto não é apagado, e o arquivo baixado leva o nome do caso em que a minuta foi emitida |
| PA-51 | Retorno de Defesa: se o código, o nº da defesa, o motivo ou a matrícula mudam depois de gerar, aparece o aviso “Texto desatualizado”. O arquivo sai com a matrícula de quando o texto foi gerado (antes saía com o texto de um cliente e o nome de outro) |
| PA-52 | O lote não trava mais quando a mesma matrícula aparece em mais de um caso: a posição vem do id do caso (`posicaoNoLote`). Vale para Retorno de Defesa, Tabela de Multas e Redigir Notificação |
| PA-53 | Retorno de Defesa: ao trocar de caso no lote, o nº da defesa, o motivo e o texto do cliente anterior são apagados, com confirmação se o texto ainda não foi baixado nem copiado. O código escolhido continua marcado |
| PA-54 | Retorno de Defesa: os campos por preencher saem em vermelho na tela, no Word e no PDF, e a tela lista o que falta. Copiar ou baixar com campo pendente pede confirmação, mas não é bloqueado |
| PA-55 | A instrução interna “Quando houver solicitação de instalação de caixa padrão...” saiu dos 20 modelos de defesa. Ficou a frase que informa a data final do prazo |
| PA-56 | Retorno de Defesa: o botão **Visualizar** volta a sair do modo de edição (mesma correção do PA-42) |
| PA-57 | Retorno de Defesa: motivo terminado em ponto não gera mais ponto duplo |
| PA-58 | Nos códigos 20410, 20417, 20011 e 20012 saiu a linha “Penalidades mantidas:”, que repetia “serão aplicadas as seguintes penalidades:”. Se a multa é mantida ou condicionada continua no PA-64 |
| PA-59 | Português dos modelos de defesa corrigido: “será aplicada multa”, “caso o usuário”, “Multa por ...” em 20408, 20409, 20413, 20416, 20418 e 20419, maiúsculas no meio da frase, “prazo em XX dias” no modelo `Prazo` e, no 20416, “restabelecimento irregular” (estava “estabelecimento”). Conferido comparando os 25 modelos antes e depois |
| PA-60 | Retorno de Defesa: a tela fala em um código só, e a lista de códigos e a calculadora fecham ao clicar fora |
| PA-61 | Retorno de Defesa: sem matrícula, o nome do arquivo usa a data local. Testado com o relógio às 22h30 |
| PA-62 | Retorno de Defesa: o 20012 tem o campo **Meses sem acesso para leitura** |
| PA-67 | No PDF dos pareceres, o espaço depois de uma palavra em negrito podia sumir (“11/2026com aplicação”). Acontecia em parágrafos de mais de uma linha. Conferido em 64 pareceres da Ouvidoria: nenhum espaço perdido entre palavras, mesmo número de páginas, e o Word não mudou |
| PA-69 | Tabela de Multas: ao trocar de caso no lote, a tela pede confirmação e apaga tabelas, dados complementares e laudos do cliente anterior |
| PA-70 | Tabela de Multas: se os valores, os dados complementares ou a matrícula mudam depois de gerar, aparece “Laudo desatualizado” |
| PA-71 | Tabela de Multas: consumo base “49,5” não vira mais 495, “10.5” não vira 105 e “1360” colado num campo em R$ entra como 1.360,00. Valor colado que não dá para entender, negativo ou com várias células é recusado com aviso |
| PA-72 | Tabela de Multas: mês em branco, incompleto, inexistente ou repetido é apontado na linha e impede gerar o laudo até ser corrigido |
| PA-34 | Recurso de leitura ou serviço indeferido com pedido dentro do prazo: a CAJ decidiu em 17/12/2026 manter o marcador `[PEDIDO DENTRO DO PRAZO: COMPLETAR O MOTIVO DO INDEFERIMENTO]`, para o analista descrever o que é próprio de cada processo |
| PA-63 | O prazo para padronizar no 20402 e no 20402 HD é de 90 dias úteis (CAJ, 17/12/2026): a defesa dos dois e a notificação só multa do 20402 HD, que diziam só “90 dias”, passaram a dizer “dias úteis” |
| PA-64 | A CAJ informou em 17/12/2026 que, em serviço e leitura, quem padroniza no prazo não paga a multa, e em by-pass, ligação clandestina e violação de corte a multa é sempre cobrada. Os textos ficam como estão |
| PA-65 | A multa por recusa de atualização cadastral do 20419 passou de R$ 480,80 para R$ 501,28 (CAJ, 17/12/2026) |
| PA-66 | A CAJ decidiu em 17/12/2026 manter o nome “Impedimento para execução de serviços” no modelo `Prazo` |
| PA-74 | Tabela de Multas: os laudos, mesmo editados, ficam salvos ao ir para outra tela e voltar (`calc_waterReportText`, `calc_sewageReportText` e os laudos como foram gerados, no `sessionStorage`) |
| PA-75 | Tabela de Multas: se o laudo tem dado complementar por preencher (`[Nº do AI]`, `[data]`, `[consumo]` ou `[MM/AAAA]`), a tela avisa o que falta e copiar pede confirmação (`pendenciasDoLaudo`) |
| PA-76 | Tabela de Multas: consumo irregular maior que o regular mostra aviso na linha, porque o volume recuperado do mês fica negativo. O laudo continua podendo ser gerado |
| PA-77 | Tabela de Multas: totais e diferenças são arredondados para centavos (`centavos`); diferença zero aparece como “R$ 0,00” e “sem diferença” |
| PA-78 | Tabela de Multas: o resumo diz “No mês de irregularidade apurado” quando há um mês só, e o laudo sem consumo informado diz “[consumo] m³” |
| PA-79 | Tabela de Multas: os campos se chamam “Data da retirada da irregularidade”, “Maior consumo após a regularização (m³)” e “Mês de referência desse consumo”, como no laudo |
| PA-80 | Tabela de Multas: ao gerar um período, as linhas são ordenadas por mês (`ordenarPorMes`); as de mês em branco ou inválido ficam no fim |
| PA-83 | Ouvidoria: os pareceres de recurso de violação de corte (deferir, parcial e indeferir) diziam que o A.I. foi entregue “por Correios”; agora dizem “pelos Correios” (ou “pelos Fiscais da CAJ”), como os demais recursos |
| PA-84 | Ouvidoria, recurso deferido parcialmente (leitura, serviço e violação de corte multado): a pergunta “A fatura foi quitada?” ganhou a opção **Fatura Pendente**, para quando a fatura com as multas ainda não foi emitida. Nela, o parecer e o guia Sansys não citam fatura e o campo **Fatura (Competência)** não aparece (`isFaturaPendente`) |
| PA-48 | Prorrogação: o parecer diz que os 60 dias úteis contam “da data desta decisão”, como informou a CAJ em 17/12/2026 e como já era feito no cálculo (antes dizia “do prazo de vencimento constante no Auto de Infração”). No “não é recurso” deferido por LA padronizada, a CAJ decidiu manter o texto |
| PA-50 | Nos pareceres de **recurso** que retiram multa já lançada em fatura (leitura ou serviço deferido por LA padronizada; violação de corte multado, deferida ou parcial), a tela pergunta “A fatura foi quitada?”. Quitada, o parecer orienta pedir a restituição pelo e-mail atendimento@aguasdejoinville.com.br; não quitada, diz que a fatura foi corrigida, como antes. O guia Sansys segue a mesma resposta. Os de “não é recurso” ficam como estão, por decisão da CAJ de 17/12/2026. Conferido em 68 pareceres: com “não quitada”, só a prorrogação mudou |

### 17.5. Itens resolvidos em parte

Continuam abertos na seção 17.1 pelo que falta.

| ID | O que já foi feito | O que falta |
| --- | --- | --- |
| PA-10 | A categoria “Acesso” passou a ser `acesso`. A CAJ confirmou que o valor da multa de padronização e o inciso do modelo `Prazo` (marcador `$$$$$$$$$$$`) são preenchidos pelo funcionário que faz o cálculo; por isso o 20400 deixou de trazer R$ 480,40 fixo e passou a usar `R$ XXX,XX`, como os demais templates. O valor do 20419 é outra multa (recusa de atualização cadastral), não a de padronização; desde 17/12/2026 é R$ 501,28 (PA-65). As bibliotecas foram unificadas: `INFRACTION_CODES` é a fonte única de códigos, títulos e categorias, e o Retorno de Defesa passou a ter os mesmos 24 códigos do Redigir Notificação (antes 20), com textos novos para 20402 HD, 20011, 20012 e 20013 e o 20402 separado do 20402 HD (seção 6.3). O 20419 ganhou o marcador do motivo, que antes era ignorado nesse código. As notificações do 20418 citam o inciso XIV: a troca para o XV feita em 17/12/2026 foi desfeita no mesmo dia, a pedido da CAJ (PA-82) | A CAJ revisar os textos novos de defesa |

## 18. Glossário

| Termo | Significado |
| --- | --- |
| **CAJ** | Companhia Águas de Joinville, prestadora do serviço |
| **ARIS** | Agência Reguladora; a Resolução ARIS nº 019/2019 define as infrações (Art. 144) e o acesso à ligação (Art. 69) |
| **IN 83/2025** | Instrução Normativa CAJ que permite rever multas por não padronização e prorrogar o prazo |
| **AI** | Auto de Infração |
| **Padronização / caixa padrão** | Adequação da ligação de água ao padrão técnico da CAJ, com instalação da caixa padrão |
| **Cavalete / ramal** | Estruturas da ligação de água; o corte pode ser feito em uma ou na outra |
| **HD** | Hidrômetro |
| **By-pass** | Derivação do ramal antes do hidrômetro |
| **AR** | Aviso de Recebimento dos Correios |
| **LA** | Ligação de água (“LA padronizada”, “LA cadastral”) |
| **Sansys** | Sistema comercial da CAJ, origem das planilhas e destino das tratativas |
| **K1** | Fator de complexidade do esgoto, por atividade do imóvel |
| **OP00002, 989** | Relatórios do Sansys usados no Controle de Análises |
| **Cód. 426, 3773, 10024/10082, 1073/1170** | Códigos de serviço usados na guia de tratativas da Ouvidoria (prorrogação, encerramento, alteração de fatura e contato ativo) |

## 19. Evolução planejada: Docker, servidor interno e dados do Sansys

**Situação em dezembro/2026:** a etapa 1 (Docker) está pronta; na etapa 2, o código está pronto e testado com dados fictícios, e falta validar na réplica, o que depende da TI; a etapa 3 ainda não começou.

> Este arquivo está num repositório público. Não registre aqui endereços internos, usuários, senhas, tokens nem a estrutura do banco do Sansys.

### 19.1. Objetivo

1. Trocar o upload das planilhas do Sansys por consultas diretas à **réplica** do banco (PostgreSQL), só para leitura.
2. Hospedar o sistema num **servidor interno da CAJ**, com Docker. A réplica só responde na rede interna, e a Vercel não a alcança.

O sistema já usa PostgreSQL para os usuários (seção 5.6), então não há troca de tecnologia de banco. Serão **duas conexões separadas**: a do banco do sistema (leitura e escrita) e a da réplica do Sansys (só leitura).

```
Navegador ──► Nginx (site + /api) ──► Back-end (Node) ──┬──► PostgreSQL do sistema (usuários)
                                                        ├──► Réplica do Sansys (só leitura)
                                                        └──► Google Gemini (internet)
```

Nginx, back-end e PostgreSQL do sistema rodam em contêineres. A réplica continua sob responsabilidade da TI.

### 19.2. Etapa 1: Docker (concluída em 08/12/2026)

Não depende da rede da CAJ. Pode ser feita e testada em qualquer computador com Docker.

- [x] **Back-end:** criar o `Dockerfile` de `backend-caj`, incluindo a pasta `public` (logo do Word e do PDF) e o fuso `America/Sao_Paulo`.
- [x] **Front-end:** criar o `Dockerfile` de `front-end`, que gera o build e o entrega pelo Nginx. O `VITE_API_URL` é gravado no build; usar `/api`, com o Nginx repassando as chamadas ao back-end.
- [x] **`docker-compose.yml`:** subir site, back-end e PostgreSQL, com volume para os dados do banco. Só o Nginx deve ficar acessível de fora.
- [x] **`.dockerignore`** nas duas pastas, para que `.env` e `node_modules` não entrem nas imagens.
- [x] **SSL do banco (`src/db/pool.js`):** hoje o SSL só é desligado para `localhost` e `127.0.0.1`, o que impede a conexão com o contêiner do banco. Passar a controlar por variável de ambiente, mantendo o comportamento atual quando ela não existir.
- [x] **IP dos usuários (`src/index.js`, `limiteLogin.js` e `limiteApi.js`):** hoje o back-end só confia no proxy quando existe a variável `VERCEL`. Atrás do Nginx, todos os usuários pareceriam ter o mesmo IP. Criar uma variável própria para isso.
- [x] **Tempo limite do Nginx:** ajustar para a geração com IA, que pode fazer novas tentativas (seção 5.3).
- [x] **Documentar** as variáveis novas nos `.env.example` e o passo a passo na seção 16.

**Pronto quando:** `docker compose up` subir o sistema, o login funcionar com um usuário criado pelo `criar-admin`, o Word e o PDF saírem com o logo e a versão da Vercel continuar funcionando.

**Testado em 08/12/2026**, com Docker Desktop no Windows: os três contêineres *healthy*; criação do administrador e login; Auto de Infração em Word e PDF com o logo; bloqueio na 11ª tentativa errada de login, mesmo com `X-Forwarded-For` forjado; usuários mantidos depois de recriar os contêineres. A geração com IA não foi testada com uma chave real, só o acesso do contêiner ao endereço do Gemini. O comportamento na Vercel foi conferido pelas regras de configuração, sem uma publicação nova.

### 19.3. Etapa 2: consultas ao Sansys

O código foi escrito e testado com dados fictícios em 11/12/2026. O teste real depende da rede da CAJ e da liberação da TI.

| Planilha atual | Consulta | Usada em |
| --- | --- | --- |
| OP00002 | `analises-em-aberto.sql` | Análises Pendentes |
| 344v3setor | `padronizacoes-executadas.sql` | Análises Pendentes |
| 989 Status Cliente | `padronizacoes-em-andamento.sql` | Análises Pendentes |
| Base de Dados do Cliente (075) | `cliente-por-matricula.sql` | Redigir Notificação, Retorno de Defesa e Tabela de Multas |

As consultas já estão escritas, na branch `feature/consultas-sansys`, que fica **só no repositório interno (Gitea)**. Foram testadas apenas com dados fictícios.

- [ ] **Validar as consultas** na réplica e comparar com planilhas do mesmo período.
- [x] **Segunda conexão:** pool próprio, com variáveis próprias, sessão somente leitura, poucas conexões e limite de tempo por consulta.
- [x] **Rotas na API:** uma para as análises e outra para o cliente por matrícula, só para usuários logados e com parâmetros separados do texto SQL, para evitar injeção de SQL.
- [x] **Análises Pendentes:** botão **Buscar do Sansys**, reaproveitando as regras de prazo e de padronização que já existem no front-end.
- [x] **Busca por matrícula:** consultar um cliente por vez, sem baixar a base inteira e sem trazer CPF, telefone ou e-mail.
- [x] **Datas:** o banco não devolve `DD/MM/AAAA`, o formato que a tela espera. Converter antes de calcular os prazos, senão as análises ficam como **Data inválida**.
- [x] **Planilhas:** manter o upload como alternativa até a equipe validar os resultados.
- [x] **Falhas:** se a réplica não responder, mostrar uma mensagem clara e deixar o resto do sistema funcionando.

**Pronto quando:** os resultados de Análises Pendentes forem iguais pela planilha e pelo botão, no mesmo dia.

**Testado em 11/12/2026**, com um PostgreSQL temporário de tabelas e dados inventados e as consultas da branch interna: tabela de Análises Pendentes idêntica pela planilha e pelo botão; busca por matrícula no Redator e no Retorno de Defesa; troca rápida de casos; réplica fora do ar, lenta e caindo no meio da consulta; senha errada; gravação recusada pela transação; e telas iguais às de antes sem as variáveis `SANSYS_*`.

Para quem vai continuar a integração, o guia `guia-planilhas-para-banco.md` explica como cada coluna das planilhas é lida e qual coluna das consultas a substitui.

#### O que pedir à TI

1. Endereço, porta, nome do banco e, se não for o padrão, o *schema* das tabelas.
2. Usuário próprio do sistema, só de leitura, e a senha, por um canal seguro.
3. Se a conexão exige SSL.
4. Liberação de rede do computador de desenvolvimento e, depois, do servidor até a réplica.
5. As respostas pendentes da seção 19.5.

#### Roteiro quando a TI responder

O teste é feito na branch `feature/consultas-sansys`, já com a `develop` dentro dela, porque as consultas só existem ali. Ela vai só para o Gitea (`git push gitea`), nunca para o `origin`.

1. Preencher as variáveis `SANSYS_*` em `backend-caj/.env`.
2. Em `backend-caj`, rodar `npm run testar-sansys -- <matrícula> <AAAA-MM-DD>`. Com Docker: `docker compose exec backend node scripts/testar-sansys.js <matrícula> <AAAA-MM-DD>`, com as variáveis no `.env` da raiz.
3. Corrigir o que aparecer como **FALHA**. “Tabela não encontrada” costuma ser o `SANSYS_SCHEMA`; “permission denied” é permissão a pedir à TI.
4. Abrir o sistema com o back-end local (`VITE_API_URL=http://localhost:3000/api` no `.env` do front-end).
5. Em Análises Pendentes, processar as planilhas extraídas no dia e depois clicar em **Buscar do Sansys**, com **Padronizações desde** igual à data inicial usada nos relatórios. Os indicadores e a tabela devem ser iguais.
6. Buscar algumas matrículas e comparar nome, endereço, CEP, categoria e hidrômetro com a planilha do cliente.

### 19.4. Etapa 3: implantação no servidor da CAJ

- [ ] **Usuários:** copiar a tabela `usuarios` do Supabase para o novo banco. As senhas continuam valendo. Manter a mesma `ENCRYPTION_KEY`, senão cada usuário terá de cadastrar de novo a chave do Gemini.
- [ ] **HTTPS:** necessário para proteger o login e para os botões de copiar, que o navegador bloqueia em endereços `http://` que não sejam `localhost`.
- [ ] **Configuração:** criar o `.env` direto no servidor e definir `CORS_ORIGINS` com o endereço novo.
- [ ] **Backup:** definir quem faz o backup do banco de usuários, com que frequência, e testar a restauração.
- [ ] **Desligar a Vercel e o Supabase** só depois de a equipe validar o sistema no endereço novo.

### 19.5. Pendências e decisões

| Assunto | Com quem | Situação |
| --- | --- | --- |
| Liberar o acesso do computador de desenvolvimento à réplica | TI | Aguardando |
| Confirmar se o usuário da réplica é somente leitura | TI | Aguardando |
| Qual programação vale quando a ordem tem mais de uma (hoje a consulta usa a última) | TI | Aguardando |
| Servidor: sistema operacional, Docker, acesso à réplica e saída para a internet (Gemini) | TI | Aguardando |
| Endereço do sistema, HTTPS e backup | TI | Aguardando |
| Regra de “padronizada”: a seção 12.4 estava diferente do código | – | Resolvido: a regra foi mudada de propósito em 03/11/2026, e a seção 12.4 foi corrigida |
| Uma padronização executada anos antes da análise ainda conta como “padronizada”? | Usuários | Aguardando. Até lá, o botão busca as do último ano, e a data pode ser trocada na tela |
| A Base de Dados do Cliente usada hoje é o próprio 075 ou uma planilha ajustada? | Equipe | Aguardando |
| Nome na notificação: morador (como hoje) ou proprietário? | Equipe | Aguardando |
| Levar o banco de usuários do Supabase para o servidor da CAJ | Equipe | Recomendado, a decidir |
| Tornar o repositório do GitHub privado, ou deixar de usá-lo neste projeto | Equipe | A decidir **antes** de juntar a branch `feature/consultas-sansys` à `develop` |

### 19.6. Alternativa descartada: API Gensys

Antes da consulta direta, foi testada uma API interna que entrega os mesmos relatórios. Ela foi descartada em dezembro/2026. Nos testes, as listas paravam em 1000 registros, sem aviso, e o 344 e o 075 eram lentos ou falhavam. O script de teste ficou na branch `feature/teste-api-gensys`.
