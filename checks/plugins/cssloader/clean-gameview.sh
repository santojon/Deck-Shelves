check_name="Clean Game View"
check_version="CSS Loader Theme"

run_checks() {
  local root="$1"
  local pass=0
  local fail=0
  local src="$root/src"
  local home="$src/ports/home"

  if grep -q '"data-ds-theme-clc"' "$home/themes.ts" 2>/dev/null; then
    echo "  ✅ The theme's options are read into a mark on the Home area"
    ((pass++))
  else
    echo "  ❌ No mark for the theme's options — its rules have nothing to key on"
    ((fail++))
  fi

  if grep -q 'ROOT}\[data-ds-theme-clc\]' "$home/theme-rules.ts" 2>/dev/null; then
    echo "  ✅ The theme's rules key on that mark, under the Home area's root"
    ((pass++))
  else
    echo "  ❌ The theme's rules are not scoped to the Home area"
    ((fail++))
  fi

  local steam_hover
  steam_hover=$(grep -rn 'appportrait.*hover\|GameCard.*hover\|appportrait.*focus' "$src" --exclude-dir=__pycache__ 2>/dev/null | grep -v 'detect\|query\|Selector' | head -3)
  if [[ -z "$steam_hover" ]]; then
    echo "  ✅ No reliance on native Steam card hover/focus classes"
    ((pass++))
  else
    echo "  ❌ Uses Steam card hover/focus classes that Clean Game View may strip"
    ((fail++))
  fi

  echo ""
  echo "  Result: $pass passed, $fail failed"
  return $fail
}
