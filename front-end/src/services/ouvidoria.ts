export type DecisaoType = "deferir" | "indeferir" | "parcial" | null;
export type TipoCasoType = "leitura" | "servico" | "corte_cavalete" | "hd" | "bypass" | "clandestina" | "la_padronizada" | "la_cadastral" | "prorrogacao" | "termo_prorrogacao";
/** Dias úteis que o termo de prorrogação soma ao prazo do Auto de Infração. */
export type PrazoTermoType = 30 | 60 | 90;
export type DefesaType = "com_defesa" | "sem_defesa";