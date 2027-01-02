#!/bin/sh
set -eu
repo=$1
compiler=$2
lan=$3
unified=$4
elv=$5
hss=$6
xml=$7
rpc=$8
scratch=$(mktemp -d)
trap 'rm -rf -- "$scratch"' EXIT

export LD_LIBRARY_PATH="$(dirname "$unified"):$(dirname "$lan"):$(dirname "$hss"):$(dirname "$elv"):$(dirname "$xml"):$(dirname "$rpc")${LD_LIBRARY_PATH:+:$LD_LIBRARY_PATH}"
"$compiler" -std=c++11 \
    '-DHS485D_LGW_STATUS_DIR="status/"' \
    -I "$repo/src/hs485d" -I "$repo/src/libLanDeviceUtils/include" \
    -I "$repo/src/libUnifiedLanComm/include" -I "$repo/src/libelvutils" \
    -I "$repo/src/libhsscomm" \
    "$repo/tests/test-hs485d-gateway-serial.cpp" "$repo/src/hs485d/LGWPortWrapper.cpp" \
    "$unified" "$lan" "$hss" "$xml" "$rpc" "$elv" -pthread -o "$scratch/check"
(
    cd "$scratch"
    mkdir status
    ./check
)
