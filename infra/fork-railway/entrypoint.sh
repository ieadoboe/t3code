#!/bin/sh
# Starts as root only to hand the volume to the t3 user, then drops root for good.
# Claude Code refuses to run agents with root privileges, and nothing here needs them.
set -eu

DATA_DIR=/data

# Railway mounts volumes owned by root. Walk the tree only when something isn't the t3 user's
# yet (a fresh volume, or data written by an earlier root-run image); later boots skip it.
if [ -n "$(find "$DATA_DIR" ! -user t3 -print -quit)" ]; then
  chown -R t3:t3 "$DATA_DIR"
fi

exec setpriv --reuid=t3 --regid=t3 --init-groups --inh-caps=-all \
  env HOME=/home/t3 USER=t3 LOGNAME=t3 \
  node dist/bin.mjs serve --host 0.0.0.0 --port "${PORT:-8080}" --base-dir "$DATA_DIR"
