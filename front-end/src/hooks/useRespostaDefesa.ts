import { useEffect, useRef, useState } from "react";
import { CODIGO_FALTA_DE_LEITURA, DEFESAS_TEMPLATES } from "../services/defesas";
import { useSessionStorage } from "./useSessionStorage";
import { useFiltroMatriculaLote } from "./useFiltroMatriculaLote";
import { calculateEndDate } from "../utils/dates";
import { listarPendencias } from "../utils/pendenciasDefesa";
import { exportarParecerWord, exportarParecerPDF } from "../services/api";

export function useRespostaDefesa() {
  // 1. Estados da Interface
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [reviewMode, setReviewMode] = useState<"preview" | "edit">("preview");
  const [copied, setCopied] = useState(false);
  const [showCalculator, setShowCalculator] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const calculatorRef = useRef<HTMLDivElement>(null);

  // Fecha a lista de códigos e a calculadora ao clicar fora (PA-60).
  useEffect(() => {
    if (!dropdownOpen && !showCalculator) return;
    const fecharAoClicarFora = (event: MouseEvent) => {
      const alvo = event.target as Node;
      if (!dropdownRef.current?.contains(alvo)) setDropdownOpen(false);
      if (!calculatorRef.current?.contains(alvo)) setShowCalculator(false);
    };
    document.addEventListener("mousedown", fecharAoClicarFora);
    return () => document.removeEventListener("mousedown", fecharAoClicarFora);
  }, [dropdownOpen, showCalculator]);

  // Filtro de Matrícula (lote por responsável — mesmo da tela Redigir Notificação)
  const filtroMatricula = useFiltroMatriculaLote("defesa", prepararTrocaDeCaso);

  // 2. Estados dos Dados
  const [step, setStep] = useSessionStorage<"idle" | "generated">("defesa_step", "idle");
  const [selectedCodes, setSelectedCodes] = useSessionStorage<string[]>("defesa_selectedCodes", []);
  const [defesaAI, setDefesaAI] = useSessionStorage("defesa_defesaAI", "");
  const [motivoIndeferimento, setMotivoIndeferimento] = useSessionStorage("defesa_motivoIndeferimento", "");
  const [mesesSemAcesso, setMesesSemAcesso] = useSessionStorage("defesa_mesesSemAcesso", "");
  const [generatedText, setGeneratedText] = useSessionStorage("defesa_generatedText", "");
  // Dados usados na última geração: o arquivo baixado sai com eles, e não com os que estão na tela (PA-51).
  const [emitido, setEmitido] = useSessionStorage<{ texto: string; defesaAI: string; matricula: string } | null>("defesa_emitido", null);
  // Texto já copiado ou baixado: pode trocar de caso sem pedir confirmação.
  const [entregue, setEntregue] = useState(false);

  // 3. Estados da Calculadora
  const [calcPrazo, setCalcPrazo] = useSessionStorage<string>("defesa_calcPrazo", "15");
  const [calcCustomPrazo, setCalcCustomPrazo] = useSessionStorage<string>("defesa_calcCustomPrazo", "");
  const [calcDataInicial, setCalcDataInicial] = useSessionStorage<string>("defesa_calcDataInicial", "");

  // --- LÓGICA DERIVADA (Cálculos e Filtros) ---
  const durationNum = calcPrazo === "X" ? parseInt(calcCustomPrazo || "0", 10) : parseInt(calcPrazo, 10);
  const calcDataFinal = calculateEndDate(calcDataInicial, durationNum);

  const selectedItems = DEFESAS_TEMPLATES.filter((c) => selectedCodes.includes(c.code));
  
  const filteredCodes = DEFESAS_TEMPLATES.filter((item) => {
    const searchLower = searchTerm.toLowerCase();
    return (
      item.code.toLowerCase().includes(searchLower) ||
      item.title.toLowerCase().includes(searchLower) ||
      item.category.toLowerCase().includes(searchLower)
    );
  });

  // Só o 20012 (falta de acesso para leitura) usa os meses sem acesso (PA-62).
  const pedeMesesSemAcesso = selectedCodes.includes(CODIGO_FALTA_DE_LEITURA);

  const camposObrigatoriosVazios = !defesaAI.trim();

  // --- AÇÕES (Handlers) ---
  const toggleCode = (code: string) => {
    setSelectedCodes((prev) => (prev.includes(code) ? [] : [code]));
  };

  const montarTexto = () => {
    // O modelo já tem o ponto final depois do motivo e dos meses (PA-57).
    const semPontoFinal = (valor: string) => valor.trim().replace(/[.\s]+$/, "");
    const motivo = semPontoFinal(motivoIndeferimento);
    const meses = semPontoFinal(mesesSemAcesso);
    const textoMeses = /^\d+$/.test(meses) ? `${meses} ${Number(meses) === 1 ? "mês" : "meses"}` : meses;

    const finalTexts = selectedItems.map((item) => {
      let result = item.text.replace(/{DEFESA_AI}/g, () => defesaAI);
      if (textoMeses !== "") {
        result = result.replace(/\[INFORMAR MESES SEM ACESSO\]/g, () => textoMeses);
      }
      if (motivo !== "") {
        result = result.replace(
          /\[descrever aqui o fundamento específico para a decisão\]/g,
          () => motivo
        );
      }
      return result;
    });

    return finalTexts.join("\n\n---------------------------\n\n");
  };

  const handleGenerate = () => {
    if (selectedItems.length === 0) return;
    if (camposObrigatoriosVazios) {
      alert("Por favor, preencha o Nº da Defesa A.I.");
      return;
    }

    const texto = montarTexto();
    setGeneratedText(texto);
    setEmitido({ texto, defesaAI, matricula: filtroMatricula.matricula.trim() });
    setEntregue(false);
    setStep("generated");
  };

  // Compara com o texto gerado, e não com o editado: só avisa se os dados da tela dariam outro texto (PA-51).
  // Informar a matrícula depois de gerar sem ela não conta como mudança de cliente.
  const isTextoDesatualizado = step === "generated" && !!emitido && (
    montarTexto() !== emitido.texto ||
    (emitido.matricula !== "" && emitido.matricula !== filtroMatricula.matricula.trim())
  );

  const editarTexto = (texto: string) => {
    setGeneratedText(texto);
    setEntregue(false);
  };

  /** Ao trocar de caso no lote, limpa o que é do cliente anterior (PA-53). O código escolhido fica. */
  function prepararTrocaDeCaso(): boolean {
    const temDados = defesaAI.trim() !== "" || motivoIndeferimento.trim() !== "" || mesesSemAcesso.trim() !== "" || step === "generated";
    const jaEntregue = step === "generated" && entregue && !isTextoDesatualizado;
    if (temDados && !jaEntregue &&
      !window.confirm("Os dados da defesa e o texto deste caso serão apagados. Deseja trocar de caso?")
    ) return false;

    limparDadosDoCaso();
    return true;
  }

  function limparDadosDoCaso() {
    setStep("idle");
    setDefesaAI("");
    setMotivoIndeferimento("");
    setMesesSemAcesso("");
    setGeneratedText("");
    setEmitido(null);
    setEntregue(false);
  }

  const matriculaDoTexto = emitido?.matricula || filtroMatricula.matricula.trim();
  const defesaDoTexto = emitido?.defesaAI ?? defesaAI;

  // Campos que ainda faltam no texto, já contando o que foi editado à mão (PA-54).
  const pendencias = step === "generated" ? listarPendencias(generatedText) : [];

  const confirmarComPendencias = (acao: string) =>
    pendencias.length === 0 ||
    window.confirm(`Ainda falta preencher no texto:\n\n- ${pendencias.join("\n- ")}\n\nDeseja ${acao} mesmo assim?`);

  const handleCopy = async () => {
    if (!confirmarComPendencias("copiar")) return;
    await navigator.clipboard.writeText(generatedText);
    setEntregue(true);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  /** Data de hoje no horário local, AAAA-MM-DD. O toISOString usa UTC e, à noite, dá o dia seguinte (PA-61). */
  const hojeLocal = () => {
    const d = new Date();
    return [d.getFullYear(), String(d.getMonth() + 1).padStart(2, "0"), String(d.getDate()).padStart(2, "0")].join("-");
  };

  const downloadFile = (blob: Blob, ext: string) => {
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    const mat = matriculaDoTexto;
    a.download = mat
      ? `Resposta_Defesa_${mat}.${ext}`
      : `Resposta_Defesa_${hojeLocal()}.${ext}`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.URL.revokeObjectURL(url);
    setEntregue(true);
  };

  const handleDownloadWord = async () => {
    if (!confirmarComPendencias("baixar")) return;
    try {
      const blob = await exportarParecerWord({ texto_final: generatedText, protocolo: defesaDoTexto, autoInfracao: "", matricula: matriculaDoTexto, marcar_pendencias: true });
      downloadFile(blob, "docx");
    } catch (error: any) {
      console.error(error);
      alert(`Erro ao baixar o arquivo Word pelo servidor. ${error?.message ?? ""}`.trim());
    }
  };

  const handleDownloadPDF = async () => {
    if (!confirmarComPendencias("baixar")) return;
    try {
      const blob = await exportarParecerPDF({ texto_final: generatedText, protocolo: defesaDoTexto, autoInfracao: "", matricula: matriculaDoTexto, marcar_pendencias: true });
      downloadFile(blob, "pdf");
    } catch (error: any) {
      console.error(error);
      alert(`Erro ao baixar o arquivo PDF. ${error?.message ?? ""}`.trim());
    }
  };

  function limparTela() {
    if (!window.confirm("Tem certeza que deseja limpar a tela?")) return;
    
    limparDadosDoCaso();
    setSelectedCodes([]);
    setCalcPrazo("15");
    setCalcCustomPrazo("");
    setCalcDataInicial("");
    filtroMatricula.limparFiltro();
  }

  return {
    // Estados expostos para a UI
    dropdownOpen, setDropdownOpen, dropdownRef, calculatorRef,
    searchTerm, setSearchTerm,
    step, reviewMode, setReviewMode, copied,
    defesaAI, setDefesaAI,
    motivoIndeferimento, setMotivoIndeferimento,
    pedeMesesSemAcesso, mesesSemAcesso, setMesesSemAcesso,
    generatedText, setGeneratedText: editarTexto, isTextoDesatualizado, pendencias,
    showCalculator, setShowCalculator,
    calcPrazo, setCalcPrazo,
    calcCustomPrazo, setCalcCustomPrazo,
    calcDataInicial, setCalcDataInicial,
    calcDataFinal,
    selectedCodes, selectedItems, filteredCodes, camposObrigatoriosVazios,
    filtroMatricula,
    // Ações expostas
    toggleCode, handleGenerate, handleCopy, handleDownloadWord, handleDownloadPDF, limparTela
  };
}