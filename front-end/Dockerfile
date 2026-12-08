# Imagem do site. Gera o build com o Vite e o entrega pelo Nginx.
# Usada pelo docker-compose.yml da raiz do projeto.
FROM node:24-alpine AS build

WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci

COPY . .
# O endereço da API é gravado no build. Com /api, o navegador chama o próprio site,
# e o Nginx repassa ao back-end (nginx.conf).
ENV VITE_API_URL=/api
RUN npm run build

# Versão do Nginx que não roda como root (escuta na porta 8080).
FROM nginxinc/nginx-unprivileged:stable-alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 8080

HEALTHCHECK --interval=30s --timeout=5s --start-period=5s --retries=3 \
  CMD wget -q -O /dev/null http://127.0.0.1:8080/ || exit 1
