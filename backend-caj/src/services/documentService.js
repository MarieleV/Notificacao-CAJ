// src/services/documentService.js
const fs = require("fs");
const path = require("path");
const { 
  Document, Packer, Paragraph, AlignmentType, TextRun, 
  Table, TableRow, TableCell, WidthType, BorderStyle, ImageRun 
} = require("docx");
const PDFDocument = require("pdfkit");

// Mesma regra de negrito de linha inteira reaproveitada para Word e PDF.
// Ficam inteiras em negrito:
//  - itens numerados com dois dígitos (01., 02., ..., 04. RATIFICAR etc.), OBJETO: e DECISÃO:;
//  - títulos de seção com numeral romano (I a XXXIX) e travessão: "IV – DA DECISÃO ADMINISTRATIVA";
//  - os mesmos títulos com hífen comum, desde que o texto esteja todo em maiúsculas: "VI - CONCLUSÃO".
//    A exigência de maiúsculas evita pôr em negrito os incisos citados da resolução,
//    que usam hífen e texto normal (ex.: "V - Derivação do ramal predial antes do hidrômetro") (PA-08).
const ROMANO = "(?=[IVX])X{0,3}(?:IX|IV|V?I{0,3})";
const fullLineBoldRegex = new RegExp(`^(\\d{2}\\.|${ROMANO}\\s+–|OBJETO:|DECISÃO:)`, "i");
const romanoComHifenRegex = new RegExp(`^${ROMANO}\\s+-\\s+(.+)$`);

const isFullBoldLine = (line) => {
  if (fullLineBoldRegex.test(line)) return true;
  const match = line.match(romanoComHifenRegex);
  if (!match) return false;
  const titulo = match[1];
  return /\p{Lu}/u.test(titulo) && !/\p{Ll}/u.test(titulo);
};

// Marcadores de revisão que saem em vermelho, com a mesma regra no Word e no PDF.
// A pré-visualização da Ouvidoria (front-end) usa a mesma lista (PA-07).
const RED_MARKERS = ["[EDIÇÃO PECULIAR]", "<adicionar fato novo ao processo>",
  "[CONFIRMAR SE O PEDIDO ESTÁ NO PRAZO]",
  "[PEDIDO DENTRO DO PRAZO: COMPLETAR O MOTIVO DO INDEFERIMENTO]"];
const isRedMarker = (part) => RED_MARKERS.includes(part);

// Campos que o operador precisa completar na resposta de defesa (PA-54). Só saem em vermelho quando a
// tela pede (marcar_pendencias), para não mudar os pareceres da Ouvidoria.
// A tela usa a mesma regra (front-end/src/utils/pendenciasDefesa.ts); mantenha as duas iguais.
const PENDENCIAS_REGEX = /(R\$\s*(?=[\d.,]*X)[\dX.]*[\dX](?:,[\dX]{2})?|\b(?=[\d/]*X)[\dX]{2}\/[\dX]{2}\/[\dX]{4}\b|\${3,}|\bX{4,}\b|\bXX(?= dias)|indeferida\/deferida(?: parcialmente)?|\[INFORMAR MESES SEM ACESSO\]|\[descrever aqui o fundamento específico para a decisão\])/g;

// Separa cada pedaço da linha ({ text, bold, isRed }) nos campos pendentes, que ficam em vermelho.
const separarPendencias = (partes) => partes.flatMap((parte) =>
  parte.text.split(PENDENCIAS_REGEX)
    .map((text, i) => ({ ...parte, text, isRed: parte.isRed || i % 2 !== 0 }))
    .filter((p) => p.text !== ""));

// ==============================================================================
// FUNÇÕES UTILITÁRIAS INTERNAS
// ==============================================================================

const formatTextToDocx = (text, marcarPendencias = false) => {
  const lines = text.split('\n');
  return lines.map(line => {
    const isBoldLine = isFullBoldLine(line);

    // Suporte para **negrito** inline (ex: texto **forte** texto)
    const parts = line.split(/\*\*(.*?)\*\*/g);
    const partes = parts.map((part, index) => ({
      text: part,
      bold: isBoldLine || (index % 2 !== 0), // Índices ímpares são as palavras que estavam dentro dos **
      isRed: isRedMarker(part) // Marcadores de revisão saem em vermelho
    })).filter(p => p.text !== "");

    const textRuns = (marcarPendencias ? separarPendencias(partes) : partes).map(({ text, bold, isRed }) =>
      new TextRun({ text, bold, color: isRed ? "FF0000" : undefined, font: "Arial", size: 22 })
    );

    // Garante espaçamento caso a linha seja vazia
    if (textRuns.length === 0) {
      textRuns.push(new TextRun({ text: " ", font: "Arial", size: 22 }));
    }

    // O alinhamento JUSTIFY entra direto na raiz do parágrafo
    return new Paragraph({
      children: textRuns,
      spacing: { after: 120 },
      alignment: AlignmentType.JUSTIFIED 
    });
  });
};

const getCurrentTimeStrings = () => {
  const now = new Date();
  const dataStr = now.toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", year: "numeric" });
  const horaStr = now.toLocaleTimeString("pt-BR", { timeZone: "America/Sao_Paulo", hour: "2-digit", minute: "2-digit", second: "2-digit" });
  return { dataStr, horaStr };
};

