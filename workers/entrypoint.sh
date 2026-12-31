#!/bin/sh
set -eu
mkdir -p /data/queue /data/media
chown node:node /data/queue /data/media
exec gosu node "$@"
