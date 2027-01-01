#!/bin/sh
set -eu
cmd=$1
compiler=$2
include=$3
library=$4
export LD_LIBRARY_PATH="$(dirname "$library")${LD_LIBRARY_PATH:+:$LD_LIBRARY_PATH}"
scratch=$(mktemp -d)
cleanup() {
    status=$?
    if [ "$status" -ne 0 ] && [ -f "$scratch/out" ]; then
        cat "$scratch/out" >&2
    fi
    rm -rf -- "$scratch"
}
trap cleanup EXIT

"$compiler" -std=c++11 -shared -fPIC -I "$include" \
    "$(dirname "$0")/mock-lan-firmware.cpp" "$library" -o "$scratch/mock.so"
cat > "$scratch/fwmap" <<'EOF'
CCU2-RFLGW coprocessor.eq3 1.4.1
HM-LGW-O-TW-W-EU gateway.eq3 1.1.5
EOF
cat > "$scratch/rfd.conf" <<'EOF'
[Interface 1]
Type = HMLGW2
Serial Number = ABC1234567
IP Address = 192.0.2.1
EOF
export MOCK_GATEWAY_EVENTS="$scratch/events"

MOCK_GATEWAY_CURRENT=1.1.5 LD_PRELOAD="$scratch/mock.so" \
    "$cmd" update-lgw-firmware -console -m "$scratch/fwmap" -c "$scratch/rfd.conf" > "$scratch/out" 2>&1
test ! -e "$scratch/events"

LD_PRELOAD="$scratch/mock.so" \
    "$cmd" update-lgw-firmware -console -m "$scratch/fwmap" -c "$scratch/rfd.conf" > "$scratch/out" 2>&1
grep -Fxq bootloader "$scratch/events"
grep -Fxq "firmware $scratch/gateway.eq3" "$scratch/events"

# a serial number entered in lower case belongs to the same gateway
sed 's/ABC1234567/abc1234567/' "$scratch/rfd.conf" > "$scratch/rfd-lower.conf"
: > "$scratch/events"
LD_PRELOAD="$scratch/mock.so" \
    "$cmd" update-lgw-firmware -console -m "$scratch/fwmap" -c "$scratch/rfd-lower.conf" > "$scratch/out" 2>&1
grep -Fxq "firmware $scratch/gateway.eq3" "$scratch/events"

: > "$scratch/events"
if MOCK_GATEWAY_SERIAL=DEF1234567 LD_PRELOAD="$scratch/mock.so" \
    "$cmd" update-lgw-firmware -console -m "$scratch/fwmap" -c "$scratch/rfd.conf" > "$scratch/out" 2>&1; then
    echo "Gateway serial mismatch was accepted" >&2
    exit 1
fi
grep -q 'serial number does not match' "$scratch/out"
test ! -s "$scratch/events"
if MOCK_GATEWAY_SERIAL=DEF1234567 LD_PRELOAD="$scratch/mock.so" \
    "$cmd" update-coprocessor -c -lgw -u -d "$scratch" -rfdconf "$scratch/rfd.conf" > "$scratch/out" 2>&1; then
    echo "Gateway coprocessor serial mismatch was accepted" >&2
    exit 1
fi
grep -q 'serial number does not match' "$scratch/out"
test ! -s "$scratch/events"

if MOCK_GATEWAY_FAIL=1 LD_PRELOAD="$scratch/mock.so" \
    "$cmd" update-lgw-firmware -console -m "$scratch/fwmap" -c "$scratch/rfd.conf" > "$scratch/out" 2>&1; then
    echo "A failed gateway firmware transfer was accepted" >&2
    exit 1
fi
grep -Fxq application "$scratch/events"

if MOCK_GATEWAY_AFTER=1.0.0 LD_PRELOAD="$scratch/mock.so" \
    "$cmd" update-lgw-firmware -console -m "$scratch/fwmap" -c "$scratch/rfd.conf" > "$scratch/out" 2>&1; then
    echo "An unconfirmed gateway firmware version was accepted" >&2
    exit 1
fi
grep -q 'did not confirm the requested firmware version' "$scratch/out"
