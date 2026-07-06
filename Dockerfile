# Keep — one container: builds the PWA, then serves it + the Qwen proxy + comms.
# This is the Alibaba Cloud ECS/SAS (Singapore) deploy target. Keys come from the
# environment at runtime (never baked in). Build: docker build -t keep .
# Run: docker run -p 8787:8787 --env-file .env keep
FROM node:20-bookworm-slim AS build
WORKDIR /app
COPY package.json ./
COPY web/package.json web/package.json
COPY server/package.json server/package.json
COPY mcp/package.json mcp/package.json
RUN npm install --no-audit --no-fund
COPY . .
RUN npm run build

FROM node:20-bookworm-slim AS run
WORKDIR /app
ENV NODE_ENV=production
ENV PORT=8787
COPY --from=build /app /app
EXPOSE 8787
# a spare phone opens this URL; the reflex runs in that browser, the cortex here.
CMD ["node", "server/src/index.mjs"]
