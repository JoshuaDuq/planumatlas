#!/bin/sh
# Print the sources of add_library(<target> STATIC ...) in a CMakeLists.txt, one per line.
# usage: srclist.sh <CMakeLists.txt> <target>
awk -v t="$2" '
  $0 ~ "^add_library\\(" t " STATIC" { on = 1; sub("^add_library\\(" t " STATIC", "") }
  on { line = $0; sub("#.*", "", line); n = split(line, w, /[ ()\t]+/); for (i = 1; i <= n; i++) if (w[i] ~ /\.(c|cpp)$/) print w[i] }
  on && /\)/ { on = 0 }
' "$1"
