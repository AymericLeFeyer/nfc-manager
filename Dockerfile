# syntax=docker/dockerfile:1

# Compilation de l'interface (React + Vite + Vibe Design) : seul le dossier dist/ en sort.
FROM node:24-bookworm-slim AS web
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --ignore-scripts
COPY web/ ./web/
RUN npm run build

FROM node:24-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production \
    PORT=3240 \
    DATA_DIR=/app/data \
    TZ=Europe/Paris

# Le serveur n'a aucune dépendance npm : uniquement son code et l'interface construite.
COPY package.json ./
COPY src/ ./src/
COPY --from=web /app/dist/ ./dist/

# Tags, réglages et historique vivent dans un volume.
RUN mkdir -p /app/data && chown -R node:node /app/data
VOLUME ["/app/data"]

USER node
EXPOSE 3240

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+process.env.PORT+'/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

CMD ["node", "src/server.js"]
