# The Docker client and buildx, which builds the sandbox image
FROM docker:29.10.1-cli AS docker-cli

# Stage 1: Build
FROM node:26.13.0-alpine3.24 AS builder

WORKDIR /app

RUN apk add --no-cache git libc6-compat openssh-client tzdata

COPY --from=docker-cli /usr/local/bin/docker /usr/local/bin/docker
COPY --from=docker-cli /usr/local/libexec/docker/cli-plugins/docker-buildx /usr/local/libexec/docker/cli-plugins/docker-buildx

COPY ./app/package.json ./app/pnpm-lock.yaml ./app/pnpm-workspace.yaml ./

RUN --mount=type=cache,target=/root/.pnpm-store,id=pnpm-store \
    npm install -g "$(node -p "require('./package.json').packageManager")" && \
    pnpm install --frozen-lockfile --store=/root/.pnpm-store

COPY ./app .

RUN pnpm build

# Stage 2: Production dependencies (the builder keeps the dev dependencies for the dev target)
FROM builder AS prod-deps

RUN --mount=type=cache,target=/root/.pnpm-store,id=pnpm-store \
    pnpm prune --prod --store-dir=/root/.pnpm-store

# Stage 3: Production
FROM node:26.13.0-alpine3.24 AS production

WORKDIR /app

RUN apk add --no-cache git openssh-client

COPY --from=docker-cli /usr/local/bin/docker /usr/local/bin/docker
COPY --from=docker-cli /usr/local/libexec/docker/cli-plugins/docker-buildx /usr/local/libexec/docker/cli-plugins/docker-buildx

COPY --from=prod-deps /app/node_modules ./node_modules
COPY --from=builder /app/dist ./dist
COPY ./app/package.json ./
COPY ./sandbox-image ./sandbox-image

CMD ["node", "dist/index.js"]
