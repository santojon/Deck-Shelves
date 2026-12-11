check_name="SteamOS 3.6"
check_version="Stable"

run_checks() {
  local root="$1"
  local pass=0
  local fail=0

  if grep -qE 'SP_REACT|window\.' "$root/src/shims/react.ts" 2>/dev/null; then
    echo "  ✅ React shim uses GamepadUI shared React"
    ((pass++))
  else
    echo "  ❌ React shim should use SP_REACT / window global"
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

  # The Home's area is the only part that reaches the client's React DOM, read with a guard.
  if ! grep -rl 'SP_REACTDOM' "$root/src/" 2>/dev/null | grep -qv '/src/ports/home/reserve\.ts$'; then
    echo "  ✅ SP_REACTDOM read only by the Home's area"
    ((pass++))
  else
    echo "  ⚠️  SP_REACTDOM read outside the Home's area"
    ((fail++))
  fi

  echo ""
  echo "  Result: $pass passed, $fail failed"
  return $fail
}
