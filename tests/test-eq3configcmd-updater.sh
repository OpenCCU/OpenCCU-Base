#!/bin/sh
set -eu

cmd=$1
scratch=$(mktemp -d)
trap 'rm -rf -- "$scratch"' EXIT

cat > "$scratch/fwmap" <<'EOF'
CCU2 local.eq3 2.8.6
CCU2-RFLGW gateway.eq3 1.4.1
HMW-LGW-O-DR-GS-EU wired.eq3 1.0.5
EOF
cat > "$scratch/rfd.conf" <<'EOF'
[Interface 0]
Type = HMLGW2
Serial Number = ABC1234567
IP Address = 192.0.2.1
EOF
printf '[General]\n' > "$scratch/empty.conf"

for type in CCU2 HM-MOD-UART; do
    "$cmd" update-coprocessor -c -av -t "$type" -d "$scratch" > "$scratch/output" 2>&1
    grep -q '2\.8\.6' "$scratch/output"
done

# a LAN gateway gets its own firmware, wherever -t is given
for options in "-s ABC1234567 -t CCU2" "-t CCU2 -s ABC1234567" "-lgw -t HM-MOD-UART" "-t HM-MOD-UART -lgw"; do
    # shellcheck disable=SC2086
    "$cmd" update-coprocessor -c -av $options -d "$scratch" > "$scratch/output" 2>&1
    grep -q '1\.4\.1' "$scratch/output"
done

if "$cmd" update-coprocessor -av -t invalid -d "$scratch" > "$scratch/output" 2>&1; then
    echo "An invalid coprocessor type was accepted" >&2
    exit 1
fi

if "$cmd" update-coprocessor -c -lgw -u -d "$scratch" -rfdconf "$scratch/empty.conf" > "$scratch/output" 2>&1; then
    echo "A missing gateway was reported as a successful coprocessor update" >&2
    exit 1
fi
grep -q 'No updatable gateways found' "$scratch/output"

if "$cmd" update-coprocessor -c -lgw -u -s ABC1234567 -d "$scratch" > "$scratch/output" 2>&1; then
    echo "An unsupported gateway invocation was reported as successful" >&2
    exit 1
fi
grep -q 'The -rfdconf path is required' "$scratch/output"

if "$cmd" update-lgw-firmware -console -m "$scratch/fwmap" -c "$scratch/rfd.conf" > "$scratch/output" 2>&1; then
    echo "Missing gateway firmware was reported as a successful update" >&2
    exit 1
fi
grep -q 'No firmware found for gateway type HMLGW2' "$scratch/output"
