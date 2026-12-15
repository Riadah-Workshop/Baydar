#!/usr/bin/env bash
# Applies new files from supabase/migrations to the database, in order, each in one transaction.
# Keeps the list of applied files in supabase_migrations.schema_migrations (the same table the Supabase CLI uses).
# Files that were run by hand earlier (before this list existed) are recognised by what they created
# and only recorded, never run twice.
#
# Two ways to reach the database:
#   SUPABASE_ACCESS_TOKEN=... SUPABASE_PROJECT_REF=... supabase/scripts/migrate.sh   # Supabase API (no database password)
#   DATABASE_URL=postgresql://...                    supabase/scripts/migrate.sh   # direct connection
# Add --plan to only show what would happen.
set -euo pipefail
cd "$(dirname "$0")/../migrations"
PLAN=0; [[ "${1:-}" == "--plan" ]] && PLAN=1
API="${SUPABASE_API:-https://api.supabase.com}"

if [[ -n "${SUPABASE_ACCESS_TOKEN:-}" && -n "${SUPABASE_PROJECT_REF:-}" ]]; then
  echo "using the Supabase API for project $SUPABASE_PROJECT_REF"
  # Runs SQL through the Management API; prints the first column of the first row (t/f for booleans).
  sql() {
    local body out
    body=$(jq -Rs '{query: .}' <<<"$1")
    out=$(curl -sS --fail-with-body -X POST "$API/v1/projects/$SUPABASE_PROJECT_REF/database/query" \
      -H "Authorization: Bearer $SUPABASE_ACCESS_TOKEN" -H "Content-Type: application/json" -d "$body") || { echo "$out" >&2; return 1; }
    jq -r 'if type == "array" and length > 0 then (.[0] | to_entries[0].value | if . == true then "t" elif . == false then "f" else tostring end) else "" end' <<<"$out"
  }
  q() { [[ "$1" == "-c" ]] && sql "$2"; }
  run_file() { sql "begin;
$(cat "$1")
;
insert into supabase_migrations.schema_migrations (version, name) values ('$2', '$3');
commit;" >/dev/null; }
else
  : "${DATABASE_URL:?set SUPABASE_ACCESS_TOKEN and SUPABASE_PROJECT_REF, or DATABASE_URL}"
  export PGOPTIONS="${PGOPTIONS:-} -c client_min_messages=warning"
  q() { psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -qtAX "$@"; }
  run_file() {
    psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -qX --single-transaction -f "$1" \
      -c "insert into supabase_migrations.schema_migrations (version, name) values ('$2', '$3')" >/dev/null
  }
fi

q -c "create schema if not exists supabase_migrations;
      create table if not exists supabase_migrations.schema_migrations (version text primary key, statements text[], name text);" >/dev/null

# What each file leaves behind, to recognise files already run by hand.
marker() {
  case "$1" in
    20261213000100) echo "select to_regclass('public.profiles') is not null" ;;
    20261213000200) echo "select exists (select 1 from storage.buckets where id = 'verification')" ;;
    20261213000300) echo "select to_regclass('public.poultry_houses') is not null" ;;
    20261213000400) echo "select to_regclass('public.land_points') is not null" ;;
    20261213000500) echo "select to_regclass('public.professionals') is null and to_regclass('public.profiles') is not null" ;;
    20261213000600) echo "select to_regclass('private.otp_sends') is not null" ;;
    20261213000700) echo "select exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'profiles' and column_name = 'email')" ;;
    20261214000800) echo "select to_regclass('public.money_entries') is not null" ;;
    20261214000900) echo "select to_regclass('public.push_tokens') is not null" ;;
    20261214001000) echo "select to_regclass('public.diagnoses') is not null" ;;
    20261214001100) echo "select exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'profiles' and column_name = 'country')" ;;
    20261214001200) echo "select to_regclass('public.questions') is not null" ;;
    *) echo "select false" ;; # newer files have no hand-run history
  esac
}

applied=0; recorded=0; skipped=0
for f in $(ls *.sql | sort); do
  version="${f%%_*}"; name="${f#*_}"; name="${name%.sql}"
  if [[ "$(q -c "select exists (select 1 from supabase_migrations.schema_migrations where version = '$version')")" == "t" ]]; then
    skipped=$((skipped + 1)); continue
  fi
  if [[ "$(q -c "$(marker "$version")")" == "t" ]]; then
    echo "already in the database (run by hand earlier): $f"
    [[ $PLAN == 1 ]] || q -c "insert into supabase_migrations.schema_migrations (version, name) values ('$version', '$name')" >/dev/null
    recorded=$((recorded + 1)); continue
  fi
  echo "apply: $f"
  [[ $PLAN == 1 ]] || run_file "$f" "$version" "$name"
  applied=$((applied + 1))
done
echo "done: $applied applied, $recorded recorded as already there, $skipped already up to date$([[ $PLAN == 1 ]] && echo ' (plan only, nothing changed)')"
