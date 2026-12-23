check_name="CSS Loader Theme"
check_version="Game Cover Shine Animation Color"

run_checks() {
  local root="$1"
  local pass=0
  local fail=0
  local src="$root/src"
  local home="$src/ports/home"

  # The theme's shine targets the client's card class, so the plugin's cards carry it too.
  if grep -q 'LibraryItemBox' "$home/appearance.ts" 2>/dev/null \
     && grep -q 'classes:' "$home/appearance.ts" 2>/dev/null; then
    echo "  ✅ The client's card class is handed to the plugin's cards"
    ((pass++))
  else
    echo "  ❌ The client's card class is not handed on — the shine won't reach the plugin's cards"
    ((fail++))
  fi

  # Forcing ::after opacity turns the theme's focus animation into a static stripe.
  if grep -qs '::after[^}]*opacity:\s*1' "$home/theme-rules.ts"; then
    echo "  ❌ ::after opacity forced — breaks the shine animation"
    ((fail++))
  else
    echo "  ✅ ::after opacity left to the theme (no forced opacity 1)"
    ((pass++))
  fi

  if grep -rqi 'flangrande-game-cover-shine-color\s*:[^"]*=\|--flangrande-game-cover-shine-color[^"]*"\s*:' "$src" 2>/dev/null; then
    echo "  ❌ Source writes to --flangrande-game-cover-shine-color (coupling)"
    ((fail++))
  else
    echo "  ✅ Theme variable read-only"
    ((pass++))
  fi

  echo ""
  echo "  Result: $pass passed, $fail failed"
  return $fail
}
