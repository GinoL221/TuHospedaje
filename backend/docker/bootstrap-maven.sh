#!/bin/sh
set -eu

# Warm the wrapper cache only. Dependency and compilation failures must surface.
for attempt in 1 2 3; do
    if ./mvnw --version; then
        exit 0
    fi
    if [ "$attempt" -lt 3 ]; then
        echo "Maven bootstrap failed ($attempt/3); retrying" >&2
        sleep "$((attempt * 3))"
    fi
done
echo "Maven bootstrap failed after 3 attempts" >&2
exit 1
