#!/bin/sh
# Chạy bản build trên máy với tài khoản thử trong .env.example.
cd "$(dirname "$0")/.." || exit 1
set -a; . ./.env.example; set +a
DEV_LOGIN=1 PASSWORD_HASH=$(bun -e 'console.log(await Bun.password.hash(process.env.DEV_PASSWORD, "bcrypt"))') exec bun server/index.ts
