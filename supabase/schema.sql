-- =====================================================================
-- Muhoroni Directory: Supabase database schema
-- Tables, Row-Level Security, PIN sign-in functions and photo storage.
-- Safe to run more than once.
-- =====================================================================

create extension if not exists pgcrypto with schema extensions;

-- ---------------------------------------------------------------------
-- Reference data
-- ---------------------------------------------------------------------
create table if not exists public.settings (
  id int primary key default 1 check (id = 1),
  member_target int not null default 1000,
  monetization_on boolean not null default false,
  subscription_price_kes int not null default 100,
  payment_provider text not null default 'mpesa' check (payment_provider in ('mpesa','paystack','intasend')),
  webhook_url text not null default '/api/payments/webhook',
  county_status jsonb not null default '{"kisumu":"active","siaya":"coming_soon","migori":"coming_soon","homa-bay":"coming_soon"}',
  updated_at timestamptz not null default now()
);
insert into public.settings (id) values (1) on conflict do nothing;

create table if not exists public.wards (
  id text primary key,
  name text not null,
  county_id text not null default 'kisumu',
  sub_county_id text not null default 'muhoroni',
  center_lat double precision,
  center_lng double precision,
  sub_locations text[] not null default '{}',
  sort int not null default 0
);

-- ---------------------------------------------------------------------
-- People & accounts
-- ---------------------------------------------------------------------
create table if not exists public.agents (
  id text primary key,
  code text not null unique,
  name text not null,
  phone text not null,
  ward_ids text[] not null default '{}',
  active boolean not null default true,
  sample boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.residents (
  id text primary key,
  name text not null check (length(name) between 2 and 80),
  phone text not null unique,               -- stored as 2547XXXXXXXX
  ward_id text references public.wards(id),
  sub_location text default '',
  ref text not null default 'direct',        -- agent referral code or 'direct'
  consent jsonb not null,                    -- Kenya DPA 2019 consent record
  subscription_status text not null default 'free' check (subscription_status in ('free','active','expired')),
  paid_until timestamptz,
  sample boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists residents_ref_idx on public.residents(ref);
create index if not exists residents_ward_idx on public.residents(ward_id);

-- Which signed-in device (auth user) belongs to which directory account
create table if not exists public.account_links (
  uid uuid primary key references auth.users(id) on delete cascade,
  role text not null check (role in ('resident','business','agent','admin')),
  account_id text not null,
  created_at timestamptz not null default now()
);

-- PINs are stored only as bcrypt hashes, in a table no app user can read
create table if not exists public.credentials (
  role text not null,
  account_id text not null,
  pin_hash text not null,
  failed_attempts int not null default 0,
  locked_until timestamptz,
  updated_at timestamptz not null default now(),
  primary key (role, account_id)
);

-- ---------------------------------------------------------------------
-- Directory content
-- ---------------------------------------------------------------------
create table if not exists public.listings (
  id text primary key,
  type text not null check (type in ('business','facility')),
  name text not null,
  category text not null,
  sub_category text not null,
  county_id text not null default 'kisumu',
  sub_county_id text not null default 'muhoroni',
  ward_id text references public.wards(id),
  sub_location text default '',
  description text default '',
  offerings jsonb not null default '[]',
  hours text default '',
  phone text default '',
  whatsapp text,
  lat double precision,
  lng double precision,
  owner_name text default '',
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  verified boolean not null default false,
  portfolio jsonb not null default '[]' check (jsonb_array_length(portfolio) <= 6),  -- max 6 photos
  consent jsonb,
  created_by text not null default 'admin',
  sample boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists listings_cat_idx on public.listings(category);
create index if not exists listings_ward_idx on public.listings(ward_id);

create table if not exists public.listing_references (
  id text primary key,
  listing_id text not null references public.listings(id) on delete cascade,
  client_name text not null,
  client_phone text not null,       -- private: never exposed to members
  work_done text not null,
  verified boolean not null default false,
  verified_at timestamptz,
  consent jsonb,
  created_at timestamptz not null default now()
);

create table if not exists public.reviews (
  id text primary key,
  listing_id text not null references public.listings(id) on delete cascade,
  resident_id text references public.residents(id) on delete cascade,
  resident_name text not null,
  rating int not null check (rating between 1 and 5),
  service text default '',
  text text not null check (length(text) <= 600),
  photos jsonb not null default '[]' check (jsonb_array_length(photos) <= 6),  -- max 6 photos
  status text not null default 'published' check (status in ('published','hidden')),
  moderated boolean not null default false,
  consent jsonb,
  sample boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists reviews_listing_idx on public.reviews(listing_id);

create table if not exists public.favorites (
  resident_id text not null references public.residents(id) on delete cascade,
  listing_id text not null references public.listings(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (resident_id, listing_id)
);

-- Payments (used once monetization is switched on)
create table if not exists public.payments (
  id bigint generated always as identity primary key,
  resident_id text references public.residents(id) on delete set null,
  provider text not null,
  reference text unique,
  amount_kes int not null,
  status text not null,
  raw jsonb,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- Helper functions (who is calling?)
-- ---------------------------------------------------------------------
create or replace function public.app_role() returns text
language sql stable security definer set search_path = public as $$
  select role from public.account_links where uid = auth.uid()
$$;

create or replace function public.app_account() returns text
language sql stable security definer set search_path = public as $$
  select account_id from public.account_links where uid = auth.uid()
$$;

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(public.app_role() = 'admin', false)
$$;

create or replace function public.agent_code() returns text
language sql stable security definer set search_path = public as $$
  select a.code from public.agents a where public.app_role() = 'agent' and a.id = public.app_account() and a.active
$$;

create or replace function public.agent_wards() returns text[]
language sql stable security definer set search_path = public as $$
  select a.ward_ids from public.agents a where public.app_role() = 'agent' and a.id = public.app_account() and a.active
$$;

-- Members-only directory + paywall when monetization is ON
create or replace function public.has_directory_access() returns boolean
language plpgsql stable security definer set search_path = public as $$
declare r text := public.app_role(); m boolean; ok boolean;
begin
  if r in ('admin','agent','business') then return true; end if;
  if r is distinct from 'resident' then return false; end if;
  select monetization_on into m from public.settings where id = 1;
  if not coalesce(m, false) then return true; end if;
  select subscription_status = 'active' and paid_until > now() into ok from public.residents where id = public.app_account();
  return coalesce(ok, false);
end $$;

create or replace function public.normalize_phone(p text) returns text
language sql immutable as $$
  select case
    when d like '254%' then d
    when d like '0%' then '254' || substr(d, 2)
    when length(d) = 9 then '254' || d
    else d end
  from (select regexp_replace(coalesce(p, ''), '\D', '', 'g') as d) x
$$;

-- ---------------------------------------------------------------------
-- Guard triggers: non-admins cannot approve, verify or reassign records
-- ---------------------------------------------------------------------
create or replace function public.guard_listing() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  new.updated_at := now();
  if public.is_admin() or auth.uid() is null then return new; end if;
  if tg_op = 'INSERT' then
    new.status := 'pending'; new.verified := false; new.sample := false;
  else
    new.status := old.status; new.verified := old.verified; new.created_by := old.created_by;
    new.type := old.type; new.sample := old.sample; new.id := old.id;
    if public.app_role() = 'business' then
      new.name := old.name; new.category := old.category; new.ward_id := old.ward_id; new.phone := old.phone;
    end if;
  end if;
  return new;
end $$;
drop trigger if exists guard_listing on public.listings;
create trigger guard_listing before insert or update on public.listings for each row execute function public.guard_listing();

create or replace function public.guard_reference() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if public.is_admin() or auth.uid() is null then return new; end if;
  if tg_op = 'INSERT' then new.verified := false; new.verified_at := null;
  else new.verified := old.verified; new.verified_at := old.verified_at; end if;
  return new;
end $$;
drop trigger if exists guard_reference on public.listing_references;
create trigger guard_reference before insert or update on public.listing_references for each row execute function public.guard_reference();

create or replace function public.guard_review() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if public.is_admin() or auth.uid() is null then return new; end if;
  new.status := 'published'; new.moderated := false; new.sample := false;
  new.resident_name := (select split_part(name, ' ', 1) from public.residents where id = new.resident_id);
  return new;
end $$;
drop trigger if exists guard_review on public.reviews;
create trigger guard_review before insert on public.reviews for each row execute function public.guard_review();

-- ---------------------------------------------------------------------
-- Row-Level Security
-- ---------------------------------------------------------------------
alter table public.settings enable row level security;
alter table public.wards enable row level security;
alter table public.agents enable row level security;
alter table public.residents enable row level security;
alter table public.account_links enable row level security;
alter table public.credentials enable row level security;
alter table public.listings enable row level security;
alter table public.listing_references enable row level security;
alter table public.reviews enable row level security;
alter table public.favorites enable row level security;
alter table public.payments enable row level security;

do $$ declare r record; begin
  for r in select policyname, tablename from pg_policies where schemaname = 'public' loop
    execute format('drop policy if exists %I on public.%I', r.policyname, r.tablename);
  end loop;
end $$;

-- settings & wards: everyone reads, admin writes
create policy settings_read on public.settings for select using (true);
create policy settings_admin on public.settings for update using (public.is_admin());
create policy wards_read on public.wards for select using (true);
create policy wards_admin on public.wards for all using (public.is_admin()) with check (public.is_admin());

-- agents: admin manages, agent sees self
create policy agents_read on public.agents for select using (public.is_admin() or id = public.app_account() and public.app_role() = 'agent');
create policy agents_admin on public.agents for all using (public.is_admin()) with check (public.is_admin());

-- residents: self, admin, and the agent who referred them
create policy residents_read on public.residents for select using (
  public.is_admin()
  or (public.app_role() = 'resident' and id = public.app_account())
  or (ref = public.agent_code()));
create policy residents_admin_update on public.residents for update using (public.is_admin());

-- listings
create policy listings_read on public.listings for select using (
  (status = 'approved' and public.has_directory_access())
  or public.is_admin()
  or (public.app_role() = 'business' and id = public.app_account())
  or (created_by = public.agent_code()));
create policy listings_insert on public.listings for insert with check (
  public.is_admin()
  or (created_by = public.agent_code() and ward_id = any (public.agent_wards())));
create policy listings_update on public.listings for update using (
  public.is_admin() or (public.app_role() = 'business' and id = public.app_account()));
create policy listings_delete on public.listings for delete using (public.is_admin());

-- references: only admin and the owning business see client contacts
create policy refs_read on public.listing_references for select using (
  public.is_admin() or (public.app_role() = 'business' and listing_id = public.app_account()));
create policy refs_write on public.listing_references for all using (
  public.is_admin() or (public.app_role() = 'business' and listing_id = public.app_account()))
  with check (public.is_admin() or (public.app_role() = 'business' and listing_id = public.app_account()));

-- Members see only which work was verified, never the client's name/phone
create or replace view public.public_references as
  select id, listing_id, work_done, verified from public.listing_references
  where verified and public.has_directory_access();
grant select on public.public_references to anon, authenticated;

-- reviews
create policy reviews_read on public.reviews for select using (
  (status = 'published' and public.has_directory_access())
  or public.is_admin()
  or (public.app_role() = 'resident' and resident_id = public.app_account()));
create policy reviews_insert on public.reviews for insert with check (
  public.app_role() = 'resident' and resident_id = public.app_account() and public.has_directory_access());
create policy reviews_admin on public.reviews for update using (public.is_admin());
create policy reviews_delete on public.reviews for delete using (
  public.is_admin() or (public.app_role() = 'resident' and resident_id = public.app_account()));

-- favorites: own only
create policy favorites_own on public.favorites for all
  using (public.app_role() = 'resident' and resident_id = public.app_account())
  with check (public.app_role() = 'resident' and resident_id = public.app_account());

-- Table privileges for the app roles (RLS above still decides which rows)
grant usage on schema public to anon, authenticated;
grant select on public.settings, public.wards to anon, authenticated;
grant select, insert, update, delete on public.agents, public.residents, public.listings,
  public.listing_references, public.reviews, public.favorites to authenticated;
grant update on public.settings to authenticated;
grant insert, update, delete on public.wards to authenticated;
grant select on public.payments to authenticated;
revoke all on public.account_links, public.credentials from anon, authenticated;

-- payments: admin reads (written by the server webhook with the service key)
create policy payments_admin on public.payments for select using (public.is_admin());
-- account_links & credentials: no policies = no direct access (functions only)

-- Public agent names for "You were invited by ..."
create or replace view public.agents_public as
  select id, code, name, ward_ids, active from public.agents where active;
grant select on public.agents_public to anon, authenticated;

-- ---------------------------------------------------------------------
-- Sign-in & registration functions (phone + 6-digit PIN, no SMS cost)
-- Each phone gets a free anonymous Supabase session; a correct PIN links it.
-- ---------------------------------------------------------------------
create or replace function public.whoami() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare l record; nm text;
begin
  select * into l from public.account_links where uid = auth.uid();
  if not found then return null; end if;
  nm := case l.role
    when 'resident' then (select name from public.residents where id = l.account_id)
    when 'business' then (select name from public.listings where id = l.account_id)
    when 'agent' then (select name from public.agents where id = l.account_id)
    else 'Super Admin' end;
  if nm is null then return null; end if;
  return jsonb_build_object('role', l.role, 'id', l.account_id, 'name', nm);
end $$;

create or replace function public.pin_login(p_role text, p_ident text, p_pin text) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare acc text; c record;
begin
  if auth.uid() is null then raise exception 'No session'; end if;
  acc := case p_role
    when 'resident' then (select id from public.residents where phone = public.normalize_phone(p_ident))
    when 'business' then (select id from public.listings where type = 'business' and public.normalize_phone(phone) = public.normalize_phone(p_ident) order by created_at limit 1)
    when 'agent' then (select id from public.agents where active and (lower(code) = lower(trim(p_ident)) or public.normalize_phone(phone) = public.normalize_phone(p_ident)) limit 1)
    when 'admin' then 'admin'
  end;
  select * into c from public.credentials where role = p_role and account_id = acc;
  if not found then
    perform pg_sleep(0.5);
    raise exception 'Phone number or PIN is not correct.';
  end if;
  if c.locked_until is not null and c.locked_until > now() then
    raise exception 'Too many wrong PINs. Try again after 15 minutes.';
  end if;
  if c.pin_hash <> crypt(p_pin, c.pin_hash) then
    update public.credentials set failed_attempts = failed_attempts + 1,
      locked_until = case when failed_attempts + 1 >= 5 then now() + interval '15 minutes' else null end
      where role = p_role and account_id = acc;
    raise exception 'Phone number or PIN is not correct.';
  end if;
  update public.credentials set failed_attempts = 0, locked_until = null where role = p_role and account_id = acc;
  insert into public.account_links (uid, role, account_id) values (auth.uid(), p_role, acc)
    on conflict (uid) do update set role = excluded.role, account_id = excluded.account_id, created_at = now();
  return public.whoami();
end $$;

create or replace function public.set_pin(p_role text, p_account text, p_pin text) returns void
language plpgsql security definer set search_path = public, extensions as $$
begin
  if p_pin !~ '^\d{6}$' then raise exception 'PIN must be exactly 6 numbers.'; end if;
  if not (
    public.is_admin()
    or (public.app_role() = p_role and public.app_account() = p_account)
    or (p_role = 'business' and exists (select 1 from public.listings where id = p_account and created_by = public.agent_code() and status = 'pending'))
  ) then raise exception 'Not allowed'; end if;
  insert into public.credentials (role, account_id, pin_hash) values (p_role, p_account, crypt(p_pin, gen_salt('bf')))
    on conflict (role, account_id) do update set pin_hash = excluded.pin_hash, failed_attempts = 0, locked_until = null, updated_at = now();
end $$;

-- Resident self-registration (via WhatsApp invite link) or by a field agent
create or replace function public.register_resident(p jsonb, p_pin text, p_by_agent boolean default false) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare ph text := public.normalize_phone(p->>'phone'); v_code text := public.agent_code();
begin
  if auth.uid() is null then raise exception 'No session'; end if;
  if ph !~ '^254(7|1)\d{8}$' then raise exception 'Enter a valid Kenyan phone number.'; end if;
  if p_pin !~ '^\d{6}$' then raise exception 'PIN must be exactly 6 numbers.'; end if;
  if coalesce((p->'consent'->>'given')::boolean, false) is not true then raise exception 'Consent is required.'; end if;
  if exists (select 1 from public.residents where phone = ph) then
    raise exception 'This WhatsApp number is already registered. Use "Sign in" instead.';
  end if;
  if p_by_agent and v_code is null then raise exception 'Only field agents can register residents.'; end if;
  insert into public.residents (id, name, phone, ward_id, sub_location, ref, consent)
  values (p->>'id', trim(p->>'name'), ph, p->>'wardId', coalesce(p->>'subLocation', ''),
          case when p_by_agent then v_code
               when exists (select 1 from public.agents where lower(agents.code) = lower(p->>'ref') and agents.active) then (select a.code from public.agents a where lower(a.code) = lower(p->>'ref'))
               else 'direct' end,
          p->'consent');
  insert into public.credentials (role, account_id, pin_hash) values ('resident', p->>'id', crypt(p_pin, gen_salt('bf')));
  if not p_by_agent then
    insert into public.account_links (uid, role, account_id) values (auth.uid(), 'resident', p->>'id')
      on conflict (uid) do update set role = 'resident', account_id = excluded.account_id;
  end if;
  return jsonb_build_object('id', p->>'id');
end $$;

-- Kenya DPA right to erasure: resident (self) or admin
create or replace function public.delete_resident(p_id text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not (public.is_admin() or (public.app_role() = 'resident' and public.app_account() = p_id)) then
    raise exception 'Not allowed';
  end if;
  delete from public.account_links where role = 'resident' and account_id = p_id;
  delete from public.credentials where role = 'resident' and account_id = p_id;
  delete from public.residents where id = p_id;  -- reviews & favorites cascade
end $$;

-- Counts for the public home page (no personal data)
create or replace function public.public_stats() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'byCategory', coalesce((select jsonb_object_agg(category, n) from (select category, count(*) n from public.listings where status = 'approved' group by category) x), '{}'),
    'byWard', coalesce((select jsonb_object_agg(ward_id, n) from (select ward_id, count(*) n from public.listings where status = 'approved' group by ward_id) x), '{}'),
    'businesses', (select count(*) from public.listings where status = 'approved' and type = 'business'),
    'facilities', (select count(*) from public.listings where status = 'approved' and type = 'facility'),
    'members', (select count(*) from public.residents)
  )
$$;

grant execute on function public.whoami(), public.pin_login(text,text,text), public.set_pin(text,text,text),
  public.register_resident(jsonb,text,boolean), public.delete_resident(text), public.public_stats() to anon, authenticated;

-- ---------------------------------------------------------------------
-- Photo storage: public bucket, images only, 1 MB max per file,
-- and at most 6 photos per folder (one folder per portfolio / per review).
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('photos', 'photos', true, 1048576, array['image/jpeg','image/png','image/webp'])
on conflict (id) do update set public = true, file_size_limit = 1048576, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists photos_read on storage.objects;
drop policy if exists photos_insert on storage.objects;
drop policy if exists photos_delete on storage.objects;

create policy photos_read on storage.objects for select using (bucket_id = 'photos');

create or replace function public.photo_count(p_folder text) returns int
language sql stable security definer set search_path = public, storage as $$
  select count(*)::int from storage.objects o
  where o.bucket_id = 'photos' and array_to_string(storage.foldername(o.name), '/') = p_folder
$$;

-- portfolio/<listing_id>/<file>  : business owner, the agent who created it, or admin
-- reviews/<resident_id>/<draft>/<file> : that resident
create policy photos_insert on storage.objects for insert with check (
  bucket_id = 'photos'
  and public.photo_count(array_to_string(storage.foldername(name), '/')) < 6
  and (
    public.is_admin()
    or ((storage.foldername(name))[1] = 'portfolio' and (
          (public.app_role() = 'business' and (storage.foldername(name))[2] = public.app_account())
          or exists (select 1 from public.listings l where l.id = (storage.foldername(name))[2] and l.created_by = public.agent_code())))
    or ((storage.foldername(name))[1] = 'reviews' and public.app_role() = 'resident' and (storage.foldername(name))[2] = public.app_account())
  ));

create policy photos_delete on storage.objects for delete using (
  bucket_id = 'photos' and (
    owner_id = auth.uid()::text
    or public.is_admin()
    or ((storage.foldername(name))[1] = 'portfolio' and public.app_role() = 'business' and (storage.foldername(name))[2] = public.app_account())
    or ((storage.foldername(name))[1] = 'reviews' and public.app_role() = 'resident' and (storage.foldername(name))[2] = public.app_account())));
