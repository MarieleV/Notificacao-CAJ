import { useState } from "react";
import { useSessionStorage } from "./useSessionStorage";
import { useFiltroMatriculaLote } from "./useFiltroMatriculaLote";
import { parseMonthYear } from "../utils/dates";
import { maskMonthYear, maskBRL, fmtBRL, fmtVolume, lerNumero } from "../utils/masks";

export interface ManualRow {
  id: number;
  monthYear: string;
  consumption: string;
  irregularConsumption: string;
  correctValue: string;
  correctService: string;
  chargedValue: string;
  chargedService: string;
}

// Contador de ids das linhas. Como as linhas ficam salvas no sessionStorage,
// o contador é ajustado (syncUid) para começar depois do maior id já salvo;
// caso contrário, após recarregar a página, linhas novas repetiriam ids.
let uid = 1;
const newId = () => uid++;
const syncUid = (rows: ManualRow[]) => {
  for (const r of rows) {
    if (r.id >= uid) uid = r.id + 1;
  }
};

// Primeiro e último mês válidos (MM/AAAA) das linhas, independentemente da ordem na tabela.
const getPeriodBounds = (rows: ManualRow[]) => {
  const months = rows
    .map(r => ({ label: r.monthYear, date: parseMonthYear(r.monthYear) }))
    .filter((m): m is { label: string; date: Date } => m.date !== null)
    .sort((a, b) => a.date.getTime() - b.date.getTime());

  if (months.length === 0) return { startMonth: "[MM/AAAA]", endMonth: "[MM/AAAA]" };
  return { startMonth: months[0].label, endMonth: months[months.length - 1].label };
};

/** Ordena as linhas pelo mês; as de mês em branco ou inválido ficam no fim, na ordem em que estavam (PA-80). */
const ordenarPorMes = (rows: ManualRow[]) => {
  const chave = (r: ManualRow) => parseMonthYear(r.monthYear)?.getTime() ?? null;
  return [...rows].sort((a, b) => {
    const ka = chave(a), kb = chave(b);
    if (ka === null || kb === null) return ka === kb ? 0 : ka === null ? 1 : -1;
    return ka - kb;
  });
};

/** Arredonda para centavos e evita o "-0", que aparecia como "-R$ 0,00" (PA-77). */
const centavos = (n: number) => Math.round(n * 100) / 100 + 0;

/** Marcadores que o laudo usa quando falta um dado complementar, com o nome do campo na tela (PA-75). */
const MARCADORES_DO_LAUDO: [string, string][] = [
  ["[Nº do AI]", "Número do AI"],
  ["[data]", "Data da retirada da irregularidade"],
  ["[consumo]", "Maior consumo após a regularização"],
  ["[MM/AAAA]", "Mês de referência desse consumo"],
];

/** Campos complementares que ainda aparecem como marcador no texto do laudo. */
export const pendenciasDoLaudo = (texto: string) =>
  MARCADORES_DO_LAUDO.filter(([marcador]) => texto.includes(marcador)).map(([, campo]) => campo);

const CAMPOS_DE_CONSUMO: (keyof ManualRow)[] = ["consumption", "irregularConsumption"];
const limparConsumo = (val: string) => val.replace(/[^0-9.,]/g, "");

/** Consumo digitado que não dá para ler como número (ex.: "1,5,2"). */
export const consumoInvalido = (val: string) => val.trim() !== "" && lerNumero(val) === null;

/** Ao sair do campo, deixa o consumo no formato brasileiro ("10.5" -> "10,5"). Se não entender, mantém o que foi digitado. */
const normalizarConsumo = (val: string) => {
  const n = lerNumero(val);
  return n === null ? val : fmtVolume(n);
};

/** Erro do mês de cada linha (PA-72), por id: em branco, incompleto, inexistente ou repetido. */
export function errosDeMes(rows: ManualRow[]): Map<number, string> {
  const erros = new Map<number, string>();
  const vistos = new Set<string>();
  for (const r of rows) {
    const mes = parseMonthYear(r.monthYear);
    if (r.monthYear === "") erros.set(r.id, "mês em branco");
    else if (!mes || Number(r.monthYear.slice(3)) < 2000) erros.set(r.id, `mês inválido (${r.monthYear})`);
    else if (vistos.has(r.monthYear)) erros.set(r.id, `mês repetido (${r.monthYear})`);
    else vistos.add(r.monthYear);
  }
  return erros;
}

/** O que precisa ser corrigido nas linhas antes de gerar o laudo. */
function listarProblemas(rows: ManualRow[]): string[] {
  const erros = errosDeMes(rows);
  return rows.flatMap((r, i) => {
    const problemas: string[] = [];
    const erroMes = erros.get(r.id);
    if (erroMes) problemas.push(`linha ${i + 1}: ${erroMes}`);
    if (consumoInvalido(r.consumption) || consumoInvalido(r.irregularConsumption)) problemas.push(`linha ${i + 1}: consumo inválido`);
    return problemas;
  });
}

