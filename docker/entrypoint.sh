#!/bin/sh
# O servidor só inicia depois que o banco está pronto, migrado e com a seed.
set -e
node dist/prepare.js
exec node server.js
