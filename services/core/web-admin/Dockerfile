# Stage 1: Build
FROM node:26.13.0-alpine3.24 AS builder

WORKDIR /app

COPY ./app/package.json ./app/pnpm-lock.yaml ./app/pnpm-workspace.yaml ./

# Cypress runs on the host; its binary is large and doesn't support Alpine.
ENV CYPRESS_INSTALL_BINARY=0

RUN --mount=type=cache,target=/root/.pnpm-store,id=pnpm-store \
    npm install -g "$(node -p "require('./package.json').packageManager")" && \
    pnpm install --frozen-lockfile --store=/root/.pnpm-store

COPY ./app .

# VITE_* values are compiled into the bundle, so the build reads the same .env the container gets at runtime.
COPY ./.env ./.env

RUN pnpm build

# Stage 2: Production
FROM nginx:1.30.6-alpine AS production

COPY ./nginx.conf /etc/nginx/conf.d/default.conf
# Writes the Content-Security-Policy header from the runtime env when the container starts.
COPY --chmod=755 ./security-headers.sh /docker-entrypoint.d/40-security-headers.sh
COPY --from=builder /app/dist /usr/share/nginx/html

EXPOSE 5174
