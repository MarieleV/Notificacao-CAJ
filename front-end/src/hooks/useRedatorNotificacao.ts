// front-end/src/hooks/useRedatorNotificacao.ts
import { useState, useEffect } from "react";
import * as XLSX from "xlsx";
import { useSessionStorage } from "./useSessionStorage"; 
import { useFuncionarios } from "./useFuncionarios";
import { useBuscaCliente } from "./useBuscaCliente";
import { INFRACTION_CODES } from "../services/notificacoes";
import { gerarNotificacaoApi, exportarWordApi, exportarPdfApi } from "../services/api";
import { kvGet, kvSet } from "../utils/kvStorage";
import { avisarFalhaAoSalvar } from "../utils/dadosLocais";
import { importarCasosDoControleAnalises, posicaoNoLote } from "../utils/controleAnalises";
import {
  BASE_CLIENTE_KEY, CLIENTE_VAZIO, ClienteLocalizado, LinhaBaseCliente,
} from "../utils/baseCliente";
import { GEMINI_CHAVE_EVENT, obterStatusChaveGemini } from "../services/usuarios";

let baseClienteCache: LinhaBaseCliente[] = [];

const CODIGO_SEM_PROTOCOLO = "20012";

export type PenaltyVariant = "multa" | "multaCP";
export type FileModalType = "success" | "warning" | "error";

export interface FileModalState {
  type: FileModalType;
  message: string;
}

