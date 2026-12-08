# Imagem do back-end (API). Usada pelo docker-compose.yml da raiz do projeto.
FROM node:24-alpine

ENV NODE_ENV=production
ENV TZ=America/Sao_Paulo

WORKDIR /app

# Instala as dependências antes de copiar o código, para reaproveitar o cache do Docker.
COPY package.json package-lock.json ./
RUN npm ci --omit=dev

# public/ tem o logo usado no Word e no PDF.
COPY public ./public
COPY scripts ./scripts
COPY src ./src

# Não roda como root.
USER node
EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:3000/api/saude').then(r => process.exit(r.ok ? 0 : 1), () => process.exit(1))"

CMD ["node", "src/index.js"]
