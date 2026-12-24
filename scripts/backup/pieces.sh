# Sourced by ci_drill.sh and ci_big_copy.sh: takes the copy in pieces (0188) the way HQ takes it, through the Data API.
# Needs DB_URL and WORK. Gives pieces_copy <file>, and prints the time of the make call and of the slowest piece.
eval "$(supabase status -o env 2>/dev/null | grep -E '^(API_URL|SERVICE_ROLE_KEY|SECRET_KEY)=' || true)"
API="${API_URL:-http://127.0.0.1:54321}"
KEY="${SERVICE_ROLE_KEY:-${SECRET_KEY:-}}"
[ -n "$KEY" ] || { echo "RESULT FAIL: supabase status printed no service key"; exit 1; }
AUTH=(-H "apikey: $KEY")
case "$KEY" in eyJ*) AUTH+=(-H "Authorization: Bearer $KEY") ;; esac

# rpc <function> <body> <accept> <file> -> "<http code> <seconds> <content type>"
rpc() {
  curl -s -o "$4" -w '%{http_code} %{time_total} %{content_type}' -X POST "$API/rest/v1/rpc/$1" "${AUTH[@]}" \
    -H 'Content-Type: application/json' -H "Accept: $3" -d "$2" --max-time 90
}

# pieces_copy <file> <make body>: make, then every piece in order into <file>. PIECE_MAX = seconds of the slowest piece.
pieces_copy() {
  local out="$1" code secs type n i want
  read -r code secs type <<< "$(rpc hq_backup_make "$2" application/json "$WORK/make.json")"
  [ "$code" = "200" ] || { echo "RESULT FAIL: hq_backup_make answered $code: $(head -c 300 "$WORK/make.json")"; exit 1; }
  MAKE_SECS="$secs"
  n=$(jq '.sizes | length' "$WORK/make.json")
  PIECES="$n"
  PIECE_MAX=0
  : > "$out"
  for i in $(seq 1 "$n"); do
    read -r code secs type <<< "$(rpc hq_backup_piece "{\"p_n\":$i}" text/plain "$WORK/piece")"
    want=$(jq ".sizes[$((i - 1))]" "$WORK/make.json")
    if [ "$code" != "200" ] || [[ "$type" != text/plain* ]] || [ "$(wc -c < "$WORK/piece")" != "$want" ]; then
      echo "RESULT FAIL: piece $i of $n: HTTP $code, type '$type', $(wc -c < "$WORK/piece") bytes, wanted $want ($(head -c 200 "$WORK/piece"))"
      exit 1
    fi
    cat "$WORK/piece" >> "$out"
    PIECE_MAX=$(awk -v a="$PIECE_MAX" -v b="$secs" 'BEGIN { print (b > a) ? b : a }')
  done
  echo "copy in pieces: $(wc -c < "$out") bytes, $n pieces; make ${MAKE_SECS}s, slowest piece ${PIECE_MAX}s"
}
