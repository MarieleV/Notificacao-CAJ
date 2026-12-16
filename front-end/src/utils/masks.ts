/** Aplica máscara MM/AAAA a partir de dígitos digitados livremente. */
export function maskMonthYear(raw: string): string {
  const digits = raw.replace(/\D/g, "").slice(0, 6);
  if (digits.length <= 2) return digits;
  return digits.slice(0, 2) + "/" + digits.slice(2);
}

/** Aplica máscara de moeda brasileira (ex: "1360" -> "13,60") a partir de dígitos. */
export function maskBRL(raw: string): string {
  const digits = raw.replace(/\D/g, "");
  if (!digits) return "";
  const val = parseInt(digits, 10) / 100;
  return val.toLocaleString("pt-BR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

/**
 * Lê um número digitado ou colado, com vírgula ou ponto (PA-71): "1.360,50", "1360,5", "1360.5", "R$ 1.360", "49,5 m³".
 * Ponto seguido de três dígitos é milhar ("1.500" = 1500). Devolve `null` se não der para entender ou se for negativo.
 */
export function lerNumero(texto: string): number | null {
  const t = texto.replace(/R\$|m[³3]|\s/gi, "").replace(/[.,]$/, "");
  let normal: string;
  if (/^\d{1,3}(\.\d{3})+(,\d+)?$/.test(t)) normal = t.replace(/\./g, "").replace(",", ".");
  else if (/^\d{1,3}(,\d{3})+\.\d+$/.test(t)) normal = t.replace(/,/g, "");
  else if (/^\d*,\d+$/.test(t)) normal = t.replace(",", ".");
  else if (/^\d+$|^\d*\.\d+$/.test(t)) normal = t;
  else return null;
  return Number(normal);
}

/** Formata um volume sem separador de milhar (ex: 10.5 -> "10,5"). */
export function fmtVolume(n: number): string {
  return String(n).replace(".", ",");
}

/** Formata um número como moeda brasileira completa (ex: 13.6 -> "R$ 13,60"). */
export function fmtBRL(n: number): string {
  return n.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

/** Capitaliza um nome próprio, mantendo preposições ("da", "de", "do"...) em minúsculo. */
export function formatName(name: string): string {
  if (!name) return "";
  const lowerCaseWords = ["da", "de", "do", "das", "dos", "e"];
  return name
    .toLowerCase()
    .split(" ")
    .map((word, index) => {
      if (index !== 0 && lowerCaseWords.includes(word)) return word;
      return word.charAt(0).toUpperCase() + word.slice(1);
    })
    .join(" ");
}