// Como o arquivo está em src/services, subimos dois níveis para achar a public/
const getLogoPath = () => path.join(__dirname, "../../public", "logo-docx-vale.jpg");

// ==============================================================================
// SERVIÇOS EXPORTADOS
// ==============================================================================

// Ao justificar, o PDFKit apara os espaços das pontas de cada pedaço da linha, e o espaço depois de uma
// palavra em negrito sumia ("11/2026com aplicação"). No fim do pedaço anterior ele é preservado (PA-67).
const moverEspacoInicial = (partes) => partes.map((parte, i) => {
  const proxima = partes[i + 1];
  const espacoDaProxima = proxima ? proxima.text.match(/^\s*/)[0] : "";
  return { ...parte, text: (i > 0 ? parte.text.trimStart() : parte.text) + espacoDaProxima };
}).filter((p) => p.text !== "");

const buildParecerWord = async (textoFinal, { marcarPendencias = false } = {}) => {
  const doc = new Document({
    sections: [{
      properties: { margin: { top: 1134, right: 1134, bottom: 1134, left: 1134 } },
      children: formatTextToDocx(textoFinal, marcarPendencias)
    }]
  });
  return await Packer.toBuffer(doc);
};

const buildParecerPdf = (textoFinal, { marcarPendencias = false } = {}) => {
  return new Promise((resolve, reject) => {
    // Margem equivalente aos 1134 twips usados no Word (1134 / 20 = 56.7pt)
    const doc = new PDFDocument({ margin: 56.7, size: "A4" });
    const buffers = [];

    doc.on('data', buffers.push.bind(buffers));
    doc.on('end', () => resolve(Buffer.concat(buffers)));
    doc.on('error', reject);

    const lines = textoFinal.split('\n');

    lines.forEach(line => {
      const isBoldLine = isFullBoldLine(line);
      const safeLine = line.trim() === "" ? " " : line;

      if (safeLine === " ") {
        doc.font("Helvetica").fontSize(11).fillColor("black").text(" ", { lineGap: 2 });
      } else {
        // Separa partes normais de partes em **negrito**
        const parts = safeLine.split(/\*\*(.*?)\*\*/g);
        const partes = parts.map((part, index) => ({
          text: part,
          bold: isBoldLine || (index % 2 !== 0),
          isRed: isRedMarker(part) // Marcadores de revisão saem em vermelho
        })).filter(p => p.text !== "");
        const separadas = marcarPendencias ? separarPendencias(partes) : partes;
        // Parágrafo com campo pendente fica à esquerda, porque justificado em vários pedaços sai com
        // espaços desiguais; preenchido, volta a ser justificado.
        const temPendencia = separadas.length > partes.length;
        const validParts = moverEspacoInicial(separadas);

        // Desenha os pedaços na mesma linha (continued: true)
        validParts.forEach((partObj, idx) => {
          const isLast = idx === validParts.length - 1;
          
          doc.font(partObj.bold ? "Helvetica-Bold" : "Helvetica")
             .fontSize(11)
             .fillColor(partObj.isRed ? "#FF0000" : "black"); // Mesmo vermelho do Word

          // O Segredo do PDFKit: O alinhamento só deve ser declarado no 1º fragmento de texto
          const options = {
            continued: !isLast,
            lineGap: isLast || temPendencia ? 2 : 0
          };

          if (idx === 0) {
            options.align = temPendencia ? "left" : "justify";
          }

          doc.text(partObj.text, options);
        });
        
        // Retorna para a cor preta padrão após terminar a linha, por garantia
        doc.fillColor("black");
      }

      // Espaçamento equivalente ao spacing: { after: 120 } (twips) do Word
      doc.moveDown(0.4);
    });

    doc.end();
  });
};

// Quadro “Informações para padronização da ligação de água”, que só entra no Auto de Infração
// quando a penalidade escolhida no Redator é “Multa + Padronização” (dados.padronizacao === true).
// Mesmo texto no Word e no PDF.
const PADRONIZACAO_TITULO = "Informações para padronização da ligação de água:";
const PADRONIZACAO_ITENS = [
  ["a)", "Solicitar serviço de deslocamento de cavalete/ramal junto à CAJ;"],
  ["b)", "Adquirir caixa padrão modelo CAJ em materiais de construção;"],
  ["c)", "Instalar a caixa padrão conforme instruções e após instalação, solicitar vistoria junto à CAJ;"],
  ["d)", "Após aprovação da vistoria, a CAJ fará o deslocamento para caixa padrão."],
  ["Importante:", "Não deslocar o cavalete para dentro da caixa por conta própria - Infração sujeita a aplicação de sanções administrativas."],
];
const temPadronizacao = (dados) => dados.padronizacao === true;

// Linha estreita (4 pt) que separa os quadros do Word. keepNext prende-a ao quadro de baixo.
const espacoEntreQuadros = (keepNext = false) =>
  new Paragraph({ keepNext, children: [new TextRun({ text: " ", size: 8 })], spacing: { before: 0, after: 0 } });

