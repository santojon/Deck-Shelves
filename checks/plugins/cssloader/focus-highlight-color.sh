check_name="CSS Loader Theme"
check_version="Focus Highlight Color"

run_checks() {
  local root="$1"
  local pass=0
  local fail=0
  local src="$root/src"
  local home="$src/ports/home"

  if grep -q 'appportrait_blinker' "$home/themes.ts" 2>/dev/null \
     && grep -q 'flangrande' "$home/themes.ts" 2>/dev/null; then
    echo "  ✅ Detection uses the patch's own keyframe signature"
    ((pass++))
  else
    echo "  ❌ Detection signature does not match the Round Compatibility patch"
    ((fail++))
  fi

  if grep -q '"data-ds-theme-focus-round-compat"' "$home/themes.ts" 2>/dev/null \
     && grep -q 'PAGE_MARKS' "$home/themes.ts" 2>/dev/null; then
    echo "  ✅ Round Compat mark set on the Home area and on the page's root"
    ((pass++))
  else
    echo "  ❌ Round Compat mark not set where its rules read it"
    ((fail++))
  fi

  if grep -q 'data-ds-theme-focus-round-compat="true"' "$home/theme-rules.ts" 2>/dev/null; then
    echo "  ✅ The plugin's focus mark goes with the client's under Round Compat"
    ((pass++))
  else
    echo "  ❌ Missing the Round Compat rule for the plugin's focus mark"
    ((fail++))
  fi

  if grep -rqi 'flangrande.*:[^=]*=\|--flangrande[^"]*"\s*:' "$src" 2>/dev/null; then
    echo "  ❌ Source writes to flangrande theme variables (coupling)"
    ((fail++))
  else
    echo "  ✅ Theme variables read-only (no flangrande writes)"
    ((pass++))
  fi

  echo ""
  echo "  Result: $pass passed, $fail failed"
  return $fail
}
