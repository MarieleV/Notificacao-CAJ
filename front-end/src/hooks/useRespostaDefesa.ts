import { useState } from "react";
import { useSessionStorage } from "./useSessionStorage";
import { useFiltroMatriculaLote } from "./useFiltroMatriculaLote";
import { calculateEndDate } from "../utils/dates";
import { DEFESAS_TEMPLATES } from "../services/defesas";
import { listarPendencias } from "../utils/pendenciasDefesa";
import { exportarParecerWord, exportarParecerPDF } from "../services/api";

export function useRespostaDefesa() {
  // 1. Estados da Interface
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [reviewMode, setReviewMode] = useState<"preview" | "edit">("preview");
  const [copied, setCopied] = useState(false);
  const [showCalculator, setShowCalculator] = useState(false);

  // Filtro de Matrícula (lote por responsável — mesmo da tela Redigir Notificação)
  const filtroMatricula = useFiltroMatriculaLote("defesa", prepararTrocaDeCaso);

  // 2. Estados dos Dados
  const [step, setStep] = useSessionStorage<"idle" | "generated">("defesa_step", "idle");
  const [selectedCodes, setSelectedCodes] = useSessionStorage<string[]>("defesa_selectedCodes", []);
  const [defesaAI, setDefesaAI] = useSessionStorage("defesa_defesaAI", "");
  const [motivoIndeferimento, setMotivoIndeferimento] = useSessionStorage("defesa_motivoIndeferimento", "");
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

  const camposObrigatoriosVazios = !defesaAI.trim();

  // --- AÇÕES (Handlers) ---
  const toggleCode = (code: string) => {
    setSelectedCodes((prev) => (prev.includes(code) ? [] : [code]));
  };

  const montarTexto = () => {
    const finalTexts = selectedItems.map((item) => {
      let result = item.text.replace(/{DEFESA_AI}/g, defesaAI);
      if (motivoIndeferimento.trim() !== "") {
        result = result.replace(
          /\[descrever aqui o fundamento específico para a decisão\]/g,
          motivoIndeferimento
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
    const temDados = defesaAI.trim() !== "" || motivoIndeferimento.trim() !== "" || step === "generated";
    const jaEntregue = step === "generated" && entregue && !isTextoDesatualizado;
    if (temDados && !jaEntregue &&
      !window.confirm("O nº da defesa, o motivo e o texto deste caso serão apagados. Deseja trocar de caso?")
    ) return false;

    limparDadosDoCaso();
    return true;
  }

  function limparDadosDoCaso() {
    setStep("idle");
    setDefesaAI("");
    setMotivoIndeferimento("");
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

  const downloadFile = (blob: Blob, ext: string) => {
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    const mat = matriculaDoTexto;
    a.download = mat
      ? `Resposta_Defesa_${mat}.${ext}`
      : `Resposta_Defesa_${new Date().toISOString().split("T")[0]}.${ext}`;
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
    dropdownOpen, setDropdownOpen,
    searchTerm, setSearchTerm,
    step, reviewMode, setReviewMode, copied,
    defesaAI, setDefesaAI,
    motivoIndeferimento, setMotivoIndeferimento,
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