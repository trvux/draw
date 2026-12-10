FROM oven/bun:1-alpine AS build
WORKDIR /app
COPY package.json bun.lock ./
RUN bun install --frozen-lockfile
COPY . .
RUN bun run build

FROM oven/bun:1-alpine
WORKDIR /app
COPY --from=build /app/dist dist
COPY server server
RUN mkdir /data && chown bun /data
ENV DATA_DIR=/data
USER bun
EXPOSE 3000
CMD ["bun", "server/index.ts"]
