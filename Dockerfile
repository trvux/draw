FROM golang:1.24-alpine AS cli
WORKDIR /cli
COPY cli .
RUN CGO_ENABLED=0 go build -ldflags="-s -w" -o /draw .

FROM oven/bun:1-alpine AS build
WORKDIR /app
COPY package.json bun.lock ./
RUN bun install --frozen-lockfile
COPY . .
RUN bun run build
RUN bun build server/index.ts --target=bun --outfile=out/index.js

FROM oven/bun:1-alpine
WORKDIR /app
# Chromium không giao diện cho /api/render (PNG/SVG) và ffmpeg cho /api/video.
RUN apk add --no-cache chromium ffmpeg
ENV CHROME_PATH=/usr/bin/chromium
COPY --from=build /app/dist dist
COPY --from=build /app/out server
COPY --from=cli /draw /usr/local/bin/draw
RUN mkdir /data && chown bun /data
ENV DATA_DIR=/data
USER bun
EXPOSE 3000
CMD ["bun", "server/index.js"]
