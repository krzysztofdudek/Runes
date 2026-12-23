#!/bin/bash
# Checks a committed change as a whole, one result: exit 0 only when everything is green.
#   bash scripts/check-change.sh [--push] [more commands, each in quotes]
#     on GitHub, for the pushed commit (scripts/github.mjs): the suite on Node 22 and on Node 24 with its coverage, the law, and the corpus with every oracle, as a release branch is checked; --push pushes the branch first.
#   bash scripts/check-change.sh --here [--landing] [more commands, each in quotes]
#     on this computer: `npm run check`, `npm run law` and `npm run corpus:edges`. Where the `lease` queue exists the commands are handed in at once (--landing is its flag); elsewhere they run one after another.
# Each run's skipped tests are named with their reason. The logs stay in the folder it names.
cd "$(dirname "$0")/.." || exit 2
[ "$1" = --here ] || exec node scripts/github.mjs check "$@"
shift
[ -z "$(git status --porcelain)" ] || { echo "commit first:"; git status --short | head; exit 2; }
landing=; [ "$1" = --landing ] && { landing=--landing; shift; }
logs=$(mktemp -d "${TMPDIR:-/tmp}/runes-check.XXXXXX") || exit 2
echo "commit $(git log -1 --format='%h %s')"; echo "logs $logs"
runs=("npm run check" "npm run law" "npm run corpus:edges" "$@"); pids=(); codes=()
queue=; command -v lease >/dev/null && queue=1
for i in "${!runs[@]}"; do
  read -ra words <<< "${runs[$i]}"
  if [ "$queue" ]; then
    lease $landing cpu -- "${words[@]}" > "$logs/$i.log" 2>&1 & pids+=($!)
  else
    "${words[@]}" > "$logs/$i.log" 2>&1; codes+=($?)
  fi
done
# A skipped test counts as green, so each one is named with its reason: the TAP and the spec reporter write them differently, and the corpus lists the oracles it skipped under a heading of its own.
skips() {
  sed -n -E 's/^[[:space:]]*ok [0-9]+ - (.*) # SKIP( (.*))?$/  skipped: \1: \3/p; s/^[[:space:]]*﹣ (.*) \([0-9.]+ms\) # (.*)$/  skipped: \1: \2/p' "$1" | sed -E 's/: (SKIP)?$/: no reason given/'
  awk '/^SKIPPED, not passed/ { on = 1; next } on && /^  / { sub(/^  /, "  skipped: "); print; next } { on = 0 }' "$1"
}
red=0
for i in "${!runs[@]}"; do
  if [ "$queue" ]; then wait "${pids[$i]}"; code=$?; else code=${codes[$i]}; fi
  [ "$code" = 0 ] || red=1
  echo; echo "== ${runs[$i]}: $([ "$code" = 0 ] && echo green || echo "RED, exit $code")"
  grep -aE '^(ℹ|#) (tests|pass|fail|skipped)|^dist/|^corpus verify|planted faults|^lawcheck:' "$logs/$i.log" | head -8
  skips "$logs/$i.log"
  [ "$code" = 0 ] || { grep -aE '^\s*(✖|not ok)|^error' "$logs/$i.log" | head -20; tail -15 "$logs/$i.log"; }
done
exit $red
