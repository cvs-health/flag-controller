FROM docker.io/library/node:24-alpine AS base
ARG PNPM_VERSION="12.11.0"
ARG TURBO_VERSION="2.9.16"

ENV PNPM_HOME="/pnpm"
ENV PATH="$PNPM_HOME/bin:$PATH"
RUN corepack enable
RUN corepack prepare pnpm@${PNPM_VERSION} --activate

FROM base AS pruner
WORKDIR /app
RUN pnpm add -g turbo@${TURBO_VERSION}
COPY . .
RUN turbo prune flag-controller-api --docker

FROM base AS installer
WORKDIR /app
COPY --from=pruner /app/.pnpmfile.mjs ./.pnpmfile.mjs
COPY --from=pruner /app/out/json/ .
COPY --from=pruner /app/out/pnpm-lock.yaml ./pnpm-lock.yaml

RUN pnpm install --frozen-lockfile

# Build project and its dependencies
COPY --from=pruner /app/out/full .
COPY turbo.json turbo.json

RUN pnpm turbo build --filter=flag-controller-api
RUN pnpm --filter flag-controller-api deploy --prod --legacy /prod

FROM docker.io/library/node:24-alpine AS runner
WORKDIR /app

# npm is not needed at runtime and bundles a vulnerable version of tar.
RUN rm -rf /usr/local/lib/node_modules/npm \
    && rm -f /usr/local/bin/npm /usr/local/bin/npx

COPY --from=installer --chown="node:node" /prod .

ENV NODE_ENV=production
USER node

EXPOSE 8080

CMD ["node", "./dist/index.js"]
