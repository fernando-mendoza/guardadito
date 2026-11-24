#!/usr/bin/env bash
# Runs `anchor <args>` (or any command after `--`) inside the toolchain container.
#   ./docker/anchor.sh build
#   ./docker/anchor.sh keys sync
#   ./docker/anchor.sh -- solana balance --url devnet
# Solana config and the deployer wallet live in $GUARDADITO_SOLANA_HOME
# (default ~/.config/guardadito-solana), outside the repo.
set -euo pipefail
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
IMAGE="${GUARDADITO_ANCHOR_IMAGE:-guardadito-anchor:1.2.2}"
SOLANA_HOME="${GUARDADITO_SOLANA_HOME:-$HOME/.config/guardadito-solana}"
mkdir -p "$SOLANA_HOME"

if ! docker image inspect "$IMAGE" >/dev/null 2>&1; then
  docker build -t "$IMAGE" "$HERE/docker"
fi

if [ "${1:-}" = "--" ]; then shift; CMD=("$@"); else CMD=(anchor "$@"); fi

docker run --rm \
  -v "$HERE":/work \
  -v "$SOLANA_HOME":/root/.config/solana \
  -v guardadito-cargo-registry:/root/.cargo/registry \
  -e HOST_UID="$(id -u)" -e HOST_GID="$(id -g)" \
  -w /work "$IMAGE" \
  bash -c '"$@"; rc=$?; chown -R "$HOST_UID:$HOST_GID" /work/target /work/Cargo.lock /root/.config/solana 2>/dev/null; exit $rc' _ "${CMD[@]}"
