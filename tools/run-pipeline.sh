#!/usr/bin/env bash
# Reproduce the Easement Yard handover package from the repository root.
# Node pipeline: route comparison -> receiver cards -> table verification ->
# sheet.html -> full test suite.  The browser drive (real app downloads and
# screenshots) is a separate step documented in handover/README.md.
set -euo pipefail
cd "$(dirname "$0")/.."

node tools/analyze-routes.mjs
node tools/analyze-receiver.mjs
node tools/verify-tables.mjs
node tools/build-sheet.mjs
npm test

echo "------------------------------------------------------------"
echo "Pipeline OK.  View the sheet at http://localhost:8000/sheet.html"
echo "(start the server with: python3 -m http.server 8000)"
