# Questions to a cloud watch. An answer can break off (red run 51896284018, 26 Dec 2026: "write failed: EPIPE"), and
# the scripts then read "nothing" as "the screen is off". So: an answer without the line that Android always writes is
# asked again, up to 4 times, and what stays unknown is never "off". Sourced by the watch walk-through scripts.
ASK_WAIT="${ASK_WAIT:-1}"
ask() { # pattern, then the dumpsys words: prints the whole answer; 1 = the pattern never came
  local want="$1" a i; shift
  for i in 1 2 3 4; do
    a="$(adb shell dumpsys "$@" 2>/dev/null | tr -d '\r')"
    if grep -qE "$want" <<< "$a"; then printf '%s\n' "$a"; return 0; fi
    sleep "$ASK_WAIT"
  done
  printf '%s\n' "$a"
  return 1
}
screen_state() { # Awake, Dozing, Asleep, Dreaming; NoAnswer = the watch did not say
  local a w
  a="$(ask 'mWakefulness=[A-Za-z]' power)" || true
  w="$(sed -n 's/.*mWakefulness=\([A-Za-z]*\).*/\1/p' <<< "$a" | sed -n 1p)"
  echo "${w:-NoAnswer}"
}
is_off() { # a state: true only when the watch itself said that its screen is not awake
  case "$1" in ""|Awake|NoAnswer) return 1 ;; *) return 0 ;; esac
}
