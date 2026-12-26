check_name="Build Output"
check_version="Vite/ESM"

run_checks() {
  local root="$1"
  local pass=0
  local fail=0

  if [[ -f "$root/dist/index.js" ]]; then
    echo "  ✅ dist/index.js exists"
    ((pass++))
  else
    echo "  ❌ dist/index.js missing (run build first)"
    ((fail++))
    echo ""
    echo "  Result: $pass passed, $fail failed"
    return $fail
  fi

  local size
  size=$(wc -c < "$root/dist/index.js" 2>/dev/null | tr -d ' ')
  if [[ "$size" -gt 0 ]]; then
    echo "  ✅ dist/index.js is non-empty ($size bytes)"
    ((pass++))
  else
    echo "  ❌ dist/index.js is empty"
    ((fail++))
  fi

  if [[ "$size" -lt 2621440 ]]; then
    echo "  ✅ dist/index.js size under 2.5MB"
    ((pass++))
  else
    echo "  ❌ dist/index.js too large (>2.5MB)"
    ((fail++))
  fi

  if grep -q "export" "$root/dist/index.js" 2>/dev/null; then
    echo "  ✅ dist/index.js has ESM exports"
    ((pass++))
  else
    echo "  ❌ dist/index.js missing ESM exports"
    ((fail++))
  fi

  local nm_refs
  nm_refs=$(grep -c "require.*node_modules\|from.*node_modules" "$root/dist/index.js" 2>/dev/null || true)
  if [[ "$nm_refs" -eq 0 ]]; then
    echo "  ✅ No node_modules imports in bundle"
    ((pass++))
  else
    echo "  ⚠️  node_modules import references found in bundle ($nm_refs)"
    ((fail++))
  fi

  # React is the client's own: a copy in the bundle would draw outside the client's tree.
  if grep -rq "__CLIENT_INTERNALS_DO_NOT_USE_OR_WARN_USERS_THEY_CANNOT_UPGRADE" "$root/dist" 2>/dev/null; then
    echo "  ❌ A copy of React is in the bundle"
    ((fail++))
  else
    echo "  ✅ No copy of React in the bundle"
    ((pass++))
  fi

  # A production build takes no QA flags, so none of the harness reaches the package.
  if grep -rqE "QA flags on|qa-installed|qa-long-row|__DECK_SHELVES_QA__|LibraryAccessDenied" "$root/dist" 2>/dev/null; then
    echo "  ❌ The QA harness is in the bundle"
    ((fail++))
  else
    echo "  ✅ No QA harness in the bundle"
    ((pass++))
  fi

  # The loader's UI library is read in one place, so the bundle names each of its globals once.
  local name once=0
  for name in DFL deckyFrontendLib; do
    if [[ $(grep -rhow --include='*.js' "$name" "$root/dist" 2>/dev/null | wc -l) -eq 1 ]]; then
      once=$((once + 1))
    fi
  done
  if [[ "$once" -eq 2 ]]; then
    echo "  ✅ The loader's UI library is read in one place"
    ((pass++))
  else
    echo "  ❌ The loader's UI library is read in more than one place, or in none"
    ((fail++))
  fi

  # The core and the plugin must draw with one UI library, or its context splits in two.
  if node -e '
    const { createRequire } = require("node:module");
    const { realpathSync } = require("node:fs");
    const { dirname, join } = require("node:path");
    const own = createRequire(join(process.argv[1], "package.json"));
    const core = realpathSync(dirname(own.resolve("@deck-shelves/core/package.json")));
    const ui = (from) => realpathSync(from.resolve("@shelveslabs/ui"));
    process.exit(ui(own) === ui(createRequire(join(core, "package.json"))) ? 0 : 1);
  ' "$root" 2>/dev/null; then
    echo "  ✅ One copy of the UI library for the plugin and the core"
    ((pass++))
  else
    echo "  ❌ The plugin and the core resolve different copies of the UI library"
    ((fail++))
  fi

  # The backend modules the package carries are the ones main.py reaches, and no other.
  local reached carried
  reached=$(cd "$root" && node --input-type=module -e '
    const { backendModules } = await import("./scripts/build/backend-modules.mjs");
    console.log(backendModules(process.cwd()).join("\n"));
  ' 2>/dev/null | LC_ALL=C sort)
  carried=$(cd "$root/py_modules" 2>/dev/null && ls -1 *.py 2>/dev/null | LC_ALL=C sort)
  if [[ -n "$reached" && "$reached" == "$carried" ]]; then
    echo "  ✅ The package carries the backend modules main.py reaches, and no other"
    ((pass++))
  else
    echo "  ❌ The package's backend modules differ from the ones main.py reaches"
    ((fail++))
  fi

  echo ""
  echo "  Result: $pass passed, $fail failed"
  return $fail
}
