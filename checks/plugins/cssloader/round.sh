check_name="Round"
check_version="CSS Loader Theme"

run_checks() {
  local root="$1"
  local pass=0
  local fail=0
  local home="$root/src/ports/home"

  if grep -q 'borderRadius' "$home/appearance.ts" 2>/dev/null; then
    echo "  ✅ The corner of the client's own cards is read at run time"
    ((pass++))
  else
    echo "  ❌ The client's card corner is not read — the Round theme's radius won't be inherited"
    ((fail++))
  fi

  if grep -q '\-\-round-radius-size' "$home/themes.ts" 2>/dev/null; then
    echo "  ✅ The theme is detected by the variable it sets"
    ((pass++))
  else
    echo "  ❌ No detection of the theme's radius variable"
    ((fail++))
  fi

  if grep -q 'sh-corner: var(--round-radius-size)' "$home/theme-rules.ts" 2>/dev/null; then
    echo "  ✅ The theme's radius becomes the corner of every row and control"
    ((pass++))
  else
    echo "  ❌ The theme's radius does not reach the rows and controls"
    ((fail++))
  fi

  if grep -q 'data-ds-round-ring' "$home/theme-rules.ts" 2>/dev/null; then
    echo "  ✅ The focus ring follows the theme's shape for it"
    ((pass++))
  else
    echo "  ❌ The focus ring ignores the theme's shape"
    ((fail++))
  fi

  echo ""
  echo "  Result: $pass passed, $fail failed"
  return $fail
}
