// Campos que o operador precisa completar na resposta de defesa (PA-54).
// O Word e o PDF usam a mesma regra (PENDENCIAS_REGEX em backend-caj/src/services/documentService.js);
// mantenha as duas iguais.
const PENDENCIAS_REGEX = /(R\$\s*(?=[\d.,]*X)[\dX.]*[\dX](?:,[\dX]{2})?|\b(?=[\d/]*X)[\dX]{2}\/[\dX]{2}\/[\dX]{4}\b|\${3,}|\bX{4,}\b|de\/em(?= [\dX]+ dias)|\bXX(?= dias)|indeferida\/deferida(?: parcialmente)?|\[INFORMAR MESES SEM ACESSO\]|\[descrever aqui o fundamento específico para a decisão\])/g;

export interface TrechoDefesa {
  texto: string;
  pendente: boolean;
}

/** Divide o texto em trechos, marcando os que ainda precisam ser preenchidos. */
export function separarPendencias(texto: string): TrechoDefesa[] {
  // Como a expressão tem um grupo, o split devolve os trechos pendentes nas posições ímpares.
  return texto
    .split(PENDENCIAS_REGEX)
    .map((trecho, i) => ({ texto: trecho, pendente: i % 2 !== 0 }))
    .filter((t) => t.texto !== "");
}

const nomeDaPendencia = (trecho: string): string => {
  if (trecho.startsWith("R$")) return "valor em R$";
  if (trecho.startsWith("$$$")) return "inciso";
  if (trecho.startsWith("indeferida/")) return "decisão (indeferida ou deferida parcialmente)";
  if (trecho.startsWith("[descrever")) return "motivo da decisão";
  if (trecho.startsWith("[INFORMAR")) return "meses sem acesso";
  if (trecho.startsWith("XXXX")) return "descrição da infração";
  if (trecho.includes("/") && trecho !== "de/em") return "data";
  return "prazo em dias";
};

/** Lista o que falta preencher, sem repetir: ["data", "valor em R$ (3)"]. */
export function listarPendencias(texto: string): string[] {
  const contagem = new Map<string, number>();
  for (const { texto: trecho, pendente } of separarPendencias(texto)) {
    if (!pendente) continue;
    const nome = nomeDaPendencia(trecho);
    contagem.set(nome, (contagem.get(nome) ?? 0) + 1);
  }
  // "de/em" e "XX dias" são o mesmo campo: o prazo não leva contagem.
  return [...contagem].map(([nome, n]) => (n > 1 && nome !== "prazo em dias" ? `${nome} (${n})` : nome));
}
