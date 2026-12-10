FROM node:22.24.0-slim@sha256:bb1bfa8eeb0ecbb463fc52f1b689d147b73f53cc57ab6cf0d22eb27504e27070 AS builder
WORKDIR /app
RUN corepack enable
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml tsconfig.json ./
RUN pnpm install --frozen-lockfile --ignore-scripts
COPY src/ src/
COPY scripts/ scripts/
RUN pnpm run build

FROM node:22.24.0-slim@sha256:bb1bfa8eeb0ecbb463fc52f1b689d147b73f53cc57ab6cf0d22eb27504e27070
WORKDIR /app
COPY package.json ./
COPY --from=builder /app/dist/ dist/
COPY --from=builder /app/THIRD_PARTY_LICENSES ./
ENV NODE_ENV=production
ENTRYPOINT ["node", "dist/server.js"]
