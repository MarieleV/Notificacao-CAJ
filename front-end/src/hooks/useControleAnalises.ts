import { useState, useEffect, useRef } from "react";
import * as XLSX from "xlsx";
<<<<<<< HEAD
import { formatFullDate, getBusinessDaysDifference, parseFullDate } from "../utils/dates";
=======
import { parseFullDate } from "../utils/dates";
>>>>>>> hotfix/atraso-dias-corridos
import {
  AnaliseProcessada,
  CONTROLE_ANALISES_KEY,
  SortConfig,
  filtrarAnalises,
  lerEstadoSalvoControle,
  ordenarAnalises,
} from "../utils/controleAnalises";
import { avisarFalhaAoSalvar } from "../utils/dadosLocais";
import { buscarAnalisesSansys } from "../services/sansys";
import { useSansysDisponivel } from "./useBuscaCliente";

export type { AnaliseProcessada };

export type FileModalType = "success" | "warning" | "error";
export interface FileModalState { type: FileModalType; message: string; }

// Códigos de serviço acompanhados na tela. Análises de outros códigos são ignoradas.
const CODIGOS_ACOMPANHADOS = ["426", "427", "1010", "3769", "20000", "20001", "20002", "20003"];

// Prazo de todas as análises: 15 dias corridos a partir da abertura. A partir do 16º dia, conta atraso.
const PRAZO_DIAS_CORRIDOS = 15;

/** Dias corridos entre a abertura e hoje (dia da abertura = 0). Calculado pelo calendário, sem horas. */
function diasCorridosDesde(abertura: Date, hoje: Date): number {
  const dia = (d: Date) => Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
  return Math.max(0, Math.round((dia(hoje) - dia(abertura)) / 86400000));
}

// LISTA DE CÓDIGOS APROVADOS PARA O CODIGO_ENCERRAMENTO_OS DA 344v3setor
const CODIGOS_APROVADOS_CAJ = [
  "14201", "14203", "14211", "14213", "14231", "14233", "14254", "14261", "14271",
  "14601", "14603", "14604", "14605", "14631", "14633", "14654",
  "14901", "14903", "14931"
];

const STORAGE_KEY = CONTROLE_ANALISES_KEY;

// Início padrão da busca de padronizações no Sansys: um ano atrás.
function umAnoAtras(): string {
  const data = new Date();
  data.setFullYear(data.getFullYear() - 1);
  return formatFullDate(data);
}

// Estado salvo, descartado se tiver mais de 7 dias sem atualização (PA-12).
function loadSavedState() {
  return lerEstadoSalvoControle() ?? {};
}

