#!/usr/bin/env bash
# Throwaway credentials for one CI run, masked in the log and passed to later steps. Never used anywhere else.
set -euo pipefail
add() { echo "::add-mask::$2"; echo "$1=$2" >> "$GITHUB_ENV"; }
secret32() { head -c 20 /dev/urandom | base32 | tr -d "="; }
access=$(openssl rand -hex 24); super=$(openssl rand -hex 24)
add ADMIN_ACCESS_KEY "$access"
add ADMIN_SUPER_KEY "$super"
add TNN_ADMIN_ACCESS_KEY_SHA256 "$(printf %s "$access" | sha256sum | cut -d' ' -f1)"
add TNN_SUPER_ADMIN_KEY_SHA256 "$(printf %s "$super" | sha256sum | cut -d' ' -f1)"
add TNN_ADMIN_SESSION_SECRET "$(openssl rand -hex 32)"
add STAFF_KEY_PEPPER "$(openssl rand -hex 32)"
add MFA_ENCRYPTION_KEY "$(openssl rand -base64 32)"
[ "${STAFF_AUTH_MODE:-}" = staff ] || exit 0
add E2E_MAILBOX_SECRET "$(openssl rand -hex 32)"
add E2E_STAFF_PASSWORD "ci-$(openssl rand -hex 16)"
add E2E_STAFF_KEY "$(node tests/ci/staff-key.mjs)"
add E2E_TOTP_SUPER "$(secret32)"
add E2E_TOTP_EDITOR "$(secret32)"
