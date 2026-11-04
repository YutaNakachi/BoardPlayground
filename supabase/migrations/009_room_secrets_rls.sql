-- room_secrets: server-only (service_role). Enable RLS with no client policies.

alter table public.room_secrets enable row level security;

revoke all on public.room_secrets from anon, authenticated;
grant select, insert, update, delete on public.room_secrets to service_role;
