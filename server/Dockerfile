# O serviço dos addons do EVE: o Node roda o TypeScript direto, sem build e sem dependências.
FROM node:24-alpine
WORKDIR /app
COPY package.json ./
COPY src ./src
RUN rm -f src/*.test.ts && install -d -o node -g node /data
ENV NODE_ENV=production DATA_DIR=/data
VOLUME /data
USER node
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s CMD ["node", "-e", "fetch('http://127.0.0.1:8080/healthz',{signal:AbortSignal.timeout(4000)}).then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"]
# O teto do heap fica abaixo do mem_limit do compose: vazamento vira um processo que recomeça, não um servidor sem memória.
CMD ["node", "--max-old-space-size=160", "src/main.ts"]
