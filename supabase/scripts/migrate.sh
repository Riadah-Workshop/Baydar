#!/usr/bin/env bash
# Applies new files from supabase/migrations to the database, in order, each in one transaction.
# Keeps the list of applied files in supabase_migrations.schema_migrations (the same table the Supabase CLI uses).
# Files that were run by hand earlier (before this list existed) are recognised by what they created
# and only recorded, never run twice.
#
#   DATABASE_URL=postgresql://...  supabase/scripts/migrate.sh          # apply
#   DATABASE_URL=postgresql://...  supabase/scripts/migrate.sh --plan   # only show what would happen
set -euo pipefail
: "${DATABASE_URL:?set DATABASE_URL}"
cd "$(dirname "$0")/../migrations"
PLAN=0; [[ "${1:-}" == "--plan" ]] && PLAN=1
export PGOPTIONS="${PGOPTIONS:-} -c client_min_messages=warning"
q() { psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -qtAX "$@"; }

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
  if [[ $PLAN == 0 ]]; then
    psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -qX --single-transaction \
      -f "$f" \
      -c "insert into supabase_migrations.schema_migrations (version, name) values ('$version', '$name')" >/dev/null
  fi
  applied=$((applied + 1))
done
echo "done: $applied applied, $recorded recorded as already there, $skipped already up to date$([[ $PLAN == 1 ]] && echo ' (plan only, nothing changed)')"