interface LaudoEmitido { texto: string; matricula: string }

const parseCurrency = (val: string) => {
  if (!val) return 0;
  return parseFloat(val.replace(/\./g, "").replace(",", ".")) || 0;
};

export function useCalculadoraMulta() {
  // Filtro de Matrícula (lote por responsável — mesmo da tela Redigir Notificação)
  const filtroMatricula = useFiltroMatriculaLote("calc", prepararTrocaDeCaso);

  // ─── Estados com Persistência (Session Storage) ───
  const [waterRows, setWaterRows] = useSessionStorage<ManualRow[]>("calc_waterRows", []);
  const [sewageRows, setSewageRows] = useSessionStorage<ManualRow[]>("calc_sewageRows", []);
  
  const [waterPeriod, setWaterPeriod] = useSessionStorage("calc_waterPeriod", "");
  const [sewagePeriod, setSewagePeriod] = useSessionStorage("calc_sewagePeriod", "");

  const [aiNumber, setAiNumber] = useSessionStorage("calc_aiNumber", "");
  const [removalDate, setRemovalDate] = useSessionStorage("calc_removalDate", "");
  const [baseConsumption, setBaseConsumption] = useSessionStorage("calc_baseConsumption", "");
  const [postRegRef, setPostRegRef] = useSessionStorage("calc_postRegRef", "");

  // Garante que novos ids não colidam com os das linhas restauradas do sessionStorage
  syncUid(waterRows);
  syncUid(sewageRows);

  // Laudos, mesmo editados, ficam salvos ao ir para outra tela e voltar (PA-74).
  const [waterReportText, setWaterReportText] = useSessionStorage("calc_waterReportText", "");
  const [sewageReportText, setSewageReportText] = useSessionStorage("calc_sewageReportText", "");
  // Laudo como foi gerado, para saber se os dados da tela mudaram depois (PA-70).
  const [waterEmitido, setWaterEmitido] = useSessionStorage<LaudoEmitido | null>("calc_waterEmitido", null);
  const [sewageEmitido, setSewageEmitido] = useSessionStorage<LaudoEmitido | null>("calc_sewageEmitido", null);

  // ─── Estados Temporários (Sem Persistência) ───
  const [copiedWater, setCopiedWater] = useState(false);
  const [copiedSewage, setCopiedSewage] = useState(false);

  // ─── Lógica de Manuseio das Linhas ───
  function handleGeneratePeriod(rangeVal: string, type: "water" | "sewage") {
    if (!rangeVal) return;
    const parts = rangeVal.split(" a ");
    const start = parseMonthYear(parts[0]);
    const end = parts.length > 1 ? parseMonthYear(parts[1]) : start;

    if (!start || !end || start > end) return;

    const generatedRows: ManualRow[] = [];
    let current = new Date(start);

    while (current <= end) {
      const mm = String(current.getMonth() + 1).padStart(2, "0");
      const yyyy = current.getFullYear();
      
      generatedRows.push({
        id: newId(),
        monthYear: `${mm}/${yyyy}`,
        consumption: "",
        irregularConsumption: "",
        correctValue: "",
        correctService: "",
        chargedValue: "",
        chargedService: ""
      });
      current.setMonth(current.getMonth() + 1);
    }

    const setFn = type === "water" ? setWaterRows : setSewageRows;
    
    setFn((prev) => {
      const existingMonths = prev.map(r => r.monthYear);
      const filteredRows = generatedRows.filter(r => !existingMonths.includes(r.monthYear));
      return ordenarPorMes([...prev, ...filteredRows]);
    });
  }

  function addRow(type: "water" | "sewage") {
    const newRow: ManualRow = { 
      id: newId(), monthYear: "", consumption: "", irregularConsumption: "",
      correctValue: "", correctService: "", chargedValue: "", chargedService: ""
    };
    if (type === "water") setWaterRows(p => [...p, newRow]);
    else setSewageRows(p => [...p, newRow]);
  }

  function removeRow(id: number, type: "water" | "sewage") {
    if (type === "water") setWaterRows(p => p.filter(r => r.id !== id));
    else setSewageRows(p => p.filter(r => r.id !== id));
  }

  function changeRow(id: number, field: keyof ManualRow, val: string, type: "water" | "sewage") {
    const setFn = type === "water" ? setWaterRows : setSewageRows;
    
    setFn(p => p.map(r => {
      if (r.id !== id) return r;
      if (field === "monthYear") return { ...r, monthYear: maskMonthYear(val) };
      if (CAMPOS_DE_CONSUMO.includes(field)) {
        return { ...r, [field]: limparConsumo(val) };
      }
      if (["correctValue", "correctService", "chargedValue", "chargedService"].includes(field)) {
        return { ...r, [field]: maskBRL(val) };
      }
      return r;
    }));
  }

  function normalizarCelula(id: number, field: keyof ManualRow, type: "water" | "sewage") {
    if (!CAMPOS_DE_CONSUMO.includes(field)) return;
    const setFn = type === "water" ? setWaterRows : setSewageRows;
    setFn(p => p.map(r => (r.id === id ? { ...r, [field]: normalizarConsumo(String(r[field])) } : r)));
  }

  /** Lê o valor colado. Se não entender, avisa e devolve `null`, sem mexer no campo (PA-71). */
  function lerValorColado(texto: string): number | null {
    const n = lerNumero(texto);
    if (n === null) {
      alert(`Não foi possível usar o valor colado: "${texto.trim().slice(0, 60)}". Cole um valor por vez, sem sinal negativo, como 1.360,50.`);
    }
    return n;
  }

  function colarNaCelula(id: number, field: keyof ManualRow, texto: string, type: "water" | "sewage") {
    const n = lerValorColado(texto);
    if (n === null) return;
    changeRow(id, field, CAMPOS_DE_CONSUMO.includes(field) ? fmtVolume(n) : n.toFixed(2), type);
  }

  // ─── Lógica do "Arrastar do Excel" ───
  function applyFillRange(type: "water" | "sewage", field: keyof ManualRow, startIdx: number, endIdx: number, val: string) {
    const min = Math.min(startIdx, endIdx);
    const max = Math.max(startIdx, endIdx);
    const setFn = type === "water" ? setWaterRows : setSewageRows;
    
    setFn(prev => prev.map((r, i) => {
      if (i >= min && i <= max) {
        let formattedVal = val;
        // Aplica a máscara correta para o campo replicado
        if (CAMPOS_DE_CONSUMO.includes(field)) {
          formattedVal = limparConsumo(val);
        } else if (["correctValue", "correctService", "chargedValue", "chargedService"].includes(field)) {
          formattedVal = maskBRL(val);
        }
        return { ...r, [field]: formattedVal };
      }
      return r;
    }));
  }

  // ─── Motor de Cálculo ───
  function calculateResults(rows: ManualRow[]) {
    let totalM3 = 0;
    let grandCorrect = 0;
    let grandCharged = 0;

    const calcRows = rows.map(row => {
      const correctVal = parseCurrency(row.correctValue);
      const correctServ = parseCurrency(row.correctService);
      const chargedVal = parseCurrency(row.chargedValue);
      const chargedServ = parseCurrency(row.chargedService);
      
      const consReg = lerNumero(row.consumption) ?? 0;
      const consIrreg = lerNumero(row.irregularConsumption) ?? 0;
      
      const diffM3 = Number((consReg - consIrreg).toFixed(2));

      const totalCorrect = centavos(correctVal + correctServ);
      const totalCharged = centavos(chargedVal + chargedServ);
      const diff = centavos(totalCorrect - totalCharged);

      totalM3 += diffM3;
      grandCorrect += totalCorrect;
      grandCharged += totalCharged;

      return { row, totalCorrect, totalCharged, diff, diffM3 };
    });

    grandCorrect = centavos(grandCorrect);
    grandCharged = centavos(grandCharged);
    const grandDiff = centavos(grandCorrect - grandCharged);
    totalM3 = Number(totalM3.toFixed(2));

    return { calcRows, totalM3, grandCorrect, grandCharged, grandDiff };
  }

  const waterResults = calculateResults(waterRows);
  const sewageResults = calculateResults(sewageRows);

  // ─── Geração de Texto ───
  const consumoBaseInvalido = consumoInvalido(baseConsumption);
  const problemasDe = (rows: ManualRow[]) =>
    rows.length === 0 ? [] : [...listarProblemas(rows), ...(consumoBaseInvalido ? ["consumo base inválido"] : [])];
  const waterProblemas = problemasDe(waterRows);
  const sewageProblemas = problemasDe(sewageRows);

  function montarLaudo(type: "water" | "sewage"): string {
    const isWater = type === "water";
    const rows = isWater ? waterRows : sewageRows;
    const results = isWater ? waterResults : sewageResults;
    const titleType = isWater ? "água" : "esgoto";

    if (rows.length === 0) return "";
    
    const qtdMeses = rows.length;
    const { startMonth, endMonth } = getPeriodBounds(rows);
    
    const textAi = aiNumber || "[Nº do AI]";
    const textData = removalDate || "[data]";
    const textConsumoBase = normalizarConsumo(baseConsumption) || "[consumo]";
    const textRef = postRegRef || "[MM/AAAA]";
    const textMeses = qtdMeses === 1 ? "1 mês" : `${qtdMeses} meses`;

    const formattedTotalM3 = String(results.totalM3).replace(".", ",");

    return `Cálculo do consumo estimado de ${titleType} ref. ${textAi}.
Data da retirada da irregularidade: ${textData}.
${textMeses}, com consumo impactado pela violação: ${startMonth} até ${endMonth}.
Maior consumo mês cheio lido após a regularização: ${textConsumoBase} m³ REF. ${textRef}.
Valor total do consumo estimado no período: ${fmtBRL(results.grandCorrect)}.
Valor pago pelo cliente no período da irregularidade: ${fmtBRL(results.grandCharged)}.
Valor a ser lançado: ${fmtBRL(results.grandDiff)}.
Volume total recuperado: ${formattedTotalM3} m³.`;
  }

  function handleGenerateText(type: "water" | "sewage") {
    const isWater = type === "water";
    if ((isWater ? waterRows : sewageRows).length === 0) return;
    if ((isWater ? waterProblemas : sewageProblemas).length > 0) return;

    const texto = montarLaudo(type);
    const emitido = { texto, matricula: filtroMatricula.matricula.trim() };
    if (isWater) {
      setWaterReportText(texto);
      setWaterEmitido(emitido);
    } else {
      setSewageReportText(texto);
      setSewageEmitido(emitido);
    }
  }

  // Compara com o laudo gerado, e não com o editado: só avisa se os dados da tela dariam outro laudo (PA-70).
  const desatualizado = (type: "water" | "sewage", textoNaTela: string, emitido: LaudoEmitido | null) =>
    textoNaTela !== "" && !!emitido && (
      montarLaudo(type) !== emitido.texto ||
      (emitido.matricula !== "" && emitido.matricula !== filtroMatricula.matricula.trim())
    );
  const isWaterDesatualizado = desatualizado("water", waterReportText, waterEmitido);
  const isSewageDesatualizado = desatualizado("sewage", sewageReportText, sewageEmitido);

  function handleCopy(text: string, setCopiedState: React.Dispatch<React.SetStateAction<boolean>>) {
    if (!text) return;
    const faltam = pendenciasDoLaudo(text);
    if (faltam.length > 0 && !window.confirm(`O laudo ainda tem campos por preencher: ${faltam.join(", ")}. Deseja copiar mesmo assim?`)) return;
    navigator.clipboard.writeText(text).catch(() => {
      const el = document.createElement("textarea");
      el.value = text;
      document.body.appendChild(el);
      el.select();
      document.execCommand("copy");
      document.body.removeChild(el);
    });
    setCopiedState(true);
    setTimeout(() => setCopiedState(false), 2000);
  }

  /** Ao trocar de caso no lote, limpa o que é do cliente anterior (PA-69). */
  function prepararTrocaDeCaso(): boolean {
    const temDados = waterRows.length > 0 || sewageRows.length > 0 ||
      [aiNumber, removalDate, baseConsumption, postRegRef, waterReportText, sewageReportText].some((v) => v.trim() !== "");
    if (temDados && !window.confirm("As tabelas, os dados complementares e os laudos deste caso serão apagados. Deseja trocar de caso?")) {
      return false;
    }
    limparDadosDoCaso();
    return true;
  }

  function limparTela() {
    if (!window.confirm("Tem certeza que deseja limpar todos os dados da calculadora?")) return;
    
    limparDadosDoCaso();
    filtroMatricula.limparFiltro();
  }

  function limparDadosDoCaso() {
    setWaterRows([]);
    setSewageRows([]);
    setWaterPeriod("");
    setSewagePeriod("");
    setAiNumber("");
    setRemovalDate("");
    setBaseConsumption("");
    setPostRegRef("");
    setWaterReportText("");
    setSewageReportText("");
    setWaterEmitido(null);
    setSewageEmitido(null);
  }

  return {
    waterRows, waterPeriod, setWaterPeriod,
    waterReportText, setWaterReportText, copiedWater, setCopiedWater, waterResults, waterProblemas, isWaterDesatualizado,
    
    sewageRows, sewagePeriod, setSewagePeriod,
    sewageReportText, setSewageReportText, copiedSewage, setCopiedSewage, sewageResults, sewageProblemas, isSewageDesatualizado,

    aiNumber, setAiNumber, removalDate, setRemovalDate,
    baseConsumption, consumoBaseInvalido, postRegRef, setPostRegRef,
    setBaseConsumption: (val: string) => setBaseConsumption(limparConsumo(val)),
    normalizarConsumoBase: () => setBaseConsumption(normalizarConsumo),
    colarConsumoBase: (texto: string) => {
      const n = lerValorColado(texto);
      if (n !== null) setBaseConsumption(fmtVolume(n));
    },

    handleGeneratePeriod, addRow, removeRow, changeRow, normalizarCelula, colarNaCelula,
    applyFillRange, handleGenerateText, handleCopy, limparTela,
    filtroMatricula
  };
}