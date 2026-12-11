import { ClienteLocalizado } from "../utils/baseCliente";
import { apiFetch, throwApiError } from "./http";

/** Dados de Análises Pendentes lidos da réplica do Sansys, no lugar das três planilhas. */
export interface AnalisesSansys {
  analises: { dataSolicitacao: string; codigo: string; matricula: string; funcionario: string; situacao: string }[];
  emAndamento: { matricula: string; situacao: string }[];
  executadas: { matricula: string; codigoEncerramento: string; situacao: string }[];
}

// Cache da página: a situação só muda quando o servidor é reconfigurado.
let cacheStatus: Promise<boolean> | null = null;

/** Diz se o servidor tem a conexão com o Sansys configurada. Na dúvida, `false`: valem as planilhas. */
export function obterStatusSansys(): Promise<boolean> {
  if (!cacheStatus) {
    cacheStatus = (async () => {
      const response = await apiFetch("/sansys/status");
      if (!response.ok) return false;
      return (await response.json())?.configurado === true;
    })().catch(() => {
      cacheStatus = null; // permite tentar de novo na próxima tela
      return false;
    });
  }
  return cacheStatus;
}

/** @param desde primeira data das padronizações, no formato AAAA-MM-DD */
export async function buscarAnalisesSansys(desde: string): Promise<AnalisesSansys> {
  const response = await apiFetch(`/sansys/analises?desde=${encodeURIComponent(desde)}`);
  if (!response.ok) await throwApiError(response, "Não foi possível buscar as análises no Sansys.");
  return response.json();
}

/** Busca um cliente pela matrícula com dígito. `cliente` é `null` quando ela não existe no Sansys. */
export async function buscarClienteSansys(
  matricula: string
): Promise<{ cliente: ClienteLocalizado | null; totalCadastros: number }> {
  const response = await apiFetch(`/sansys/clientes/${encodeURIComponent(matricula)}`);
  if (response.status === 404) return { cliente: null, totalCadastros: 0 };
  if (!response.ok) await throwApiError(response, "Não foi possível buscar o cliente no Sansys.");
  return response.json();
}
