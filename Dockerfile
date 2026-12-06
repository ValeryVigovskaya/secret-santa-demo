FROM node:24-bookworm-slim AS manifests
WORKDIR /app
COPY package.json package-lock.json ./
COPY api/package.json ./api/
COPY web/package.json ./web/

FROM manifests AS build
RUN npm ci
COPY api ./api
COPY web ./web
RUN npm run build

FROM manifests AS api-dependencies
RUN npm ci --omit=dev --workspace api

FROM node:24-bookworm-slim AS api
WORKDIR /app
ENV NODE_ENV=production
ENV DATABASE_PATH=/data/santa.sqlite
ENV HOST=0.0.0.0
COPY --from=api-dependencies /app/node_modules ./node_modules
COPY --from=build /app/api/package.json ./api/
COPY --from=build /app/api/dist ./api/dist
RUN mkdir -p /data && chown node:node /data && chmod 700 /data
USER node
EXPOSE 3000
CMD ["node", "api/dist/main.js"]

FROM api AS demo
COPY --from=build /app/web/dist ./web/dist
COPY scripts/postcard-qa.mjs ./scripts/postcard-qa.mjs
ENV QA_BIND=0.0.0.0
ENV QA_PORT=8080
EXPOSE 8080
CMD ["node", "scripts/postcard-qa.mjs"]