export function useRedatorNotificacao() {
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [reviewMode, setReviewMode] = useState<"preview" | "edit">("preview");
  const [loading, setLoading] = useState(false);
  const [copied, setCopied] = useState(false);
  const [fileLoading, setFileLoading] = useState(false);
  const [fileModal, setFileModal] = useState<FileModalState | null>(null);
  const [funcSearchOpen, setFuncSearchOpen] = useState(false);

  // A chave do Gemini é de cada usuário e fica cifrada no banco (cadastrada na barra lateral).
  // Remove a que versões antigas guardavam nesta aba.
  useEffect(() => {
    try { window.sessionStorage.removeItem("redator_apiKey"); } catch { /* armazenamento indisponível */ }
  }, []);

  // Só para avisar na tela se o usuário ainda não cadastrou a chave (null = ainda consultando).
  const [chaveGeminiCadastrada, setChaveGeminiCadastrada] = useState<boolean | null>(null);
  useEffect(() => {
    let cancelado = false;
    const consultar = () =>
      obterStatusChaveGemini()
        .then((s) => !cancelado && setChaveGeminiCadastrada(s.configurada))
        .catch(() => !cancelado && setChaveGeminiCadastrada(null));
    consultar();
    window.addEventListener(GEMINI_CHAVE_EVENT, consultar);
    return () => {
      cancelado = true;
      window.removeEventListener(GEMINI_CHAVE_EVENT, consultar);
    };
  }, []);
  const [step, setStep] = useSessionStorage<"idle" | "generated">("redator_step", "idle");
  const [generatedText, setGeneratedText] = useSessionStorage("redator_generatedText", "");
  
  const [selectedCodes, setSelectedCodes] = useSessionStorage<string[]>("redator_selectedCodes", []);
  const [penaltyVariant, setPenaltyVariant] = useSessionStorage<PenaltyVariant>("redator_penaltyVariant", "multa");
  // Penalidade usada na última geração do texto. É ela que decide se o Word/PDF leva o quadro
  // “Informações para padronização”, mesmo que a opção seja trocada depois de gerar.
  // Vazio = texto gerado antes desta versão: vale a opção marcada na tela.
  const [varianteGerada, setVarianteGerada] = useSessionStorage<PenaltyVariant | "">("redator_varianteGerada", "");
  const comPadronizacao = (varianteGerada || penaltyVariant) === "multaCP";

  const [excelData, setExcelDataState] = useState<LinhaBaseCliente[]>(baseClienteCache);
  const [baseHydrated, setBaseHydrated] = useState<boolean>(baseClienteCache.length > 0);
  const [fileName, setFileName] = useSessionStorage<string>("redator_fileName", "");

  const setExcelData = (data: LinhaBaseCliente[]) => {
    baseClienteCache = data;
    setExcelDataState(data);
    kvSet(BASE_CLIENTE_KEY, data).catch((e) =>
      avisarFalhaAoSalvar("a base de clientes", e)
    );
  };

  useEffect(() => {
    if (baseClienteCache.length > 0) {
      setBaseHydrated(true);
      return;
    }
    let cancelled = false;
    kvGet<LinhaBaseCliente[]>(BASE_CLIENTE_KEY)
      .then((saved) => {
        if (cancelled) return;
        if (saved && saved.length > 0) {
          baseClienteCache = saved;
          setExcelDataState(saved);
        } else {
          setFileName("");
        }
      })
      .catch((e) => console.warn("Erro ao ler a base de clientes salva:", e))
      .finally(() => {
        if (!cancelled) setBaseHydrated(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const { sansysDisponivel, podeBuscar, buscando, buscar, cancelarBusca } = useBuscaCliente(
    excelData, baseHydrated, "nesta tela"
  );

  const [excelDataResp, setExcelDataResp] = useSessionStorage<any[]>("redator_excelDataResp", []);
  const [fileNameResp, setFileNameResp] = useSessionStorage<string>("redator_fileNameResp", "");

  const [matricula, setMatricula] = useSessionStorage("redator_matricula", "");
  const [matriculaBuscada, setMatriculaBuscada] = useSessionStorage("redator_matriculaBuscada", "");
  const [dataConstatacao, setDataConstatacao] = useSessionStorage("redator_dataConstatacao", "");
  const [protocolo, setProtocolo] = useSessionStorage("redator_protocolo", "");
  const [autoInfracao, setAutoInfracao] = useSessionStorage("redator_autoInfracao", "");
  const [equipe, setEquipe] = useSessionStorage("redator_equipe", "");
  
  const [mesesSemAcesso, setMesesSemAcesso] = useSessionStorage("redator_mesesSemAcesso", "");
  
  const [funcionario, setFuncionario] = useSessionStorage("redator_funcionario", "");
  const [funcionarioBusca, setFuncionarioBusca] = useSessionStorage("redator_funcionarioBusca", "");

  const [clienteData, setClienteData] = useSessionStorage<ClienteLocalizado>("redator_clienteData", CLIENTE_VAZIO);

  const [filtroResponsavel, setFiltroResponsavel] = useSessionStorage("redator_filtroResponsavel", "");
  // Caso aberto no lote; a matrícula pode se repetir e não serve para saber a posição (PA-52).
  const [casoAtualId, setCasoAtualId] = useSessionStorage("redator_casoAtualId", "");
  const [processedMatriculas, setProcessedMatriculas] = useSessionStorage<string[]>("redator_processedMatriculas", []);

  // COMPUTED STATES
  const selectedItems = INFRACTION_CODES.filter((c) => selectedCodes.includes(c.code));

  const filteredCodes = INFRACTION_CODES.filter((item) => {
    const searchLower = searchTerm.toLowerCase();
    return (
      item.code.toLowerCase().includes(searchLower) ||
      item.title.toLowerCase().includes(searchLower) ||
      item.category.toLowerCase().includes(searchLower)
    );
  });

  const { funcionarios: FUNCIONARIOS, erroFuncionarios } = useFuncionarios();

  const filteredFuncionarios = FUNCIONARIOS.filter((f) => {
    const term = funcionarioBusca.toLowerCase().trim();
    if (!term) return true;
    return f.nome.toLowerCase().includes(term) || String(f.matricula).includes(term);
  });

  const firstRowResp = excelDataResp[0] || {};
  const possibleKeysResp = Object.keys(firstRowResp);
  const keyResp = possibleKeysResp.find(k => /func|resp|equipe|agente|usuario|atendente/i.test(k)) || possibleKeysResp[0];
  const keyMatriculaResp = possibleKeysResp.find(k => /matr[ií]cula|matricula|mat/i.test(k)) || possibleKeysResp[1] || possibleKeysResp[0];

  const responsaveisList = Array.from(new Set(
    excelDataResp
      .map(row => String(row[keyResp] || "").trim())
      .filter(Boolean)
  )).sort();

  const casosResponsavel = filtroResponsavel && keyResp
    ? excelDataResp.filter(row => String(row[keyResp] || "").trim() === filtroResponsavel)
    : [];

  const totalCasos = casosResponsavel.length;
  const currentCasoIndex = posicaoNoLote(casosResponsavel, casoAtualId, matricula, (row: any) => String(row[keyMatriculaResp] || row["Matrícula"] || ""));
  const isCurrentProcessed = processedMatriculas.includes(matricula);

  const esqueceuDeBuscar = matricula.trim() !== "" && matricula !== matriculaBuscada;
  
  // ── REGRAS DO 20012 (Falta de acesso para leitura) ────────────────────────
  // exigeMeses: 20012 está entre os códigos (sozinho ou combinado)
  // soEh20012:  20012 é o ÚNICO código selecionado → não tem protocolo
  // precisaProtocolo: qualquer outro cenário (inclusive 20012 + outros códigos)
  const exigeMeses = selectedCodes.includes(CODIGO_SEM_PROTOCOLO);
  const soEh20012 = selectedCodes.length > 0 && selectedCodes.every((c) => c === CODIGO_SEM_PROTOCOLO);
  const precisaProtocolo = !soEh20012;

  // VALIDAÇÃO RÍGIDA DE CAMPOS OBRIGATÓRIOS
  const camposObrigatoriosVazios = 
    !matricula.trim() || 
    !dataConstatacao.trim() || 
    !funcionario.trim() || 
    !equipe.trim() || 
    (exigeMeses && !mesesSemAcesso.trim()) ||
    (precisaProtocolo && !protocolo.trim());

  // Protocolo efetivo enviado ao backend / exportações
  const protocoloEfetivo = precisaProtocolo ? protocolo.trim() : "Não se aplica";

  // ACTIONS
  const toggleCode = (code: string) => {
    setSelectedCodes((prev) => prev.includes(code) ? prev.filter((c) => c !== code) : [...prev, code]);
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFileLoading(true);
    setFileName(file.name);

    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const arrayBuffer = event.target?.result;
        const wb = XLSX.read(arrayBuffer, { type: "array" });
        const wsname = wb.SheetNames[0];
        const ws = wb.Sheets[wsname];
        const data = XLSX.utils.sheet_to_json(ws, { defval: "" });

        const dataMapped: LinhaBaseCliente[] = data.map((row: any, index: number) => {
          const getRowVal = (patterns: RegExp[]) => {
            for (const pattern of patterns) {
              const key = Object.keys(row).find(k => pattern.test(k));
              if (key && row[key] !== undefined && row[key] !== null) {
                return String(row[key]).trim();
              }
            }
            return "";
          };
          return {
            id: `cliente-${Date.now()}-${index}`,
            matricula: getRowVal([/matr[ií]cula|matricula|mat/i]),
            morador: getRowVal([/morador|cliente|nome|proprietario/i]),
            endereco: getRowVal([/endere[çc]o|logradouro|rua|avenida/i]),
            bairro: getRowVal([/bairro/i]),
            cep: getRowVal([/cep/i]),
            localizacao: getRowVal([/localiza[çc][ãa]o/i]),
            ativEconomica: getRowVal([/ativ.*econ[ôo]mica|categoria|tarifa/i]),
            numeroHidrometro: getRowVal([/n[úu]mero.*hidr[ôo]metro|hidrometro|medidor/i])
          };
        }).filter(item => item.matricula !== "");

        setExcelData(dataMapped);
        setBaseHydrated(true);
        setFileModal({ type: "success", message: `${dataMapped.length} registros de clientes carregados com sucesso!` });
      } catch (error) {
        setFileModal({ type: "error", message: "Erro ao ler a planilha de clientes." });
      } finally {
        setFileLoading(false);
      }
    };
    reader.readAsArrayBuffer(file);
    e.target.value = "";
  };

  const handleFileUploadResp = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFileLoading(true);
    setFileNameResp(file.name);
    setFiltroResponsavel("");

    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const arrayBuffer = event.target?.result;
        const wb = XLSX.read(arrayBuffer, { type: "array" });
        const wsname = wb.SheetNames[0];
        const ws = wb.Sheets[wsname];
        const data = XLSX.utils.sheet_to_json(ws, { defval: "" });

        const securedData = data.map((d: any, i) => ({ ...d, uniqueId: `lote-${Date.now()}-${i}` }));
        setExcelDataResp(securedData);
        setFileModal({ type: "success", message: `${securedData.length} registros carregados para lote!` });
      } catch (error) {
        setFileModal({ type: "error", message: "Erro ao ler a planilha de responsáveis." });
      } finally {
        setFileLoading(false);
      }
    };
    reader.readAsArrayBuffer(file);
    e.target.value = "";
  };

  const importarDoControleAnalises = () => {
    // Mesma lista filtrada e ordenada que aparece na tela Controle de Análises.
    const resultado = importarCasosDoControleAnalises();
    if (!resultado.ok) {
      setFileModal({ type: resultado.tipo, message: resultado.mensagem });
      return;
    }
    setExcelDataResp(resultado.casos);
    setFileNameResp(resultado.origem);
    setFiltroResponsavel("");
    setFileModal({ type: "success", message: resultado.mensagem });
  };

  const buscarMatricula = (mat: string) => {
    if (!mat) return;
    const matTrimmed = String(mat).trim();
    setClienteData(CLIENTE_VAZIO);
    setMatriculaBuscada(""); // só vale como buscada quando a resposta chegar
    buscar(matTrimmed, ({ cliente, aviso }) => {
      setMatriculaBuscada(matTrimmed);
      if (cliente) setClienteData(cliente);
      if (aviso) setFileModal({ type: "warning", message: aviso });
    });
  };

  const alterarMatricula = (valor: string) => {
    setMatricula(valor);
    cancelarBusca();
  };

  const handleSearchMatricula = () => buscarMatricula(matricula);

  const handleSelectResponsavel = (resp: string) => {
    setFiltroResponsavel(resp);
    if (resp) {
      const casos = excelDataResp.filter(row => String(row[keyResp] || "").trim() === resp);
      if (casos.length > 0) {
        const primeiraMat = String(casos[0][keyMatriculaResp] || casos[0]["Matrícula"] || "");
        setCasoAtualId(casos[0].uniqueId || "");
        setMatricula(primeiraMat);
        buscarMatricula(primeiraMat);
      }
    }
  };

  const navegarCaso = (direction: 'next' | 'prev') => {
    if (totalCasos === 0) return;
    let newIndex = currentCasoIndex;
    
    if (direction === 'next') {
      newIndex = (currentCasoIndex >= 0 && currentCasoIndex < totalCasos - 1) ? currentCasoIndex + 1 : 0;
    } else {
      newIndex = (currentCasoIndex > 0) ? currentCasoIndex - 1 : totalCasos - 1;
    }
    
    const rowData = casosResponsavel[newIndex];
    const novaMatricula = String(rowData[keyMatriculaResp] || rowData["Matrícula"] || "");
    setCasoAtualId(rowData.uniqueId || "");
    setMatricula(novaMatricula);
    buscarMatricula(novaMatricula);
    setStep("idle");
  };

  const marcarComoProcessada = () => {
    if (matricula && !processedMatriculas.includes(matricula)) {
      setProcessedMatriculas(prev => [...prev, matricula]);
    }
  };

  const handleGenerate = async () => {
    if (selectedItems.length === 0) return;
    if (camposObrigatoriosVazios) return alert("Preencha todos os Dados obrigatórios da Notificação.");
    if (buscando) return alert("Aguarde a busca dos dados do cliente terminar.");
    if (esqueceuDeBuscar && podeBuscar) return alert("Você alterou a matrícula, clique em 'Buscar' antes de gerar.");

    setLoading(true);
    setStep("idle");

    let textoMesesCalc = `${mesesSemAcesso} meses`;
    const m = dataConstatacao.trim().match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
    
    if (m && mesesSemAcesso && !isNaN(Number(mesesSemAcesso))) {
      const qtd = Number(mesesSemAcesso);
      const result = [];
      let mes = parseInt(m[2], 10);
      let ano = parseInt(m[3], 10);
      
      for (let i = 0; i < qtd; i++) {
        result.unshift(`${String(mes).padStart(2, '0')}/${ano}`);
        mes--;
        if (mes === 0) { mes = 12; ano--; }
      }
      textoMesesCalc = `${qtd} meses (Referência: ${result.join(', ')})`;
    }

    const textosBase = selectedItems.map(item => {
      let texto = penaltyVariant === "multaCP" ? item.clauseMultaCP : item.clauseMulta;
      if (item.code === CODIGO_SEM_PROTOCOLO) {
        texto = texto.replace(/\[MESES_SEM_ACESSO\]/gi, textoMesesCalc);
      }
      return texto;
    });

    try {
      const data = await gerarNotificacaoApi({
        textos_base: textosBase,
        dataConstatacao: dataConstatacao.trim(), 
        protocolo: protocoloEfetivo,            
        funcionario, 
        equipe
      });
      setGeneratedText(data.texto_gerado);
      setVarianteGerada(penaltyVariant);
      setStep("generated");
    } catch (error: any) {
      alert(`Falha ao gerar o documento. Erro: ${error.message}`);
    } finally {
      setLoading(false);
    }
  };

  const handleCopy = async () => {
    await navigator.clipboard.writeText(generatedText);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const baixarArquivoBrowser = (blob: Blob, nomeArquivo: string) => {
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = nomeArquivo;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.URL.revokeObjectURL(url);
  };

  const handleDownload = async () => {
    if (!autoInfracao.trim()) return alert("Informe o Nº do Auto de Infração.");
    if (buscando) return alert("Aguarde a busca dos dados do cliente terminar.");
    try {
      const blob = await exportarWordApi({
        texto_final: generatedText, protocolo: protocoloEfetivo, autoInfracao, matricula, ...clienteData,
        padronizacao: comPadronizacao,
      });
      baixarArquivoBrowser(blob, `Notificacao_${matricula}.docx`);
      marcarComoProcessada();
    } catch (error: any) {
      alert(`Erro ao baixar o arquivo Word. ${error?.message ?? ""}`.trim());
    }
  };

  const handleDownloadPDF = async () => {
    if (!autoInfracao.trim()) return alert("Informe o Nº do Auto de Infração.");
    if (buscando) return alert("Aguarde a busca dos dados do cliente terminar.");
    try {
      const blob = await exportarPdfApi({
        texto_final: generatedText, protocolo: protocoloEfetivo, autoInfracao, matricula, ...clienteData,
        padronizacao: comPadronizacao,
      });
      baixarArquivoBrowser(blob, `Notificacao_${matricula}.pdf`);
      marcarComoProcessada();
    } catch (error: any) {
      alert(`Erro ao baixar o arquivo PDF. ${error?.message ?? ""}`.trim());
    }
  };

  function limparTela() {
    if (!window.confirm("Deseja limpar o formulário? As planilhas continuarão carregadas.")) return;
    cancelarBusca();
    setStep("idle");
    setGeneratedText("");
    setVarianteGerada("");
    setSelectedCodes([]);
    setPenaltyVariant("multa");
    setMatricula("");
    setMatriculaBuscada("");
    setDataConstatacao("");
    setProtocolo("");
    setAutoInfracao("");
    setEquipe("");
    setFuncionario("");
    setFuncionarioBusca("");
    setFiltroResponsavel("");
    setMesesSemAcesso("");
    setClienteData(CLIENTE_VAZIO);
  }

  return {
    chaveGeminiCadastrada, erroFuncionarios,
    dropdownOpen, setDropdownOpen, searchTerm, setSearchTerm,
    reviewMode, setReviewMode, step, setStep, loading, copied,
    selectedCodes, penaltyVariant, setPenaltyVariant,
    sansysDisponivel, podeBuscar, buscando, fileLoading, fileModal, setFileModal, fileName,
    
    excelDataResp, fileNameResp, handleFileUploadResp, importarDoControleAnalises,
    
    matricula, setMatricula: alterarMatricula, dataConstatacao, setDataConstatacao,
    protocolo, setProtocolo, autoInfracao, setAutoInfracao, equipe, setEquipe,
    mesesSemAcesso, setMesesSemAcesso,
    funcionario, setFuncionario, funcionarioBusca, setFuncionarioBusca,
    funcSearchOpen, setFuncSearchOpen, clienteData, generatedText, setGeneratedText,
    
    filtroResponsavel, responsaveisList, handleSelectResponsavel, 
    casosResponsavel, currentCasoIndex, totalCasos, navegarCaso, isCurrentProcessed,
    
    selectedItems, filteredCodes, filteredFuncionarios,
    esqueceuDeBuscar, camposObrigatoriosVazios,

    exigeMeses, precisaProtocolo, soEh20012,
    
    toggleCode, handleFileUpload, handleSearchMatricula,
    handleGenerate, handleCopy, handleDownload, handleDownloadPDF, limparTela
  };
}