-- The server functions (photo diagnosis, questions, frost alerts, sign-in codes) act as service_role.
-- Since 2026 Supabase no longer grants new tables in "public" to anon, authenticated or service_role
-- automatically. The migrations grant the app's roles what they need, but never granted service_role,
-- so every read by a server function was refused (the diagnosis showed "(profile 403)").
-- service_role is used only on the server with the secret key; it bypasses RLS by design.
grant usage on schema public to service_role;
grant select, insert, update, delete on all tables in schema public to service_role;
grant usage, select, update on all sequences in schema public to service_role;
grant execute on all functions in schema public to service_role;

-- and the same for tables, sequences and functions added by later migrations
alter default privileges in schema public grant select, insert, update, delete on tables to service_role;
alter default privileges in schema public grant usage, select, update on sequences to service_role;
alter default privileges in schema public grant execute on functions to service_role;
