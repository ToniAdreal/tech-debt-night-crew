#!/usr/bin/env bash
# Night Shift 6h-in-a-row supervised run (WeMakeDevs qualify gate:
# "don't touch them for at least 6 hours in a row", log shows timestamps).
# Auto-restarts src/longrun.js on process death; longrun resumes cycle
# numbering from runs/longrun/longrun.jsonl. No human input during the run:
# answering agent questions counts as touching, so this script never prompts.
# OMEGA_CONNECTED is passed through ONLY when the caller sets it after real
# Omega wiring is verified; receipts must reflect the true execution path.
# Supervisor events append to longrun-stdout.log (existing file; creating
# supervisor.jsonl is blocked while the EDQUOT write window is closed).
set -u
cd "$(dirname "$0")/.."
TARGET_SECONDS="${SUPERVISE_SECONDS:-21900}"   # 6h05m default
LOG="runs/longrun/longrun-stdout.log"
mkdir -p runs/longrun
slog() { printf '{"at":"%s","event":"%s","detail":"%s"}\n' "$(date -u +%Y-%m-%dT%H:%M:%SZ)" "$1" "$2" >> "$LOG"; }
SEG_FILE="runs/longrun/segment-start.epoch"
if [ -f "$SEG_FILE" ]; then START=$(cat "$SEG_FILE"); else START=$(date +%s); printf '%s' "$START" > "$SEG_FILE"; fi
slog "supervisor_started" "target_seconds=$TARGET_SECONDS pid=$$ segment_start=$START"
CHILD=""
cleanup() { [ -n "$CHILD" ] && kill "$CHILD" 2>/dev/null; slog "supervisor_stopped" "signal"; exit 0; }
trap cleanup TERM INT
while :; do
  NOW=$(date +%s); ELAPSED=$((NOW-START))
  if [ "$ELAPSED" -ge "$TARGET_SECONDS" ]; then slog "supervisor_complete" "elapsed=$ELAPSED"; rm -f "$SEG_FILE"; break; fi
  REMAINING=$((TARGET_SECONDS-ELAPSED))
  slog "longrun_launch" "elapsed=$ELAPSED remaining=$REMAINING"
  timeout --signal=TERM "$REMAINING" node src/longrun.js >> runs/longrun/longrun-stdout.log 2>&1 &
  CHILD=$!
  wait "$CHILD"; RC=$?
  NOW=$(date +%s); ELAPSED=$((NOW-START))
  slog "longrun_exited" "rc=$RC elapsed=$ELAPSED"
  [ "$ELAPSED" -ge "$TARGET_SECONDS" ] && { slog "supervisor_complete" "elapsed=$ELAPSED"; rm -f "$SEG_FILE"; break; }
  sleep 5
done