// Tamanho da fonte (em meios-pontos, como o Word usa) só do texto da notificação no Word.
// O Word não ajusta a fonte sozinho como o PDF (PA-20): quanto maior o texto, menor a fonte,
// para o documento e o AR caberem numa página. O “peso” soma os caracteres e um tanto por
// parágrafo (cada quebra de linha gasta uma linha inteira); o quadro de padronização ocupa
// espaço e reduz o que sobra para o texto. Faixas calibradas contando as páginas no próprio
// Word (dezembro/2026), com uma pequena margem de segurança. Acima da última faixa, o texto fica
// em 7,5 pt e, se ainda assim não couber, o Destinatário e o AR passam inteiros para a página 2.
const FAIXAS_FONTE_WORD = [
  { pesoMaximo: 2150, tamanho: 20 }, // 10 pt (padrão do documento)
  { pesoMaximo: 2550, tamanho: 18 }, // 9 pt
  { pesoMaximo: 3150, tamanho: 16 }, // 8 pt
];
const TAMANHO_MINIMO_WORD = 15; // 7,5 pt
const PESO_POR_PARAGRAFO = 60;
const PESO_PADRONIZACAO = 850;
const tamanhoFonteInfracaoWord = (texto, comPadronizacao) => {
  const peso = String(texto).length + String(texto).split("\n").length * PESO_POR_PARAGRAFO +
    (comPadronizacao ? PESO_PADRONIZACAO : 0);
  const faixa = FAIXAS_FONTE_WORD.find((f) => peso <= f.pesoMaximo);
  return faixa ? faixa.tamanho : TAMANHO_MINIMO_WORD;
};

