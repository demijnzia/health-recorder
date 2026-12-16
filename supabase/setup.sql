-- Run in Supabase > SQL Editor, after creating your user under Authentication > Users.
-- Change the email below to that user's email. Safe to run again. Deletes no entries.

create table if not exists entries (
  date text primary key,
  data jsonb not null,
  updated_at timestamptz default now()
);

create table if not exists push_subscriptions (
  endpoint text primary key,
  data jsonb not null,
  created_at timestamptz default now()
);

alter table entries enable row level security;
alter table push_subscriptions enable row level security;

drop policy if exists "allow all with anon key" on entries;

do $$
declare
  owner_email text := 'you@example.com';   -- <-- change this
  owner_id uuid;
begin
  select id into owner_id from auth.users where lower(email) = lower(owner_email);
  if owner_id is null then
    raise exception 'No user with email %. Create it under Authentication > Users first.', owner_email;
  end if;

  drop policy if exists "owner only" on entries;
  drop policy if exists "owner only" on push_subscriptions;
  execute format('create policy "owner only" on entries for all to authenticated using ((select auth.uid()) = %L::uuid) with check ((select auth.uid()) = %L::uuid)', owner_id, owner_id);
  execute format('create policy "owner only" on push_subscriptions for all to authenticated using ((select auth.uid()) = %L::uuid) with check ((select auth.uid()) = %L::uuid)', owner_id, owner_id);
end $$;

grant select, insert, update, delete on entries, push_subscriptions to authenticated, service_role;

-- Check: this should list only "owner only", once per table.
select tablename, policyname, roles from pg_policies where tablename in ('entries', 'push_subscriptions');
