#!/bin/bash
# Use Emscripten 4.0.21 with em++ on PATH. Pass the extracted 1995 data directory.
set -euo pipefail
data=$(cd "${1:?Specify the directory containing PINBALL.DAT and SOUND*.WAV}" && pwd)
here=$(cd "$(dirname "$0")" && pwd)
out="$here/../../pinball"
temp=$(mktemp -d)
trap 'rm -rf "$temp"' EXIT
cd "$temp"
git clone -q https://github.com/k4zmu2a/SpaceCadetPinball.git engine
git -C engine checkout -q cb9b7b886244a27773f66b0b19fdc2998392565e
git -C engine apply "$here/plunger.patch"
mkdir assets obj
cp "$data/PINBALL.DAT" "$data"/SOUND*.WAV assets/
cp "$here/bridge.cpp" .
src=engine/SpaceCadetPinball
flags="-std=c++17 -O3 -DNDEBUG -sUSE_SDL=2 -sUSE_SDL_MIXER=2 -I$src -Wno-nontrivial-memcall -Wno-deprecated-declarations -Wno-unused-command-line-argument"
for f in "$src"/*.cpp bridge.cpp; do
 name=$(basename "$f" .cpp)
 case "$name" in SpaceCadetPinball|Sound|imgui_sdl|imgui_demo|DebugOverlay|font_selection) continue ;; esac
 if [[ "$f" -nt "obj/$name.o" ]]; then echo "$f"; fi
done | xargs -P 6 -n 1 sh -c 'test -z "$1" || em++ '"$flags"' -c "$1" -o "obj/$(basename "$1" .cpp).o"' _
em++ $flags obj/*.o --no-entry -sMODULARIZE=1 -sEXPORT_NAME=Cadet -sENVIRONMENT=web -sEXPORTED_RUNTIME_METHODS=UTF8ToString,HEAPU8 -sINITIAL_MEMORY=33554432 -sALLOW_MEMORY_GROWTH=1 -sFILESYSTEM=1 --embed-file assets@/ -o "$out/cadet.js"
cp "$data/PINBALL.MID" "$out/music.mid"
cp "$data/PINBALL2.MID" "$out/music2.mid"
echo "Bump the cache name in pinball/sw.js before deploying."