const buildInfracaoWord = async (dados) => {
  const {
    texto_final, protocolo, autoInfracao, matricula, nomeCliente,
    logradouro, bairro, cep, localizacao, categoriaTarifa, numeroHidrometro
  } = dados;

  const numAutoInfracao = autoInfracao || "{AUTO_INFRACAO}"; 
  const mat = matricula || "{MATRICULA}";
  const cliente = nomeCliente || "{NOME_CLIENTE_MORADOR}";
  const endLogradouro = logradouro || "{ENDERECO_LOGRADOURO}";
  const endBairro = bairro || "{ENDERECO_BAIRRO}";
  const endCep = cep || "{ENDERECO_CEP_PRINCIPAL}";
  const loc = localizacao || "{LOCALIZACAO}";
  const catTarifa = categoriaTarifa || "{CATEGORIA_TARIFA_PRINCIPAL}";
  const numHd = numeroHidrometro || "{NUMERO_HIDROMETRO}";

  const { dataStr, horaStr } = getCurrentTimeStrings();

  const noBorders = {
    top: { style: BorderStyle.NIL }, bottom: { style: BorderStyle.NIL },
    left: { style: BorderStyle.NIL }, right: { style: BorderStyle.NIL },
    insideHorizontal: { style: BorderStyle.NIL }, insideVertical: { style: BorderStyle.NIL },
  };

  const logoPath = getLogoPath();
  let logoElements = [new Paragraph({ children: [new TextRun(" ")] })]; 
  if (fs.existsSync(logoPath)) {
    logoElements = [new Paragraph({ children: [new ImageRun({ data: fs.readFileSync(logoPath), transformation: { width: 72, height: 72 }, type: "jpg" })], alignment: AlignmentType.LEFT })];
  }

  const headerTable = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: noBorders,
    rows: [
      new TableRow({
        children: [
          new TableCell({ children: logoElements, width: { size: 25, type: WidthType.PERCENTAGE }, verticalAlign: "center" }),
          new TableCell({
            children: [
              new Paragraph({ children: [new TextRun({ text: "COMPANHIA ÁGUAS DE JOINVILLE", bold: true })] }),
              new Paragraph({ children: [new TextRun("Rua TIJUCAS, 213")] }),
              new Paragraph({ children: [new TextRun({ text: "AUTO DE INFRAÇÃO - CFC", bold: true })] }),
            ],
            width: { size: 50, type: WidthType.PERCENTAGE }, verticalAlign: "center",
          }),
          new TableCell({
            children: [
              new Paragraph({ children: [new TextRun({ text: `Data:   ${dataStr}` })] }),
              new Paragraph({ children: [new TextRun({ text: `Hora:   ${horaStr}` })] })
            ],
            width: { size: 25, type: WidthType.PERCENTAGE }, verticalAlign: "bottom",
          })
        ]
      })
    ]
  });

  // Aplica o parse de **negrito** nas Infrações em DOCX também
  // O Word não ajusta a fonte sozinho como o PDF; a fonte só do texto da notificação
  // diminui quando ele é longo, para o documento e o AR caberem numa página (tamanhoFonteInfracaoWord).
  const fonteInfracao = tamanhoFonteInfracaoWord(texto_final, temPadronizacao(dados));
  const processedTextParagraphs = texto_final.split('\n').map(line => {
    const safeLine = line.trim() === "" ? " " : line;
    const parts = safeLine.split(/\*\*(.*?)\*\*/g);
    const textRuns = parts.map((part, index) => {
      if (part === "") return null;
      return new TextRun({ text: part, bold: index % 2 !== 0, size: fonteInfracao });
    }).filter(Boolean);

    return new Paragraph({
      children: textRuns.length > 0 ? textRuns : [new TextRun({ text: " ", size: fonteInfracao })],
      alignment: AlignmentType.JUSTIFIED,
      spacing: { after: 20 }
    });
  });

  const defaultMargin = { top: 40, bottom: 40, left: 80, right: 80 };

  // Só com “Multa + Padronização”: última linha do quadro principal, colada aos Canais de
  // atendimento (um quadro separado, com a linha em branco antes, empurrava o Word para 2 páginas).
  const linhasPadronizacao = temPadronizacao(dados)
    ? [
        new TableRow({
          children: [
            new TableCell({
              columnSpan: 3,
              children: [
                new Paragraph({ children: [new TextRun({ text: PADRONIZACAO_TITULO, bold: true })] }),
                ...PADRONIZACAO_ITENS.map(([rotulo, texto]) => new Paragraph({
                  children: [new TextRun({ text: `${rotulo} `, bold: true }), new TextRun(texto)],
                  alignment: AlignmentType.JUSTIFIED,
                })),
              ],
              margins: defaultMargin,
            }),
          ],
        }),
      ]
    : [];

  const table1 = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: [
      new TableRow({
        children: [
          new TableCell({ children: [new Paragraph({ children: [new TextRun({ text: "Matricula: ", bold: true }), new TextRun(mat)] })], margins: defaultMargin }),
          new TableCell({ children: [new Paragraph({ children: [new TextRun({ text: "Categoria: ", bold: true }), new TextRun(catTarifa)] })], margins: defaultMargin }),
          new TableCell({ children: [new Paragraph({ children: [new TextRun({ text: "Nº HD: ", bold: true }), new TextRun(numHd)] })], margins: defaultMargin }),
        ],
      }),
      new TableRow({
        children: [
          new TableCell({ columnSpan: 3, children: [new Paragraph({ children: [new TextRun({ text: "Cliente: ", bold: true }), new TextRun(cliente)] })], margins: defaultMargin }),
        ],
      }),
      new TableRow({
        children: [
          new TableCell({ columnSpan: 2, children: [new Paragraph({ children: [new TextRun({ text: "Endereço: ", bold: true }), new TextRun(endLogradouro)] })], margins: defaultMargin }),
          new TableCell({ children: [new Paragraph({ children: [new TextRun({ text: "Bairro: ", bold: true }), new TextRun(endBairro)] })], margins: defaultMargin }),
        ],
      }),
      new TableRow({
        children: [
          new TableCell({ columnSpan: 3, children: [new Paragraph({ children: [new TextRun({ text: "Localização: ", bold: true }), new TextRun(`${loc} - `), new TextRun({ text: "CEP: ", bold: true }), new TextRun(endCep)] })], margins: defaultMargin }),
        ],
      }),
      new TableRow({
        children: [new TableCell({ columnSpan: 3, children: processedTextParagraphs, margins: { top: 80, bottom: 80, left: 80, right: 80 } })],
      }),
      new TableRow({
        children: [
          new TableCell({
            columnSpan: 3,
            children: [
              new Paragraph({
                children: [new TextRun({ text: "Defesa: ", bold: true }), new TextRun("Fica assegurado ao notificado o direito ao contraditório e à ampla defesa, podendo apresentar defesa ou impugnação, pessoalmente ou por intermédio de procurador legalmente constituído, por meio de um dos canais de atendimento desta prestadora, no prazo de 15 (quinze) dias úteis, contados da data de recebimento desta notificação. Decorrido o prazo sem a apresentação de defesa, ou sendo esta indeferida após análise administrativa, serão adotadas as medidas cabíveis e aplicadas as penalidades previstas na legislação e regulamentação vigentes.")],
                alignment: AlignmentType.JUSTIFIED
              })
            ],
            margins: defaultMargin,
          }),
        ],
      }),
      new TableRow({
        children: [
          new TableCell({
            columnSpan: 3,
            children: [
              new Paragraph({ children: [new TextRun({ text: "Canais de atendimento: ", bold: true }), new TextRun("Centro: Rua Tijucas, 213 - Centro, das 8h às 16h, de segunda a sexta-feira.")], alignment: AlignmentType.JUSTIFIED }),
              new Paragraph({ children: [new TextRun("Comasa: Rua Albano Schmidt, 4932 - Comasa (Subprefeitura Leste), das 8h às 12h, de segunda a sexta-feira.")], alignment: AlignmentType.JUSTIFIED }),
              new Paragraph({ children: [new TextRun("Pirabeiraba: Rua Joinville, 13.500 (Subprefeitura Pirabeiraba), das 7h30 às 12h e das 13h às 15h30, somente às segundas e terças-feiras. WhatsApp: (47) 99771-8115 - Call Center: 115 ou 0800 723 0300 - E-mail: atendimento@aguasdejoinville.com.br")], alignment: AlignmentType.JUSTIFIED })
            ],
            margins: defaultMargin,
          }),
        ],
      }),
      ...linhasPadronizacao,
    ],
  });

  const table2 = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: [
      new TableRow({
        children: [new TableCell({ columnSpan: 2, children: [new Paragraph({ keepNext: true, children: [new TextRun({ text: "Destinatário: ", bold: true }), new TextRun(`${cliente}.`)] })], margins: defaultMargin })]
      }),
      new TableRow({
        children: [
          new TableCell({ children: [new Paragraph({ keepNext: true, children: [new TextRun({ text: "Endereço: ", bold: true }), new TextRun(endLogradouro)] })], margins: defaultMargin }),
          new TableCell({ children: [new Paragraph({ keepNext: true, children: [new TextRun({ text: "Localização: ", bold: true }), new TextRun(`${loc}.`)] })], margins: defaultMargin }),
        ]
      }),
      new TableRow({
        children: [
          new TableCell({ children: [new Paragraph({ keepNext: true, children: [new TextRun({ text: "Auto de infração: ", bold: true }), new TextRun(numAutoInfracao)] })], margins: defaultMargin }),
          new TableCell({ children: [new Paragraph({ keepNext: true, children: [new TextRun({ text: "Matricula: ", bold: true }), new TextRun(mat)] })], margins: defaultMargin }),
        ]
      }),
    ]
  });

  const table3 = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: [
      new TableRow({ children: [new TableCell({ columnSpan: 2, children: [new Paragraph({ keepNext: true, children: [new TextRun({ text: "AVISO DE RECEBIMENTO - AR", bold: true })], alignment: AlignmentType.CENTER })], margins: defaultMargin })] }),
      new TableRow({
        children: [
          new TableCell({ children: [new Paragraph({ keepNext: true, children: [new TextRun({ text: "AUTO DE INFRAÇÃO: ", bold: true }), new TextRun(`${numAutoInfracao}.`)] })], margins: defaultMargin }),
          new TableCell({ children: [new Paragraph({ keepNext: true, children: [new TextRun({ text: "MATRICULA: ", bold: true }), new TextRun(`${mat}.`)] })], margins: defaultMargin }),
        ]
      }),
      new TableRow({ children: [new TableCell({ columnSpan: 2, children: [new Paragraph({ keepNext: true, children: [new TextRun({ text: "NOME: ", bold: true }), new TextRun(`${cliente}.`)] })], margins: defaultMargin })] }),
      new TableRow({
        children: [
          new TableCell({ children: [new Paragraph({ keepNext: true, children: [new TextRun({ text: "ENDEREÇO: ", bold: true }), new TextRun(`${endLogradouro}.`)] })], margins: defaultMargin }),
          new TableCell({ children: [new Paragraph({ keepNext: true, children: [new TextRun({ text: "LOCALIZAÇÃO: ", bold: true }), new TextRun(`${loc}.`)] })], margins: defaultMargin }),
        ]
      }),
      new TableRow({ children: [new TableCell({ columnSpan: 2, children: [new Paragraph({ keepNext: true, children: [new TextRun({ text: "TENTATIVAS: ", bold: true }), new TextRun("1ª ___ / ___ / _______. - 2ª___ / ___ / _______.   - 3ª  ___ / ___ / _______.")] })], margins: { top: 80, bottom: 80, left: 80, right: 80 } })] }),
      new TableRow({ children: [new TableCell({ columnSpan: 2, children: [new Paragraph({ keepNext: true, children: [new TextRun({ text: "NOME LEGÍVEL DO RECEBEDOR:", bold: true })] })], margins: { top: 200, bottom: 50, left: 80, right: 80 } })] }),
      new TableRow({
        children: [
          new TableCell({ children: [new Paragraph({ children: [new TextRun({ text: "DOCUMENTO:", bold: true })] })], margins: { top: 150, bottom: 50, left: 80, right: 80 } }),
          new TableCell({ children: [new Paragraph({ children: [new TextRun({ text: "DATA DE RECEBIMENTO:", bold: true })] })], margins: { top: 150, bottom: 50, left: 80, right: 80 } }),
        ]
      }),
    ]
  });

  const doc = new Document({
    styles: { default: { document: { run: { font: "Arial", size: 20 } }, paragraph: { spacing: { after: 0 } } } },
    sections: [
      {
        properties: { page: { margin: { top: 720, left: 1133, bottom: 720, right: 1133 } } },
        children: [
          headerTable,
          new Paragraph({ children: [new TextRun({ text: `Auto de Infração nº ${numAutoInfracao}`, bold: true, underline: {} })], alignment: AlignmentType.CENTER, spacing: { before: 100, after: 100 } }),
          table1,
          espacoEntreQuadros(),
          table2,
          espacoEntreQuadros(true),
          table3,
        ],
      },
    ],
  });

  return await Packer.toBuffer(doc);
};

