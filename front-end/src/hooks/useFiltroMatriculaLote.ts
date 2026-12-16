// front-end/src/hooks/useFiltroMatriculaLote.ts
// Filtro de Matrícula reutilizável (mesmo comportamento da tela Redigir Notificação):
// - puxa os casos filtrados da tela Controle de Análises;
// - permite trabalhar em lote por responsável, navegando caso a caso;
// - busca os dados do cliente na "Base de Dados do Cliente" carregada na tela de Notificação.
import { useEffect, useState } from "react";
import { useSessionStorage } from "./useSessionStorage";
import { kvGet } from "../utils/kvStorage";
import { CasoLote, importarCasosDoControleAnalises, posicaoNoLote } from "../utils/controleAnalises";
import {
  BASE_CLIENTE_KEY, CLIENTE_VAZIO, ClienteLocalizado, LinhaBaseCliente, buscarClienteNaBase,
} from "../utils/baseCliente";

export type { ClienteLocalizado };

export type FiltroModalType = "success" | "warning" | "error";

export interface FiltroModalState {
  type: FiltroModalType;
  message: string;
}

/**
 * @param prefixo prefixo das chaves do sessionStorage (ex.: "calc", "defesa"),
 *                para que cada tela mantenha seu próprio filtro.
 * @param antesDeTrocarCaso chamada antes de ir para outro caso do lote; se devolver `false`, a troca é cancelada.
 */
export function useFiltroMatriculaLote(prefixo: string, antesDeTrocarCaso?: () => boolean) {
  const [modal, setModal] = useState<FiltroModalState | null>(null);

  const [casos, setCasos] = useSessionStorage<CasoLote[]>(`${prefixo}_loteCasos`, []);
  const [origemCasos, setOrigemCasos] = useSessionStorage<string>(`${prefixo}_loteOrigem`, "");
  const [filtroResponsavel, setFiltroResponsavel] = useSessionStorage(`${prefixo}_filtroResponsavel`, "");
  const [matricula, setMatricula] = useSessionStorage(`${prefixo}_matricula`, "");
  // Caso aberto no lote. A matrícula não basta para saber a posição: ela pode se repetir (PA-52).
  const [casoAtualId, setCasoAtualId] = useSessionStorage(`${prefixo}_casoAtualId`, "");
  const [clienteData, setClienteData] = useSessionStorage<ClienteLocalizado>(`${prefixo}_clienteData`, CLIENTE_VAZIO);

  // Base de clientes (somente leitura): é carregada na tela Redigir Notificação e persistida no IndexedDB.
  const [baseCliente, setBaseCliente] = useState<LinhaBaseCliente[]>([]);
  const [baseHydrated, setBaseHydrated] = useState(false);

  useEffect(() => {
    let cancelled = false;
    kvGet<LinhaBaseCliente[]>(BASE_CLIENTE_KEY)
      .then((saved) => {
        if (!cancelled && saved && saved.length > 0) setBaseCliente(saved);
      })
      .catch((e) => console.warn("Erro ao ler a base de clientes salva:", e))
      .finally(() => {
        if (!cancelled) setBaseHydrated(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // ── Derivados ───────────────────────────────────────────────────────────
  const responsaveisList = Array.from(
    new Set(casos.map((row) => String(row["Responsável"] || "").trim()).filter(Boolean))
  ).sort();

  const casosResponsavel = filtroResponsavel
    ? casos.filter((row) => String(row["Responsável"] || "").trim() === filtroResponsavel)
    : [];

  const totalCasos = casosResponsavel.length;
  const currentCasoIndex = posicaoNoLote(casosResponsavel, casoAtualId, matricula, (row) => String(row["Matrícula"] || ""));

  // ── Ações ───────────────────────────────────────────────────────────────
  const importarDoControleAnalises = () => {
    // Mesma lista filtrada e ordenada que aparece na tela Controle de Análises.
    const resultado = importarCasosDoControleAnalises();
    if (!resultado.ok) {
      setModal({ type: resultado.tipo, message: resultado.mensagem });
      return;
    }
    setCasos(resultado.casos);
    setOrigemCasos(resultado.origem);
    setFiltroResponsavel("");
    setModal({ type: "success", message: resultado.mensagem });
  };

  const buscarMatricula = (mat: string) => {
    const matTrimmed = String(mat || "").trim();
    if (!matTrimmed) return;

    if (baseCliente.length === 0) {
      setClienteData(CLIENTE_VAZIO);
      setModal({
        type: "warning",
        message: baseHydrated
          ? "A 'Base de Dados do Cliente' ainda não foi carregada. Faça o upload dela na tela 'Redigir Notificação' para que a busca por matrícula funcione."
          : "Carregando a 'Base de Dados do Cliente'... aguarde um instante e clique em 'Buscar' novamente.",
      });
      return;
    }

    const cliente = buscarClienteNaBase(baseCliente, matTrimmed);
    if (cliente) {
      setClienteData(cliente);
    } else {
      setClienteData(CLIENTE_VAZIO);
      setModal({
        type: "warning",
        message: `A matrícula "${matTrimmed}" não foi encontrada na "Base de Dados do Cliente". Verifique se o arquivo correto foi carregado na tela 'Redigir Notificação'.`,
      });
    }
  };

  const handleSearchMatricula = () => buscarMatricula(matricula);

  const alterarMatricula = (valor: string) => {
    setMatricula(valor);
    // Evita exibir dados de um cliente que não corresponde mais à matrícula digitada.
    if (clienteData.nomeCliente) setClienteData(CLIENTE_VAZIO);
  };

  const irParaMatricula = (mat: string) => {
    setMatricula(mat);
    if (baseCliente.length > 0) buscarMatricula(mat);
    else setClienteData(CLIENTE_VAZIO);
  };

  const irParaCaso = (caso: CasoLote) => {
    setCasoAtualId(caso.uniqueId);
    irParaMatricula(String(caso["Matrícula"] || ""));
  };

  const handleSelectResponsavel = (resp: string) => {
    const primeiro = resp ? casos.find((row) => String(row["Responsável"] || "").trim() === resp) : undefined;
    if (primeiro && antesDeTrocarCaso && !antesDeTrocarCaso()) return;
    setFiltroResponsavel(resp);
    if (primeiro) irParaCaso(primeiro);
  };

  const navegarCaso = (direction: "next" | "prev") => {
    if (totalCasos === 0) return;
    if (antesDeTrocarCaso && !antesDeTrocarCaso()) return;
    let newIndex: number;
    if (direction === "next") {
      newIndex = currentCasoIndex >= 0 && currentCasoIndex < totalCasos - 1 ? currentCasoIndex + 1 : 0;
    } else {
      newIndex = currentCasoIndex > 0 ? currentCasoIndex - 1 : totalCasos - 1;
    }
    irParaCaso(casosResponsavel[newIndex]);
  };

  /** Limpa matrícula/responsável/cliente, mantendo os casos importados (igual à tela de Notificação). */
  const limparFiltro = () => {
    setMatricula("");
    setCasoAtualId("");
    setFiltroResponsavel("");
    setClienteData(CLIENTE_VAZIO);
  };

  return {
    modal, setModal,
    casos, origemCasos, importarDoControleAnalises,
    baseCliente, baseHydrated,
    filtroResponsavel, responsaveisList, handleSelectResponsavel,
    casosResponsavel, totalCasos, currentCasoIndex, navegarCaso,
    matricula, setMatricula: alterarMatricula, handleSearchMatricula,
    clienteData,
    limparFiltro,
  };
}

export type FiltroMatriculaLote = ReturnType<typeof useFiltroMatriculaLote>;
