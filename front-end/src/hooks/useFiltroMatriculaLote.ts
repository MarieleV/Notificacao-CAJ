// front-end/src/hooks/useFiltroMatriculaLote.ts
// Filtro de Matrícula reutilizável (mesmo comportamento da tela Redigir Notificação):
// - puxa os casos filtrados da tela Controle de Análises;
// - permite trabalhar em lote por responsável, navegando caso a caso;
// - busca os dados do cliente no Sansys ou na "Base de Dados do Cliente" carregada na tela de Notificação.
import { useEffect, useState } from "react";
import { useSessionStorage } from "./useSessionStorage";
import { useBuscaCliente } from "./useBuscaCliente";
import { kvGet } from "../utils/kvStorage";
import { CasoLote, importarCasosDoControleAnalises } from "../utils/controleAnalises";
import {
  BASE_CLIENTE_KEY, CLIENTE_VAZIO, ClienteLocalizado, LinhaBaseCliente,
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
 */
export function useFiltroMatriculaLote(prefixo: string) {
  const [modal, setModal] = useState<FiltroModalState | null>(null);

  const [casos, setCasos] = useSessionStorage<CasoLote[]>(`${prefixo}_loteCasos`, []);
  const [origemCasos, setOrigemCasos] = useSessionStorage<string>(`${prefixo}_loteOrigem`, "");
  const [filtroResponsavel, setFiltroResponsavel] = useSessionStorage(`${prefixo}_filtroResponsavel`, "");
  const [matricula, setMatricula] = useSessionStorage(`${prefixo}_matricula`, "");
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

  const { podeBuscar, buscando, buscar, cancelarBusca } = useBuscaCliente(
    baseCliente, baseHydrated, "na tela 'Redigir Notificação'"
  );

  // ── Derivados ───────────────────────────────────────────────────────────
  const responsaveisList = Array.from(
    new Set(casos.map((row) => String(row["Responsável"] || "").trim()).filter(Boolean))
  ).sort();

  const casosResponsavel = filtroResponsavel
    ? casos.filter((row) => String(row["Responsável"] || "").trim() === filtroResponsavel)
    : [];

  const totalCasos = casosResponsavel.length;
  const currentCasoIndex = casosResponsavel.findIndex((row) => String(row["Matrícula"] || "") === matricula);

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

    setClienteData(CLIENTE_VAZIO);
    buscar(matTrimmed, ({ cliente, aviso }) => {
      if (cliente) setClienteData(cliente);
      if (aviso) setModal({ type: "warning", message: aviso });
    });
  };

  const handleSearchMatricula = () => buscarMatricula(matricula);

  const alterarMatricula = (valor: string) => {
    setMatricula(valor);
    cancelarBusca();
    // Evita exibir dados de um cliente que não corresponde mais à matrícula digitada.
    if (clienteData.nomeCliente) setClienteData(CLIENTE_VAZIO);
  };

  const irParaMatricula = (mat: string) => {
    setMatricula(mat);
    if (podeBuscar) buscarMatricula(mat);
    else setClienteData(CLIENTE_VAZIO);
  };

  const handleSelectResponsavel = (resp: string) => {
    setFiltroResponsavel(resp);
    if (!resp) return;
    const primeiro = casos.find((row) => String(row["Responsável"] || "").trim() === resp);
    if (primeiro) irParaMatricula(String(primeiro["Matrícula"] || ""));
  };

  const navegarCaso = (direction: "next" | "prev") => {
    if (totalCasos === 0) return;
    let newIndex: number;
    if (direction === "next") {
      newIndex = currentCasoIndex >= 0 && currentCasoIndex < totalCasos - 1 ? currentCasoIndex + 1 : 0;
    } else {
      newIndex = currentCasoIndex > 0 ? currentCasoIndex - 1 : totalCasos - 1;
    }
    irParaMatricula(String(casosResponsavel[newIndex]["Matrícula"] || ""));
  };

  /** Limpa matrícula/responsável/cliente, mantendo os casos importados (igual à tela de Notificação). */
  const limparFiltro = () => {
    cancelarBusca();
    setMatricula("");
    setFiltroResponsavel("");
    setClienteData(CLIENTE_VAZIO);
  };

  return {
    modal, setModal,
    casos, origemCasos, importarDoControleAnalises,
    baseHydrated, podeBuscar, buscando,
    filtroResponsavel, responsaveisList, handleSelectResponsavel,
    casosResponsavel, totalCasos, currentCasoIndex, navegarCaso,
    matricula, setMatricula: alterarMatricula, handleSearchMatricula,
    clienteData,
    limparFiltro,
  };
}

export type FiltroMatriculaLote = ReturnType<typeof useFiltroMatriculaLote>;
