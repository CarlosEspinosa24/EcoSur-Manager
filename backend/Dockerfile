# Imagen de producción del backend de EcoSur Manager.
# Construir:  docker build -t ecosur-backend ./backend
# Las migraciones se aplican como paso de despliegue separado:
#   docker run --rm --env-file .env ecosur-backend npx prisma migrate deploy

FROM node:24-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
COPY prisma ./prisma
COPY prisma.config.ts ./
RUN npm ci
COPY . .
RUN npm run build && npm prune --omit=dev

FROM node:24-slim
ENV NODE_ENV=production
WORKDIR /app
# Usuario sin privilegios
RUN useradd --create-home --uid 10001 ecosur && mkdir -p /data/storage && chown -R ecosur /data
COPY --from=build --chown=ecosur /app/node_modules ./node_modules
COPY --from=build --chown=ecosur /app/dist ./dist
COPY --from=build --chown=ecosur /app/prisma ./prisma
COPY --from=build --chown=ecosur /app/prisma.config.ts ./prisma.config.ts
COPY --from=build --chown=ecosur /app/package.json ./package.json
USER ecosur
ENV STORAGE_DIR=/data/storage PORT=3000
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s CMD node -e "fetch('http://localhost:3000/api/v1/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "dist/main.js"]
