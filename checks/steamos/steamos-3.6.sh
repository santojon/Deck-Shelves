check_name="SteamOS 3.6"
check_version="Stable"

run_checks() {
  local root="$1"
  local pass=0
  local fail=0

  if grep -q 'createClientReact' "$root/src/shims/react.ts" 2>/dev/null; then
    echo "  ✅ React shim uses GamepadUI shared React"
    ((pass++))
  else
    echo "  ❌ React shim should bind the client's own React"
    ((fail++))
  fi

  if grep -qE "formats.*es|format.*es" "$root/vite.plugin.config.ts" 2>/dev/null; then
    echo "  ✅ ESM output format"
    ((pass++))
  else
    echo "  ❌ Not using ESM output format"
    ((fail++))
  fi

  if ! grep -rqE 'window\.location\s*=' "$root/src/" 2>/dev/null; then
    echo "  ✅ No direct window.location manipulation"
    ((pass++))
  else
    echo "  ❌ Direct window.location manipulation found"
    ((fail++))
  fi

  # The client's React DOM comes bound with its React, never read from the page by the plugin.
  if ! grep -rq 'SP_REACTDOM' "$root/src/" 2>/dev/null; then
    echo "  ✅ SP_REACTDOM not read by the plugin"
    ((pass++))
  else
    echo "  ⚠️  SP_REACTDOM read by the plugin"
    ((fail++))
  fi

  echo ""
  echo "  Result: $pass passed, $fail failed"
  return $fail
}
