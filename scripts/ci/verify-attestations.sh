#!/usr/bin/env bash
# Verifies each file's attestation as this run made it: this repository, this workflow, this ref and
# this commit. A failed check is tried twice more, for a network error; a real mismatch fails every
# time, and then nothing after this step runs.
#
#   verify-attestations.sh FILE...
set -euo pipefail
: "${GITHUB_REPOSITORY:?}" "${GITHUB_WORKFLOW_REF:?}" "${GITHUB_REF:?}" "${GITHUB_SHA:?}"
pause=${VERIFY_PAUSE:-15}

verified() {
  gh attestation verify "$1" --repo "$GITHUB_REPOSITORY" \
    --signer-workflow "${GITHUB_WORKFLOW_REF%@*}" \
    --source-ref "$GITHUB_REF" --source-digest "$GITHUB_SHA"
}

[ "$#" -gt 0 ] || { echo "no file to verify" >&2; exit 2; }
for file in "$@"; do
  for attempt in 1 2 3; do
    if verified "$file"; then continue 2; fi
    if [ "$attempt" -lt 3 ]; then sleep "$pause"; fi
  done
  echo "the attestation of $file does not verify" >&2
  exit 1
done
