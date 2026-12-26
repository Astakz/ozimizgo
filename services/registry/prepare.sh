#!/bin/sh
# Prepare the restricted Docker build context from this repository's canonical source.
set -eu
cd "$(dirname "$0")"
mkdir -p engine
for name in handler tekser contract; do
  cp "../../supabase/functions/debtor-registry/$name.ts" "engine/$name.ts"
done
