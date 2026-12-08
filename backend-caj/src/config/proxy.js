// src/config/proxy.js
// Quantos proxies confiáveis ficam na frente da API. O Express usa isso para achar o IP real
// do usuário no cabeçalho X-Forwarded-For, usado nos limites de requisições (PA-28 e PA-31).
//   TRUST_PROXY definida: usa o número informado (Docker: 1, o Nginx do site);
//   na Vercel: 1, o proxy da própria Vercel;
//   demais casos: 0, o cabeçalho é ignorado, para que ninguém troque de IP só mudando o cabeçalho.
function contarProxies(env = process.env) {
  const valor = String(env.TRUST_PROXY || "").trim();
  if (valor) {
    if (!/^\d+$/.test(valor)) throw new Error("TRUST_PROXY deve ser um número inteiro (0, 1, 2...).");
    return Number(valor);
  }
  return env.VERCEL ? 1 : 0;
}

const PROXIES_CONFIAVEIS = contarProxies();

module.exports = { PROXIES_CONFIAVEIS, contarProxies };
