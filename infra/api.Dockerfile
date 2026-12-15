FROM node:22-alpine AS builder
WORKDIR /app
RUN corepack enable && corepack prepare pnpm@10.34.6 --activate
COPY package.json pnpm-workspace.yaml pnpm-lock.yaml tsconfig.base.json turbo.json ./
COPY packages/schemas packages/schemas
COPY apps/api apps/api
RUN pnpm install --frozen-lockfile --filter @kbnp/api...

FROM node:22-alpine
WORKDIR /app
COPY --from=builder /app /app
EXPOSE 3000
CMD ["node", "--import", "tsx", "apps/api/src/index.ts"]
