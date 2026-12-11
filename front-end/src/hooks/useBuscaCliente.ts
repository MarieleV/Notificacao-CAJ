// Busca dos dados do cliente por matrícula, usada pelo Redator, pelo Retorno de Defesa e pela
// Tabela de Multas. Consulta o Sansys quando o servidor está configurado; sem ele, ou se ele
// falhar, usa a "Base de Dados do Cliente" (planilha).
import { useEffect, useRef, useState } from "react";
import { buscarClienteSansys, obterStatusSansys } from "../services/sansys";
import { ClienteLocalizado, LinhaBaseCliente, buscarClienteNaBase } from "../utils/baseCliente";

export interface ResultadoBusca {
  cliente: ClienteLocalizado | null;
  /** Mensagem para o usuário, quando há algo a conferir ou corrigir. */
  aviso?: string;
}

export function useSansysDisponivel(): boolean {
  const [disponivel, setDisponivel] = useState(false);
  useEffect(() => {
    let cancelado = false;
    obterStatusSansys().then((valor) => {
      if (!cancelado) setDisponivel(valor);
    });
    return () => {
      cancelado = true;
    };
  }, []);
  return disponivel;
}

/** @param ondeCarregar texto que diz onde fica o upload da planilha, usado nas mensagens */
export function useBuscaCliente(base: LinhaBaseCliente[], baseHydrated: boolean, ondeCarregar: string) {
  const sansysDisponivel = useSansysDisponivel();
  const [buscando, setBuscando] = useState(false);

  // Só a busca mais recente vale. Sem isso, ao trocar de caso depressa, uma resposta atrasada
  // colocaria os dados de um cliente na notificação de outro.
  const ultimaBusca = useRef(0);

  const cancelarBusca = () => {
    ultimaBusca.current++;
    setBuscando(false);
  };
  useEffect(() => () => { ultimaBusca.current++; }, []);

  const buscarNaPlanilha = (matricula: string): ResultadoBusca => {
    if (base.length === 0) {
      return {
        cliente: null,
        aviso: baseHydrated
          ? `A "Base de Dados do Cliente" ainda não foi carregada. Faça o upload dela ${ondeCarregar} para que a busca por matrícula funcione.`
          : `Carregando a "Base de Dados do Cliente"... aguarde um instante e clique em "Buscar" novamente.`,
      };
    }
    const cliente = buscarClienteNaBase(base, matricula);
    return cliente
      ? { cliente }
      : {
          cliente: null,
          aviso: `A matrícula "${matricula}" não foi encontrada na "Base de Dados do Cliente". Verifique se o arquivo correto foi carregado ${ondeCarregar}.`,
        };
  };

  const buscarNoSansys = async (matricula: string): Promise<ResultadoBusca> => {
    try {
      const { cliente, totalCadastros } = await buscarClienteSansys(matricula);
      if (!cliente) return { cliente: null, aviso: `A matrícula "${matricula}" não foi encontrada no Sansys.` };
      if (totalCadastros > 1) {
        return {
          cliente,
          aviso: `A matrícula "${matricula}" tem mais de um morador ou hidrômetro ativo no Sansys. Confira os dados do cliente antes de usar.`,
        };
      }
      return { cliente };
    } catch (error) {
      const mensagem = error instanceof Error ? error.message : "Não foi possível buscar o cliente no Sansys.";
      if (base.length === 0) return { cliente: null, aviso: mensagem };
      const cliente = buscarClienteNaBase(base, matricula);
      return {
        cliente,
        aviso: cliente
          ? `${mensagem} Os dados deste cliente vieram da planilha carregada.`
          : `${mensagem} A matrícula também não está na planilha carregada.`,
      };
    }
  };

  /** Chama `aoTerminar` com o resultado, a menos que outra busca tenha começado ou esta tenha sido cancelada. */
  const buscar = (matricula: string, aoTerminar: (resultado: ResultadoBusca) => void) => {
    const numero = ++ultimaBusca.current;
    if (!sansysDisponivel) {
      setBuscando(false);
      aoTerminar(buscarNaPlanilha(matricula));
      return;
    }
    setBuscando(true);
    buscarNoSansys(matricula).then((resultado) => {
      if (numero !== ultimaBusca.current) return;
      setBuscando(false);
      aoTerminar(resultado);
    });
  };

  return { sansysDisponivel, podeBuscar: sansysDisponivel || base.length > 0, buscando, buscar, cancelarBusca };
}
