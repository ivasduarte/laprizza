#!/usr/bin/env bash
# The same as dev.sh, with the back end prepared for the .http test flows ("npm run dev:flows").
exec bash "$(dirname -- "${BASH_SOURCE[0]}")/dev.sh" dev:flows
