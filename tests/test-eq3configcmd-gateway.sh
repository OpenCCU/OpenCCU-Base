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

cat > "$scratch/hs485d.conf" <<'EOF'
[General]
Log Level = 3
[Interface 0]
Type = HMWLGW
Serial Number = ABC1234567
Encryption Key = previous
[Interface 1]
Serial Number = XYZ1234567
Encryption Key = other
EOF
: > "$scratch/events"
LD_PRELOAD="$scratch/mock.so" \
    "$cmd" setlgwkey -s ABC1234567 -h 192.0.2.1 -n replacement -f "$scratch/hs485d.conf" > "$scratch/out" 2>&1
grep -Fxq key-exchange "$scratch/events"
grep -Eq '^Encryption Key[[:space:]]*=[[:space:]]*replacement$' "$scratch/hs485d.conf"
grep -Eq '^Encryption Key[[:space:]]*=[[:space:]]*other$' "$scratch/hs485d.conf"

cp "$scratch/hs485d.conf" "$scratch/before"
: > "$scratch/events"
if LD_PRELOAD="$scratch/mock.so" \
    "$cmd" setlgwkey -s DEF1234567 -h 192.0.2.1 -n replacement -f "$scratch/hs485d.conf" > "$scratch/out" 2>&1; then
    echo "A missing interface was reported as a successful key change" >&2
    exit 1
fi
cmp "$scratch/before" "$scratch/hs485d.conf"
test ! -s "$scratch/events"

: > "$scratch/events"
if MOCK_GATEWAY_SERIAL=DEF1234567 LD_PRELOAD="$scratch/mock.so" \
    "$cmd" setlgwkey -s ABC1234567 -h 192.0.2.1 -n replacement -f "$scratch/hs485d.conf" > "$scratch/out" 2>&1; then
    echo "A key change on a different gateway was accepted" >&2
    exit 1
fi
cmp "$scratch/before" "$scratch/hs485d.conf"
test ! -s "$scratch/events"

: > "$scratch/events"
if MOCK_GATEWAY_RUNTIME_FAIL=1 LD_PRELOAD="$scratch/mock.so" \
    "$cmd" setlgwkey -s ABC1234567 -h 192.0.2.1 -n replacement -f "$scratch/hs485d.conf" > "$scratch/out" 2>&1; then
    echo "A key change with an unreadable gateway configuration was accepted" >&2
    exit 1
fi
test ! -s "$scratch/events"

: > "$scratch/events"
if LD_PRELOAD="$scratch/mock.so" \
    "$cmd" setlgwkey -s ABC1234567 -h 192.0.2.1 -n 'invalid#key' -f "$scratch/hs485d.conf" > "$scratch/out" 2>&1; then
    echo "A key that cannot be saved in the configuration was accepted" >&2
    exit 1
fi
cmp "$scratch/before" "$scratch/hs485d.conf"
test ! -s "$scratch/events"

: > "$scratch/events"
if LD_PRELOAD="$scratch/mock.so" \
    "$cmd" setlgwkey -s ABC1234567 -h 192.0.2.1 -f "$scratch/hs485d.conf" > "$scratch/out" 2>&1; then
    echo "A key change without a new key was accepted" >&2
    exit 1
fi
if LD_PRELOAD="$scratch/mock.so" \
    "$cmd" setlgwkey -s ABC1234567 -h 192.0.2.1 -n '' -f "$scratch/hs485d.conf" > "$scratch/out" 2>&1; then
    echo "An empty key was saved in the gateway configuration" >&2
    exit 1
fi
if LD_PRELOAD="$scratch/mock.so" \
    "$cmd" setlgwkey -s ABC1234567 -h 192.0.2.1 -k -n invalid > "$scratch/out" 2>&1; then
    echo "An invalid raw gateway key was accepted" >&2
    exit 1
fi
if LD_PRELOAD="$scratch/mock.so" \
    "$cmd" setlgwkey -s ABC1234567 -h 192.0.2.1 -k -n 0123456789abcdef0123456789abcdef -f "$scratch/hs485d.conf" > "$scratch/out" 2>&1; then
    echo "A raw gateway key was saved as a passphrase" >&2
    exit 1
fi
cmp "$scratch/before" "$scratch/hs485d.conf"
test ! -s "$scratch/events"

cat >> "$scratch/hs485d.conf" <<'EOF'
[Interface 9]
Serial Number = ABC1234567
EOF
: > "$scratch/events"
if LD_PRELOAD="$scratch/mock.so" \
    "$cmd" setlgwkey -s ABC1234567 -h 192.0.2.1 -n replacement -f "$scratch/hs485d.conf" > "$scratch/out" 2>&1; then
    echo "An ambiguous gateway configuration was accepted" >&2
    exit 1
fi
test ! -s "$scratch/events"
cp "$scratch/before" "$scratch/hs485d.conf"

: > "$scratch/events"
if MOCK_GATEWAY_REMOVE_CONFIG="$scratch/hs485d.conf" LD_PRELOAD="$scratch/mock.so" \
    "$cmd" setlgwkey -console -s ABC1234567 -h 192.0.2.1 -n replacement -f "$scratch/hs485d.conf" > "$scratch/out" 2>&1; then
    echo "A key change with an unsaved configuration was reported as successful" >&2
    exit 1
fi
grep -Fxq key-exchange "$scratch/events"
grep -q 'Gateway key changed but' "$scratch/out"

: > "$scratch/events"
LD_PRELOAD="$scratch/mock.so" \
    "$cmd" setlgwkey -s ABC1234567 -h 192.0.2.1 -n replacement > "$scratch/out" 2>&1
grep -Fxq key-exchange "$scratch/events"

    : > "$scratch/events"
    LD_PRELOAD="$scratch/mock.so" \
        "$cmd" setlgwkey -s ABC1234567 -h 192.0.2.1 -k -n 0123456789abcdef0123456789abcdef > "$scratch/out" 2>&1
    grep -Fxq key-exchange "$scratch/events"

: > "$scratch/events"
printf 'previous\nreplacement\n' | LD_PRELOAD="$scratch/mock.so" \
    "$cmd" setlgwkey -s ABC1234567 -h 192.0.2.1 --keys-stdin > "$scratch/out" 2>&1
grep -Fxq key-exchange "$scratch/events"
if grep -Eq 'previous|replacement' "$scratch/out"; then
    echo "Gateway keys were exposed in command output" >&2
    exit 1
fi

: > "$scratch/events"
printf '\nreplacement\n' | LD_PRELOAD="$scratch/mock.so" \
    "$cmd" setlgwkey -s ABC1234567 -h 192.0.2.1 --keys-stdin > "$scratch/out" 2>&1
grep -Fxq key-exchange "$scratch/events"

for input in 'only-one-line' 'previous
' 'previous
replacement
unexpected'; do
    : > "$scratch/events"
    if printf '%s\n' "$input" | LD_PRELOAD="$scratch/mock.so" \
        "$cmd" setlgwkey -s ABC1234567 -h 192.0.2.1 --keys-stdin > "$scratch/out" 2>&1; then
        echo "Malformed key input was accepted" >&2
        exit 1
    fi
    test ! -s "$scratch/events"
done
if printf 'previous\nreplacement\n' | LD_PRELOAD="$scratch/mock.so" \
    "$cmd" setlgwkey -s ABC1234567 -h 192.0.2.1 --keys-stdin -n replacement > "$scratch/out" 2>&1; then
    echo "A key supplied in arguments and on standard input was accepted" >&2
    exit 1
fi
