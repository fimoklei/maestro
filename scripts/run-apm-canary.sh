#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
# A throttled probe only changes apm's output lines; the canaries still pass.
node scripts/github-quota.mjs 30 || echo "warning: quota is short, continuing"
MAESTRO_REAL_APM=1 exec pnpm vitest run --project integration canary "$@"
