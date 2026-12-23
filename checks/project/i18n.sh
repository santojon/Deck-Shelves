check_name="Internationalization"
check_version="i18n"

run_checks() {
  local root="$1"
  local pass=0
  local fail=0

  local texts_dir="$root/texts"

  # The edition's own texts, one catalog per language beside the core's; en-US is the base.
  if [[ ! -f "$texts_dir/en-US.json" ]]; then
    echo "  ❌ texts/en-US.json missing"
    echo ""
    echo "  Result: 0 passed, 1 failed"
    return 1
  fi

  echo "  ✅ en-US base catalog exists"
  ((pass++))

  local json_ok=true
  for f in "$texts_dir"/*.json; do
    if ! python3 -c "import json, sys; json.load(open(sys.argv[1]))" "$f" 2>/dev/null; then
      echo "  ❌ ${f#"$texts_dir/"} is not valid JSON"
      json_ok=false
      ((fail++))
    fi
  done
  if $json_ok; then
    echo "  ✅ All catalogs are valid JSON"
    ((pass++))
  fi

  # Key parity with English is checked by the tests.

  echo ""
  echo "  Result: $pass passed, $fail failed"
  return $fail
}