// Tamanhos de fonte tentados no texto das infrações, do normal ao mínimo, para que o
// Auto de Infração e o AR caibam numa folha só. Se nem o menor couber, o quadro
// continua na página seguinte (PA-20).
const TAMANHOS_FONTE_INFRACAO = [9, 8.5, 8, 7.5];

const TEXTO_DEFESA_INFRACAO = "Fica assegurado ao notificado o direito ao contraditório e à ampla defesa, podendo apresentar defesa ou impugnação, pessoalmente ou por intermédio de procurador legalmente constituído, por meio de um dos canais de atendimento desta prestadora, no prazo de 15 (quinze) dias úteis, contados da data de recebimento desta notificação. Decorrido o prazo sem a apresentação de defesa, ou sendo esta indeferida após análise administrativa, serão adotadas as medidas cabíveis e aplicadas as penalidades previstas na legislação e regulamentação vigentes.";

const CANAIS_ATENDIMENTO = [
  "Comasa: Rua Albano Schmidt, 4932 - Comasa (Subprefeitura Leste), das 8h às 12h, de segunda a sexta-feira.",
  "Pirabeiraba: Rua Joinville, 13.500 (Subprefeitura Pirabeiraba), das 7h30 às 12h e das 13h às 15h30, somente às segundas e terças-feiras.",
  "WhatsApp: (47) 99771-8115 - Call Center: 115 ou 0800 723 0300 - E-mail: atendimento@aguasdejoinville.com.br",
];
const CANAL_CENTRO = "Centro: Rua Tijucas, 213 - Centro, das 8h às 16h, de segunda a sexta-feira.";

