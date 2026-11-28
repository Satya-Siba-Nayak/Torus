FROM node:24-slim AS builder
WORKDIR /app

# Copy workspace manifests first for clean Docker layer caching
COPY package.json tsconfig.base.json ./
COPY packages/shared/package.json packages/shared/
COPY packages/db/package.json packages/db/
COPY packages/mcp-inventory/package.json packages/mcp-inventory/
COPY packages/mcp-billing/package.json packages/mcp-billing/
COPY packages/mcp-restock/package.json packages/mcp-restock/
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/

RUN npm install --no-audit --no-fund

COPY db ./db
COPY packages ./packages
COPY apps ./apps

ENV NEXT_TELEMETRY_DISABLED=1
RUN npm run build

FROM node:24-slim AS runtime
WORKDIR /app
ENV NODE_ENV=production

COPY --from=builder /app/package.json ./
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/db ./db
COPY --from=builder /app/packages ./packages
COPY --from=builder /app/apps/api/package.json ./apps/api/
COPY --from=builder /app/apps/api/dist ./apps/api/dist
COPY --from=builder /app/apps/web/out ./apps/web/out

RUN mkdir -p /data

EXPOSE 3000 4001 4002 4003
CMD ["node", "apps/api/dist/server.js"]
