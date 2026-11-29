# Demo images. Both services are built from the same locked npm workspace.
FROM node:22-bookworm-slim AS dependencies
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
COPY package.json package-lock.json ./
COPY apps/api/package.json ./apps/api/package.json
COPY apps/web/package.json ./apps/web/package.json
RUN npm ci

FROM dependencies AS api
COPY --chown=node:node apps/api ./apps/api
RUN npm prune --omit=dev && chown -R node:node /app
ENV NODE_ENV=production PORT=4000
USER node
EXPOSE 4000
CMD ["npm", "start", "-w", "@ricoz/api"]

FROM dependencies AS web-builder
COPY apps/web ./apps/web
ARG API_INTERNAL_URL=http://api:4000
ENV API_INTERNAL_URL=$API_INTERNAL_URL
RUN npm run build

FROM web-builder AS web
RUN npm prune --omit=dev && chown -R node:node /app
ENV NODE_ENV=production PORT=3000 NEXT_TELEMETRY_DISABLED=1
USER node
EXPOSE 3000
CMD ["npm", "start", "-w", "@ricoz/web"]
