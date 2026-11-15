# syntax=docker/dockerfile:1
FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json* ./
COPY packages/domain/package.json packages/domain/
COPY apps/api/package.json apps/api/
# The schema must be present before npm ci: the API's postinstall runs `prisma generate`.
COPY apps/api/prisma apps/api/prisma
RUN npm ci --workspace @spendwise/api --workspace @spendwise/domain --include-workspace-root=false
COPY tsconfig.base.json ./
COPY packages/domain packages/domain
COPY apps/api apps/api
RUN npm run build -w @spendwise/domain \
 && npx -w @spendwise/api prisma generate \
 && npm run build -w @spendwise/api \
 && npm prune --omit=dev --workspace @spendwise/api --workspace @spendwise/domain

FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/packages/domain/package.json ./packages/domain/package.json
COPY --from=build /app/packages/domain/dist ./packages/domain/dist
COPY --from=build /app/apps/api/package.json ./apps/api/package.json
COPY --from=build /app/apps/api/dist ./apps/api/dist
COPY --from=build /app/apps/api/prisma ./apps/api/prisma
WORKDIR /app/apps/api
USER node
EXPOSE 4000
# Applies pending migrations, then starts the server.
CMD ["sh", "-c", "npx prisma migrate deploy && node dist/main.js"]