export function useControleAnalises() {
  const savedState = loadSavedState();

  const [loading, setLoading] = useState(false);
  const [fileModal, setFileModal] = useState<FileModalState | null>(null);
  
  // --- ESTADOS DE ARQUIVOS ---
  const [fileNameOP, setFileNameOP] = useState<string>(savedState.fileNameOP || "");
  const [fileName989Cliente, setFileName989Cliente] = useState<string>(savedState.fileName989Cliente || "");
  const [fileName989CAJ, setFileName989CAJ] = useState<string>(savedState.fileName989CAJ || "");

  const [dadosOP, setDadosOP] = useState<any[]>([]);
  const [dados989Cliente, setDados989Cliente] = useState<any[]>([]);
  const [dados989CAJ, setDados989CAJ] = useState<any[]>([]);

  const [resultados, setResultados] = useState<AnaliseProcessada[]>(savedState.resultados || []);
  
  // De onde veio a tabela atual ("Planilhas" ou "Sansys") e quando foi gerada.
  const [origemResultados, setOrigemResultados] = useState<string>(savedState.origemResultados || "");

  // --- CONSULTA AO SANSYS ---
  const sansysDisponivel = useSansysDisponivel();
  const [buscandoSansys, setBuscandoSansys] = useState(false);
  const buscaSansys = useRef(0);
  const [padronizacoesDesde, setPadronizacoesDesde] = useState<string>(savedState.padronizacoesDesde || umAnoAtras());

  // --- ESTADOS DE FILTRO E ORDENAÇÃO ---
  const [searchTerm, setSearchTerm] = useState(savedState.searchTerm || "");
  const [filtroCodigo, setFiltroCodigo] = useState(savedState.filtroCodigo || "Todos");
  const [filtroFuncionario, setFiltroFuncionario] = useState(savedState.filtroFuncionario || "");
  const [filtroSituacao, setFiltroSituacao] = useState(savedState.filtroSituacao || "Todas"); 
  const [filtroStatusCliente, setFiltroStatusCliente] = useState(savedState.filtroStatusCliente || "Todos");
  
  // NOVO ESTADO: Filtro Booleano de Padronizado (true para filtrar apenas padronizados, false para desligado)
  const [filtroPadronizadoAtivo, setFiltroPadronizadoAtivo] = useState<boolean>(savedState.filtroPadronizadoAtivo || false);

  const [filtroSituacaoOS, setFiltroSituacaoOS] = useState<string[]>(savedState.filtroSituacaoOS || []); 
  const [dropdownOSOpen, setDropdownOSOpen] = useState(false);

  const [sortConfig, setSortConfig] = useState<SortConfig>(
    savedState.sortConfig || { key: null, direction: 'asc' }
  );

  // Lista dinâmica de códigos únicos disponíveis nos resultados para o <select>
  const codigosDisponiveis = Array.from(new Set(resultados.map(r => r.codigoServico))).sort();

  // =======================================================================================
  // 1. CÁLCULO DOS FILTRADOS 
  // =======================================================================================
  // As regras ficam em utils/controleAnalises.ts, para que as importações de casos
  // (Redator, Defesa e Multas) recalculem a mesma lista a partir do que foi salvo.
  const filtrados = filtrarAnalises(resultados, {
    searchTerm, filtroCodigo, filtroFuncionario, filtroSituacao, filtroStatusCliente, filtroPadronizadoAtivo, filtroSituacaoOS,
  });

  const resultadosFiltradosEOrdenados = ordenarAnalises(filtrados, sortConfig);

  // =======================================================================================
  // 2. SALVAMENTO NO LOCALSTORAGE
  // =======================================================================================
  // A lista filtrada não é gravada: ela é recalculada a partir de `resultados` e dos filtros (PA-12).
  useEffect(() => {
    const stateToSave = {
      salvoEm: Date.now(), // para descartar depois de 7 dias sem atualização (PA-12)
      fileNameOP, fileName989Cliente, fileName989CAJ,
      resultados, origemResultados, padronizacoesDesde,
      searchTerm, filtroCodigo, filtroFuncionario, filtroSituacao, filtroStatusCliente, filtroPadronizadoAtivo, filtroSituacaoOS,
      sortConfig
    };
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(stateToSave));
    } catch (error) {
      avisarFalhaAoSalvar("os resultados do Controle de Análises", error);
    }
  }, [fileNameOP, fileName989Cliente, fileName989CAJ, resultados, origemResultados, padronizacoesDesde, searchTerm, filtroCodigo, filtroFuncionario, filtroSituacao, filtroStatusCliente, filtroPadronizadoAtivo, filtroSituacaoOS, sortConfig]);

  // FUNÇÕES DE AÇÃO
  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>, tipo: "OP" | "989_Cliente" | "989_CAJ") => {
    const file = e.target.files?.[0];
    if (!file) return;

    setLoading(true);
    if (tipo === "OP") setFileNameOP(file.name);
    else if (tipo === "989_Cliente") setFileName989Cliente(file.name);
    else setFileName989CAJ(file.name);

    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const arrayBuffer = event.target?.result;
        const wb = XLSX.read(arrayBuffer, { type: "array", cellDates: true });
        const wsname = wb.SheetNames[0];
        const ws = wb.Sheets[wsname];
        
        const data = XLSX.utils.sheet_to_json(ws, { defval: "", raw: false });

        if (tipo === "OP") setDadosOP(data);
        else if (tipo === "989_Cliente") setDados989Cliente(data);
        else setDados989CAJ(data);

      } catch (error) {
        console.error("Erro ao ler planilha:", error);
        setFileModal({ type: "error", message: "Erro ao ler o arquivo selecionado." });
      } finally {
        setLoading(false);
        e.target.value = ""; 
      }
    };
    reader.readAsArrayBuffer(file);
  };

  const processarDados = () => {
    if (dadosOP.length === 0) {
      setFileModal({ type: "warning", message: "Carregue o Relatório OP00002 primeiro." });
      return;
    }

    setLoading(true);
    cruzarDados(dadosOP, dados989Cliente, dados989CAJ, "Planilhas");
    setLoading(false);
  };

  // Busca no Sansys os mesmos dados das três planilhas e aplica as mesmas regras.
  // As planilhas já carregadas continuam disponíveis, para comparar os dois resultados.
  const buscarDoSansys = async () => {
    const desde = parseFullDate(padronizacoesDesde);
    if (!desde) {
      setFileModal({ type: "warning", message: "Escolha a data inicial das padronizações." });
      return;
    }
    const numero = ++buscaSansys.current;
    setBuscandoSansys(true);
    try {
      const [dia, mes, ano] = formatFullDate(desde).split("/");
      const dados = await buscarAnalisesSansys(`${ano}-${mes}-${dia}`);
      if (numero !== buscaSansys.current) return; // a tela foi limpa enquanto a consulta rodava
      if (dados.analises.length === 0) {
        setFileModal({ type: "warning", message: "O Sansys não devolveu nenhuma análise em aberto. A tabela atual foi mantida." });
        return;
      }
      // Mesmos nomes de coluna das planilhas, lidos por cruzarDados.
      cruzarDados(
        dados.analises.map((a) => ({
          "Data de Solicitação": a.dataSolicitacao,
          "Serviço Solicitado": a.codigo,
          "Matrícula": a.matricula,
          "Funcionário / Equipe": a.funcionario,
          "Situação": a.situacao,
        })),
        dados.emAndamento.map((p) => ({ MATRICULA: p.matricula, SITUACAO_SERVICO: p.situacao })),
        dados.executadas.map((p) => ({ MATRICULA: p.matricula, SITUACAO: p.situacao, CODIGO_ENCERRAMENTO_OS: p.codigoEncerramento })),
        "Sansys"
      );
    } catch (error) {
      if (numero !== buscaSansys.current) return;
      setFileModal({ type: "error", message: error instanceof Error ? error.message : "Não foi possível buscar as análises no Sansys." });
    } finally {
      if (numero === buscaSansys.current) setBuscandoSansys(false);
    }
  };

  /** Cruza os três conjuntos de dados (das planilhas ou do Sansys) e monta a tabela. */
  const cruzarDados = (linhasOP: any[], linhasCliente: any[], linhasCAJ: any[], origem: "Planilhas" | "Sansys") => {
    try {
      const mapStatusCliente = new Map<string, string>();
      const mapStatusCAJ = new Map<string, string>();
      const mapCodigosCAJ = new Map<string, string>();

      const registrar989Cliente = (dados: any[], mapStatus: Map<string, string>) => {
        const statusPermitidos = ["pendente", "programado", "para reprogramar"];

        dados.forEach(row => {
          const mat = String(row["MATRICULA"] || row["Matrícula"] || row["Matricula"] || "").trim();
          const situacao = String(row["SITUACAO_SERVICO"] || row["Situação"] || row["Situacao"] || "").trim();
          const situacaoLower = situacao.toLowerCase();

          const eStatusPermitido = statusPermitidos.some(status => situacaoLower.includes(status));

          if (mat && eStatusPermitido && !mapStatus.has(mat)) {
            mapStatus.set(mat, situacao || "—");
          }
        });
      };

      const registrarPlanilhaCAJ = (dados: any[], mapStatus: Map<string, string>, mapCodigos: Map<string, string>) => {
        dados.forEach(row => {
          const mat = String(row["MATRICULA"] || row["Matrícula"] || row["Matricula"] || "").trim();
          const situacao = String(row["SITUACAO"] || row["Situação"] || row["Situacao"] || "").trim();
          const codigoOS = String(row["CODIGO_ENCERRAMENTO_OS"] || "").trim();

          if (!mat || !codigoOS) return;

          const prefixoCodigo = codigoOS.split(" ")[0].replace(/\./g, "").trim();

          if (!CODIGOS_APROVADOS_CAJ.includes(prefixoCodigo)) {
            return;
          }

          const situacaoAtual = mapStatus.get(mat);
          if (!situacaoAtual || (!situacaoAtual.toLowerCase().includes("encerrado - executado") && situacao.toLowerCase().includes("encerrado - executado"))) {
            mapStatus.set(mat, situacao || "—");
          }

          mapCodigos.set(mat, prefixoCodigo);
        });
      };

      registrar989Cliente(linhasCliente, mapStatusCliente);
      registrarPlanilhaCAJ(linhasCAJ, mapStatusCAJ, mapCodigosCAJ);

      const hoje = new Date();
      const processados: AnaliseProcessada[] = [];

      linhasOP.forEach((row, index) => {
        const dataAberturaRaw = String(row["Data de Solicitação"] || row["Data de Abertura"] || row["Data"] || ""); 
        const servicoRaw = String(row["Serviço Solicitado"] || row["Código"] || row["Serviço"] || "").trim();
        const matricula = String(row["Matrícula"] || row["Matricula"] || "").trim();
        const funcionarioRaw = String(row["Funcionário / Equipe"] || "").trim();
        
        const situacaoOS = String(row["Situação"] || row["Situacao"] || "—").trim();

        const dataAberturaLimpa = dataAberturaRaw.split(" ")[0];
        const codigoServico = servicoRaw.split("-")[0].trim().split(" ")[0];
        const funcionario = funcionarioRaw.replace(/^\d+-/, "").trim();

        if (!CODIGOS_ACOMPANHADOS.includes(codigoServico)) return;

        // Data de abertura ilegível: não calcula o prazo e marca a análise, em vez de
        // contar 0 dia e mostrá-la como "No Prazo" (PA-05).
        const dataAbertura = parseFullDate(dataAberturaLimpa);
        const dataValida = dataAbertura !== null;

        // Exemplo: aberta em 01/12, o prazo vai até 16/12; em 17/12 o atraso é +1 dia.
        const diasTranscorridos = dataAbertura ? diasCorridosDesde(dataAbertura, hoje) : 0;
        const diasAtraso = Math.max(0, diasTranscorridos - PRAZO_DIAS_CORRIDOS);

        const situacao: AnaliseProcessada["situacao"] = !dataValida ? "Data inválida" : diasAtraso > 0 ? "Vencida" : "No Prazo";
        
        const statusCliente = mapStatusCliente.get(matricula) || "—";
        const statusCAJ = mapStatusCAJ.get(matricula) || "—";
        const codigoOSCAJ = mapCodigosCAJ.get(matricula) || "";

        const isEncerradoCAJ = statusCAJ.toLowerCase().includes("encerrado - executado");
        const hasCodigoAprovado = CODIGOS_APROVADOS_CAJ.includes(codigoOSCAJ);
        
        const statusClienteLower = statusCliente.toLowerCase();
        const isStatusClienteAlvo = ["pendente", "programado", "para reprogramar"].some(s => statusClienteLower.includes(s));

        const isPadronizado = (isEncerradoCAJ && hasCodigoAprovado) || isStatusClienteAlvo;

        processados.push({
          id: `${matricula}-${codigoServico}-${index}-${Date.now()}`,
          dataAbertura: dataAberturaLimpa,
          codigoServico,
          matricula,
          funcionario,
          diasTranscorridos,
          diasAtraso,
          situacao,
          statusCliente,
          statusCAJ,
          isPadronizado,
          situacaoOS 
        });
      });

      // Ordem inicial: vencidas (maior atraso primeiro), depois as de data inválida, depois no prazo.
      const ordemSituacao: Record<AnaliseProcessada["situacao"], number> = { "Vencida": 0, "Data inválida": 1, "No Prazo": 2 };
      processados.sort((a, b) => {
        const porSituacao = ordemSituacao[a.situacao] - ordemSituacao[b.situacao];
        if (porSituacao !== 0) return porSituacao;
        return b.diasAtraso - a.diasAtraso;
      });

      setSortConfig({ key: null, direction: 'asc' });
      setResultados(processados);
      setOrigemResultados(`${origem}, ${new Date().toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })}`);
      setFileModal({ type: "success", message: `Processamento concluído! ${processados.length} análises verificadas.` });
      
    } catch (error) {
      console.error(error);
      setFileModal({ type: "error", message: "Erro ao processar os dados. Verifique o formato das colunas." });
    }
  };

  const requestSort = (key: keyof AnaliseProcessada) => {
    let direction: 'asc' | 'desc' = 'asc';
    if (sortConfig && sortConfig.key === key && sortConfig.direction === 'asc') {
      direction = 'desc';
    }
    setSortConfig({ key, direction });
  };

  const toggleFiltroSituacaoOS = (opcao: string) => {
    setFiltroSituacaoOS(prev => 
      prev.includes(opcao) ? prev.filter(o => o !== opcao) : [...prev, opcao]
    );
  };

  const limparTela = () => {
    setFileNameOP("");
    setFileName989Cliente("");
    setFileName989CAJ("");
    setDadosOP([]);
    setDados989Cliente([]);
    setDados989CAJ([]);
    setResultados([]); 
    setOrigemResultados("");
    setPadronizacoesDesde(umAnoAtras());
    buscaSansys.current++; // descarta uma consulta em andamento
    setBuscandoSansys(false);
    setSearchTerm("");
    setFiltroCodigo("Todos");
    setFiltroFuncionario("");
    setFiltroSituacao("Todas");
    setFiltroStatusCliente("Todos");
    setFiltroPadronizadoAtivo(false);
    setFiltroSituacaoOS([]); 
    setDropdownOSOpen(false);
    setSortConfig({ key: null, direction: 'asc' });
    localStorage.removeItem(STORAGE_KEY);
  };

  return {
    loading, fileModal, setFileModal, 
    fileNameOP, fileName989Cliente, fileName989CAJ, 
    dadosOP, dados989Cliente, dados989CAJ, 
    handleFileUpload, processarDados, 
    sansysDisponivel, buscandoSansys, buscarDoSansys, padronizacoesDesde, setPadronizacoesDesde, origemResultados,
    searchTerm, setSearchTerm, 
    filtroCodigo, setFiltroCodigo, 
    codigosDisponiveis,
    filtroFuncionario, setFiltroFuncionario, 
    filtroSituacao, setFiltroSituacao,
    filtroStatusCliente, setFiltroStatusCliente, 
    filtroPadronizadoAtivo, setFiltroPadronizadoAtivo,
    filtroSituacaoOS, setFiltroSituacaoOS, toggleFiltroSituacaoOS, dropdownOSOpen, setDropdownOSOpen,
    requestSort, sortConfig, limparTela,
    resultadosFiltrados: resultadosFiltradosEOrdenados, 
    resultados
  };
}