// bufferPages permite voltar às páginas anteriores para fechar a borda do quadro.
const novoDocumentoInfracao = () => new PDFDocument({ margin: 35, size: "A4", bufferPages: true });

// Desenha o Auto de Infração em `doc` e devolve o número de páginas usadas.
const desenharAutoInfracao = (doc, dados, fonteInfracao, dataStr, horaStr) => {
  const {
    texto_final, autoInfracao, matricula, nomeCliente, logradouro,
    localizacao, cep, bairro, categoriaTarifa, numeroHidrometro
  } = dados;

  const numAutoInfracao = autoInfracao || "{AUTO_INFRACAO}";
  const mat = matricula || "{MATRICULA}";
  const cliente = nomeCliente || "{NOME_CLIENTE_MORADOR}";
  const endLogradouro = logradouro || "{ENDERECO_LOGRADOURO}";
  const loc = localizacao || "{LOCALIZACAO}";

  const fimDaPagina = () => doc.page.height - doc.page.margins.bottom;
  const paginaAtual = () => doc.bufferedPageRange().start + doc.bufferedPageRange().count - 1;
  const linhaHorizontal = (y) => doc.moveTo(35, y).lineTo(560, y).stroke();

  // --- 1. CABEÇALHO ---
  const logoPath = getLogoPath();
  if (fs.existsSync(logoPath)) {
    doc.image(logoPath, 35, 30, { width: 65 });
  }

  doc.font("Helvetica-Bold").fontSize(9).text("COMPANHIA ÁGUAS DE JOINVILLE", 120, 35);
  doc.font("Helvetica").fontSize(8).text("Rua TIJUCAS, 213", 120, 47);
  doc.font("Helvetica-Bold").text("AUTO DE INFRAÇÃO - CFC", 120, 59);

  doc.font("Helvetica").text(`Data:   ${dataStr}`, 470, 35);
  doc.text(`Hora:   ${horaStr}`, 470, 47);

  // --- 2. TÍTULO ---
  doc.moveDown(3);
  const titleStr = `Auto de Infração nº ${numAutoInfracao}`;
  doc.font("Helvetica-Bold").fontSize(11);
  const titleWidth = doc.widthOfString(titleStr);
  const titleX = 35 + (525 - titleWidth) / 2;
  doc.text(titleStr, titleX, doc.y, { underline: true });

  doc.moveDown(1.5);

  // --- 3. TABELA PRINCIPAL ---
  const b1Y = doc.y;
  const rowH = 16;
  const pad = 4.5;
  const dynamicPad = 8;

  const col2X = 200;
  const col3X = 370;

  doc.font("Helvetica-Bold").fontSize(8.5).text("Matricula: ", 40, b1Y + pad, { continued: true }).font("Helvetica").text(mat);
  doc.font("Helvetica-Bold").text("Categoria: ", col2X + 5, b1Y + pad, { continued: true }).font("Helvetica").text(categoriaTarifa || "-");
  doc.font("Helvetica-Bold").text("Nº HD: ", col3X + 5, b1Y + pad, { continued: true }).font("Helvetica").text(numeroHidrometro || "-");
  linhaHorizontal(b1Y + rowH);

  doc.font("Helvetica-Bold").text("Cliente: ", 40, b1Y + rowH + pad, { continued: true }).font("Helvetica").text(cliente);
  linhaHorizontal(b1Y + rowH * 2);

  doc.font("Helvetica-Bold").text("Endereço: ", 40, b1Y + rowH * 2 + pad, { continued: true }).font("Helvetica").text(endLogradouro);
  doc.font("Helvetica-Bold").text("Bairro: ", col3X + 5, b1Y + rowH * 2 + pad, { continued: true }).font("Helvetica").text(bairro || "-");
  linhaHorizontal(b1Y + rowH * 3);

  doc.font("Helvetica-Bold").text("Localização: ", 40, b1Y + rowH * 3 + pad, { continued: true }).font("Helvetica").text(`${loc} - CEP: ${cep || "-"}`);
  linhaHorizontal(b1Y + rowH * 4);

  // Divisões verticais das primeiras linhas, desenhadas ainda na primeira página.
  doc.moveTo(col2X, b1Y).lineTo(col2X, b1Y + rowH).stroke();
  doc.moveTo(col3X, b1Y).lineTo(col3X, b1Y + rowH).stroke();
  doc.moveTo(col3X, b1Y + rowH * 2).lineTo(col3X, b1Y + rowH * 3).stroke();

  // O quadro pode passar para outras páginas; cada página guarda seu trecho para receber a borda no fim.
  const trechosDoQuadro = [{ pagina: paginaAtual(), topo: b1Y }];
  const aoMudarDePagina = () => trechosDoQuadro.push({ pagina: paginaAtual(), topo: doc.page.margins.top - 6 });
  doc.on("pageAdded", aoMudarDePagina);

  const yRowIA = b1Y + rowH * 4;

  // Suporte para **negrito** inline na descrição da infração em PDF
  const textParts = texto_final.split(/\*\*(.*?)\*\*/g);
  const validTextParts = textParts.map((part, index) => ({
    text: part,
    bold: index % 2 !== 0
  })).filter(p => p.text !== "");

  if (validTextParts.length === 0) {
    doc.font("Helvetica").fontSize(fonteInfracao).text(" ", 40, yRowIA + dynamicPad, { align: "justify", width: 515, lineGap: 2 });
  } else {
    validTextParts.forEach((partObj, idx) => {
      doc.font(partObj.bold ? "Helvetica-Bold" : "Helvetica").fontSize(fonteInfracao);
      const isLast = idx === validTextParts.length - 1;
      const options = { align: "justify", width: 515, lineGap: 2, continued: !isLast };

      // Apenas o primeiro item precisa das coordenadas iniciais absolutas X e Y.
      // Os próximos usam 'continued: true' e acompanham a fluidez do texto.
      if (idx === 0) {
        doc.text(partObj.text, 40, yRowIA + dynamicPad, options);
      } else {
        doc.text(partObj.text, options);
      }
    });
  }

  // Abre o próximo bloco do quadro. Se ele não couber no resto da página, vai inteiro
  // para a seguinte (a borda fecha a página anterior); senão, traça a linha divisória.
  const abrirBloco = (altura) => {
    const linhaY = doc.y + dynamicPad;
    if (linhaY + dynamicPad + altura > fimDaPagina()) {
      doc.addPage();
      return doc.y + 2;
    }
    linhaHorizontal(linhaY);
    return linhaY + dynamicPad;
  };

  doc.font("Helvetica").fontSize(8.5);
  const alturaDefesa = doc.heightOfString(`Defesa: ${TEXTO_DEFESA_INFRACAO}`, { width: 505, lineGap: 1.5 }) + 2;
  const yDefesa = abrirBloco(alturaDefesa);
  doc.font("Helvetica-Bold").fontSize(8.5).text("Defesa: ", 40, yDefesa, { continued: true })
     .font("Helvetica").text(TEXTO_DEFESA_INFRACAO, { align: "justify", width: 505, lineGap: 1.5 });

  doc.font("Helvetica").fontSize(8.5);
  const alturaCanais = [`Canais de atendimento: ${CANAL_CENTRO}`, ...CANAIS_ATENDIMENTO]
    .reduce((total, linha) => total + doc.heightOfString(linha, { width: 520 }), 2);
  const yCanais = abrirBloco(alturaCanais);
  doc.font("Helvetica-Bold").text("Canais de atendimento: ", 40, yCanais, { continued: true })
     .font("Helvetica").text(CANAL_CENTRO);
  CANAIS_ATENDIMENTO.forEach((linha) => doc.text(linha, 40, doc.y));

  // Só com “Multa + Padronização”: último bloco do quadro principal, colado aos Canais.
  if (temPadronizacao(dados)) {
    const larguraTexto = 515;
    const alturaPadronizacao = 2 +
      doc.font("Helvetica-Bold").fontSize(8.5).heightOfString(PADRONIZACAO_TITULO, { width: larguraTexto }) +
      PADRONIZACAO_ITENS.reduce((total, [rotulo, texto]) =>
        total + doc.font("Helvetica").heightOfString(`${rotulo} ${texto}`, { width: larguraTexto, lineGap: 1 }), 0);
    const yPadronizacao = abrirBloco(alturaPadronizacao);
    doc.font("Helvetica-Bold").fontSize(8.5).text(PADRONIZACAO_TITULO, 40, yPadronizacao, { width: larguraTexto });
    PADRONIZACAO_ITENS.forEach(([rotulo, texto]) => {
      doc.font("Helvetica-Bold").text(`${rotulo} `, 40, doc.y, { continued: true, width: larguraTexto, align: "justify", lineGap: 1 })
         .font("Helvetica").text(texto, { width: larguraTexto, align: "justify", lineGap: 1 });
    });
  }
  const fimDoQuadro = doc.y + dynamicPad;

  doc.removeListener("pageAdded", aoMudarDePagina);

  // Borda do quadro: um retângulo por página, do topo do trecho até o fim da página
  // (ou até o fim do quadro, na última).
  const ultimaPagina = paginaAtual();
  const yAtual = doc.y;
  trechosDoQuadro.forEach((trecho, i) => {
    const base = i === trechosDoQuadro.length - 1 ? fimDoQuadro : fimDaPagina() + 4;
    doc.switchToPage(trecho.pagina);
    doc.rect(35, trecho.topo, 525, base - trecho.topo).stroke();
  });
  doc.switchToPage(ultimaPagina);
  doc.y = yAtual;

  // Os blocos abaixo têm altura fixa e não podem ser cortados: se não couberem, vão para a próxima página.
  const manterJunto = (altura) => {
    if (doc.y + altura > fimDaPagina()) doc.addPage();
  };

  doc.y = fimDoQuadro + 15;

  // --- 4. DESTINATÁRIO (Tabela Estruturada) ---
  manterJunto(rowH * 3);
  const b6Y = doc.y;
  const meioX = 298;

  doc.font("Helvetica-Bold").text("Destinatário: ", 40, b6Y + 4, { continued: true }).font("Helvetica").text(`${cliente}.`);
  linhaHorizontal(b6Y + rowH);

  doc.font("Helvetica-Bold").text("Endereço: ", 40, b6Y + rowH + 4, { continued: true }).font("Helvetica").text(`${endLogradouro}`);
  doc.font("Helvetica-Bold").text("Localização: ", meioX + 5, b6Y + rowH + 4, { continued: true }).font("Helvetica").text(`${loc}.`);
  linhaHorizontal(b6Y + rowH * 2);

  doc.font("Helvetica-Bold").text("Auto de infração: ", 40, b6Y + rowH * 2 + 4, { continued: true }).font("Helvetica").text(`${numAutoInfracao}`);
  doc.font("Helvetica-Bold").text("Matricula: ", meioX + 5, b6Y + rowH * 2 + 4, { continued: true }).font("Helvetica").text(mat);

  doc.moveTo(meioX, b6Y + rowH).lineTo(meioX, b6Y + rowH * 3).stroke();
  doc.rect(35, b6Y, 525, rowH * 3).stroke();

  doc.y = b6Y + (rowH * 3) + 15;

  // --- 5. AVISO DE RECEBIMENTO (Tabela Estruturada) ---
  const tallH = 26;
  const totalARHeight = (rowH * 5) + (tallH * 2);
  manterJunto(totalARHeight);
  const b7Y = doc.y;

  doc.font("Helvetica-Bold").fontSize(10).text("AVISO DE RECEBIMENTO - AR", 35, b7Y + 4, { align: "center", width: 525 });
  linhaHorizontal(b7Y + rowH);

  doc.fontSize(8.5);
  doc.font("Helvetica-Bold").text("AUTO DE INFRAÇÃO: ", 40, b7Y + rowH + 4, { continued: true }).font("Helvetica").text(`${numAutoInfracao}.`);
  doc.font("Helvetica-Bold").text("MATRICULA: ", meioX + 5, b7Y + rowH + 4, { continued: true }).font("Helvetica").text(`${mat}.`);
  linhaHorizontal(b7Y + rowH * 2);

  doc.font("Helvetica-Bold").text("NOME: ", 40, b7Y + rowH * 2 + 4, { continued: true }).font("Helvetica").text(`${cliente}.`);
  linhaHorizontal(b7Y + rowH * 3);

  doc.font("Helvetica-Bold").text("ENDEREÇO: ", 40, b7Y + rowH * 3 + 4, { continued: true }).font("Helvetica").text(`${endLogradouro}.`);
  doc.font("Helvetica-Bold").text("LOCALIZAÇÃO: ", meioX + 5, b7Y + rowH * 3 + 4, { continued: true }).font("Helvetica").text(`${loc}.`);
  linhaHorizontal(b7Y + rowH * 4);

  doc.font("Helvetica-Bold").text("TENTATIVAS: ", 40, b7Y + rowH * 4 + 4, { continued: true })
     .font("Helvetica").text("1ª ___ / ___ / _______.   -   2ª ___ / ___ / _______.   -   3ª ___ / ___ / _______.");
  linhaHorizontal(b7Y + rowH * 5);

  doc.font("Helvetica-Bold").text("NOME LEGÍVEL DO RECEBEDOR:", 40, b7Y + rowH * 5 + 4);
  linhaHorizontal(b7Y + rowH * 5 + tallH);

  doc.text("DOCUMENTO:", 40, b7Y + rowH * 5 + tallH + 4);
  doc.text("DATA DE RECEBIMENTO:", meioX + 5, b7Y + rowH * 5 + tallH + 4);

  doc.moveTo(meioX, b7Y + rowH).lineTo(meioX, b7Y + rowH * 2).stroke();
  doc.moveTo(meioX, b7Y + rowH * 3).lineTo(meioX, b7Y + rowH * 4).stroke();
  doc.moveTo(meioX, b7Y + rowH * 5 + tallH).lineTo(meioX, b7Y + totalARHeight).stroke();

  doc.rect(35, b7Y, 525, totalARHeight).stroke();

  return doc.bufferedPageRange().count;
};

const buildInfracaoPdf = (dados) => {
  return new Promise((resolve, reject) => {
    const { dataStr, horaStr } = getCurrentTimeStrings();

    // Rascunhos descartáveis: fica com a maior fonte em que tudo cabe numa página.
    let fonteInfracao = TAMANHOS_FONTE_INFRACAO[TAMANHOS_FONTE_INFRACAO.length - 1];
    for (const tamanho of TAMANHOS_FONTE_INFRACAO) {
      const rascunho = novoDocumentoInfracao();
      const paginas = desenharAutoInfracao(rascunho, dados, tamanho, dataStr, horaStr);
      rascunho.end();
      if (paginas === 1) {
        fonteInfracao = tamanho;
        break;
      }
    }

    const doc = novoDocumentoInfracao();
    const buffers = [];

    doc.on('data', buffers.push.bind(buffers));
    doc.on('end', () => resolve(Buffer.concat(buffers)));
    doc.on('error', reject);

    desenharAutoInfracao(doc, dados, fonteInfracao, dataStr, horaStr);
    doc.end();
  });
};

module.exports = {
  buildParecerWord,
  buildParecerPdf,
  buildInfracaoWord,
  buildInfracaoPdf
};