-- MUHORONI DIRECTORY: ONE-TIME SETUP. Paste ALL of this into Supabase > SQL Editor and click Run.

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

-- Muhoroni PLACEHOLDER seed data (all businesses and people are fictional; sample = true)
begin;
insert into public.wards (id, name, center_lat, center_lng, sub_locations, sort) values ('miwani', 'Miwani', -0.0745, 35.079, array['Miwani Town','Kibigori','Miwani East (placeholder)','Miwani West (placeholder)']::text[], 0) on conflict (id) do update set name = excluded.name, center_lat = excluded.center_lat, center_lng = excluded.center_lng, sub_locations = excluded.sub_locations;
insert into public.wards (id, name, center_lat, center_lng, sub_locations, sort) values ('ombeyi', 'Ombeyi', -0.164, 35.042, array['Ombeyi Centre','Ombeyi North (placeholder)','Ombeyi South (placeholder)']::text[], 1) on conflict (id) do update set name = excluded.name, center_lat = excluded.center_lat, center_lng = excluded.center_lng, sub_locations = excluded.sub_locations;
insert into public.wards (id, name, center_lat, center_lng, sub_locations, sort) values ('masogo-nyangoma', 'Masogo/Nyang''oma', -0.221, 35.129, array['Masogo','Nyang''oma','Masogo East (placeholder)']::text[], 2) on conflict (id) do update set name = excluded.name, center_lat = excluded.center_lat, center_lng = excluded.center_lng, sub_locations = excluded.sub_locations;
insert into public.wards (id, name, center_lat, center_lng, sub_locations, sort) values ('chemelil', 'Chemelil', -0.0865, 35.146, array['Chemelil Town','Chemelil Estate (placeholder)','Kopere (placeholder)']::text[], 3) on conflict (id) do update set name = excluded.name, center_lat = excluded.center_lat, center_lng = excluded.center_lng, sub_locations = excluded.sub_locations;
insert into public.wards (id, name, center_lat, center_lng, sub_locations, sort) values ('muhoroni-koru', 'Muhoroni/Koru', -0.1557, 35.1973, array['Muhoroni Town','Koru','Fort Ternan (placeholder)','Tamu (placeholder)']::text[], 4) on conflict (id) do update set name = excluded.name, center_lat = excluded.center_lat, center_lng = excluded.center_lng, sub_locations = excluded.sub_locations;
insert into public.listings (id, type, name, category, sub_category, ward_id, sub_location, description, offerings, hours, phone, lat, lng, owner_name, status, verified, created_by, sample, created_at) values ('b-001', 'business', 'Kibigori Agro-Vet Centre', 'agri', 'Agro-vets', 'miwani', 'Kibigori', 'Seeds, fertiliser, animal feeds and vet drugs. Free advice on cane and maize pests.', '[{"name":"DAP fertiliser 50kg","price":3800,"unit":""},{"name":"CAN fertiliser 50kg","price":3200,"unit":""},{"name":"Dairy meal 70kg","price":2600,"unit":""},{"name":"Farm visit (vet)","price":1000,"unit":""}]'::jsonb, 'Mon–Sat 7:30am–6:30pm', '254700000100', -0.07321, 35.07494, 'Onyango (sample)', 'approved', true, 'AG-CHE01', true, '2026-12-04T00:00:00.000Z') on conflict (id) do nothing;
insert into public.listings (id, type, name, category, sub_category, ward_id, sub_location, description, offerings, hours, phone, lat, lng, owner_name, status, verified, created_by, sample, created_at) values ('b-002', 'business', 'Miwani Shamba Inputs', 'agri', 'Input suppliers', 'miwani', 'Miwani Town', 'Certified seed, herbicides and knapsack sprayers for cane and rice farmers.', '[{"name":"Hybrid maize seed 2kg","price":650,"unit":""},{"name":"Herbicide 1L","price":900,"unit":""},{"name":"Knapsack sprayer","price":3500,"unit":""}]'::jsonb, 'Mon–Sat 7:30am–6:30pm', '254700000101', -0.0693, 35.08191, 'Kiprono (sample)', 'approved', true, 'AG-MUH01', true, '2026-12-06T00:00:00.000Z') on conflict (id) do nothing;
insert into public.listing_references (id, listing_id, client_name, client_phone, work_done, verified) values ('b-002-ref-0', 'b-002', 'Atieno (sample)', '254700000102', 'Hybrid maize seed 2kg', true) on conflict (id) do nothing;
insert into public.listing_references (id, listing_id, client_name, client_phone, work_done, verified) values ('b-002-ref-1', 'b-002', 'Adhiambo (sample)', '254700000103', 'Herbicide 1L', false) on conflict (id) do nothing;
insert into public.listings (id, type, name, category, sub_category, ward_id, sub_location, description, offerings, hours, phone, lat, lng, owner_name, status, verified, created_by, sample, created_at) values ('b-003', 'business', 'Chemelil Tractor Hire Services', 'agri', 'Tractor/plough hire', 'chemelil', 'Chemelil Town', 'Ploughing, harrowing and ridging for cane plots. Book 3 days ahead in season.', '[{"name":"Ploughing","price":4500,"unit":"per acre"},{"name":"Harrowing","price":3500,"unit":"per acre"},{"name":"Ridging","price":3000,"unit":"per acre"}]'::jsonb, 'Daily 6am–6pm', '254700000104', -0.08107, 35.1538, 'Kiprono (sample)', 'approved', false, 'admin', true, '2026-11-17T00:00:00.000Z') on conflict (id) do nothing;
insert into public.listing_references (id, listing_id, client_name, client_phone, work_done, verified) values ('b-003-ref-0', 'b-003', 'Kiprono (sample)', '254700000105', 'Ploughing', true) on conflict (id) do nothing;
insert into public.listing_references (id, listing_id, client_name, client_phone, work_done, verified) values ('b-003-ref-1', 'b-003', 'Okoth (sample)', '254700000106', 'Harrowing', true) on conflict (id) do nothing;
insert into public.listing_references (id, listing_id, client_name, client_phone, work_done, verified) values ('b-003-ref-2', 'b-003', 'Chebet (sample)', '254700000107', 'Ridging', false) on conflict (id) do nothing;
insert into public.listings (id, type, name, category, sub_category, ward_id, sub_location, description, offerings, hours, phone, lat, lng, owner_name, status, verified, created_by, sample, created_at) values ('b-004', 'business', 'Kopere Cane Haulers', 'agri', 'Cane transport', 'chemelil', 'Kopere (placeholder)', 'Tractor-trailer cane haulage from farm to factory weighbridge.', '[{"name":"Cane haulage","price":450,"unit":"per tonne"},{"name":"Loading crew","price":1500,"unit":"per trip"}]'::jsonb, 'Daily 5am–7pm', '254700000108', -0.0824, 35.14691, 'Kiprono (sample)', 'approved', false, 'AG-MUH01', true, '2026-11-01T00:00:00.000Z') on conflict (id) do nothing;
insert into public.listing_references (id, listing_id, client_name, client_phone, work_done, verified) values ('b-004-ref-0', 'b-004', 'Atieno (sample)', '254700000109', 'Cane haulage', true) on conflict (id) do nothing;
insert into public.listing_references (id, listing_id, client_name, client_phone, work_done, verified) values ('b-004-ref-1', 'b-004', 'Ouma (sample)', '254700000110', 'Loading crew', true) on conflict (id) do nothing;
insert into public.listing_references (id, listing_id, client_name, client_phone, work_done, verified) values ('b-004-ref-2', 'b-004', 'Wafula (sample)', '254700000111', 'Cane haulage', true) on conflict (id) do nothing;
insert into public.listing_references (id, listing_id, client_name, client_phone, work_done, verified) values ('b-004-ref-3', 'b-004', 'Kiprono (sample)', '254700000112', 'Loading crew', true) on conflict (id) do nothing;
insert into public.listing_references (id, listing_id, client_name, client_phone, work_done, verified) values ('b-004-ref-4', 'b-004', 'Chebet (sample)', '254700000113', 'Cane haulage', false) on conflict (id) do nothing;
insert into public.listings (id, type, name, category, sub_category, ward_id, sub_location, description, offerings, hours, phone, lat, lng, owner_name, status, verified, created_by, sample, created_at) values ('b-005', 'business', 'Ombeyi Rice Millers', 'agri', 'Rice milling', 'ombeyi', 'Ombeyi Centre', 'Paddy milling, grading and packaging for small rice farmers.', '[{"name":"Milling","price":8,"unit":"per kg"},{"name":"Grading","price":3,"unit":"per kg"},{"name":"Packaging 2kg bag","price":20,"unit":""}]'::jsonb, 'Mon–Sat 8am–5pm', '254700000114', -0.15839, 35.03517, 'Wanjiru (sample)', 'approved', false, 'AG-MUH01', true, '2026-11-13T00:00:00.000Z') on conflict (id) do nothing;
insert into public.listing_references (id, listing_id, client_name, client_phone, work_done, verified) values ('b-005-ref-0', 'b-005', 'Kiprono (sample)', '254700000115', 'Milling', true) on conflict (id) do nothing;
insert into public.listing_references (id, listing_id, client_name, client_phone, work_done, verified) values ('b-005-ref-1', 'b-005', 'Odhiambo (sample)', '254700000116', 'Grading', true) on conflict (id) do nothing;
insert into public.listing_references (id, listing_id, client_name, client_phone, work_done, verified) values ('b-005-ref-2', 'b-005', 'Okoth (sample)', '254700000117', 'Packaging 2kg bag', true) on conflict (id) do nothing;
insert into public.listing_references (id, listing_id, client_name, client_phone, work_done, verified) values ('b-005-ref-3', 'b-005', 'Wanjiru (sample)', '254700000118', 'Milling', true) on conflict (id) do nothing;
insert into public.listing_references (id, listing_id, client_name, client_phone, work_done, verified) values ('b-005-ref-4', 'b-005', 'Atieno (sample)', '254700000119', 'Grading', false) on conflict (id) do nothing;
insert into public.listings (id, type, name, category, sub_category, ward_id, sub_location, description, offerings, hours, phone, lat, lng, owner_name, status, verified, created_by, sample, created_at) values ('b-006', 'business', 'Ombeyi Paddy Inputs Store', 'agri', 'Input suppliers', 'ombeyi', 'Ombeyi North (placeholder)', 'Rice seed, urea, and irrigation hoses.', '[{"name":"Rice seed 5kg","price":900,"unit":""},{"name":"Urea 50kg","price":3100,"unit":""},{"name":"Hose pipe 30m","price":2800,"unit":""}]'::jsonb, 'Mon–Sat 7:30am–6:30pm', '254700000120', -0.16849, 35.03686, 'Awino (sample)', 'approved', true, 'AG-CHE01', true, '2026-11-30T00:00:00.000Z') on conflict (id) do nothing;
insert into public.listing_references (id, listing_id, client_name, client_phone, work_done, verified) values ('b-006-ref-0', 'b-006', 'Nekesa (sample)', '254700000121', 'Rice seed 5kg', true) on conflict (id) do nothing;
insert into public.listing_references (id, listing_id, client_name, client_phone, work_done, verified) values ('b-006-ref-1', 'b-006', 'Wafula (sample)', '254700000122', 'Urea 50kg', false) on conflict (id) do nothing;
insert into public.listings (id, type, name, category, sub_category, ward_id, sub_location, description, offerings, hours, phone, lat, lng, owner_name, status, verified, created_by, sample, created_at) values ('b-007', 'business', 'Koru Dairy & Agro Supplies', 'agri', 'Agro-vets', 'muhoroni-koru', 'Koru', 'Dairy feeds, AI services and veterinary drugs for the Koru highlands.', '[{"name":"Artificial insemination","price":1500,"unit":""},{"name":"Mineral lick 5kg","price":450,"unit":""},{"name":"Dewormer","price":300,"unit":""}]'::jsonb, 'Mon–Sat 7:30am–6:30pm', '254700000123', -0.14724, 35.20226, 'Akinyi (sample)', 'approved', false, 'AG-MIW01', true, '2026-12-04T00:00:00.000Z') on conflict (id) do nothing;
insert into public.listing_references (id, listing_id, client_name, client_phone, work_done, verified) values ('b-007-ref-0', 'b-007', 'Awino (sample)', '254700000124', 'Artificial insemination', true) on conflict (id) do nothing;
insert into public.listing_references (id, listing_id, client_name, client_phone, work_done, verified) values ('b-007-ref-1', 'b-007', 'Akinyi (sample)', '254700000125', 'Mineral lick 5kg', false) on conflict (id) do nothing;
insert into public.listings (id, type, name, category, sub_category, ward_id, sub_location, description, offerings, hours, phone, lat, lng, owner_name, status, verified, created_by, sample, created_at) values ('b-008', 'business', 'Masogo Farm Machinery Hire', 'agri', 'Tractor/plough hire', 'masogo-nyangoma', 'Masogo', 'Tractor, disc plough and maize sheller hire.', '[{"name":"Ploughing","price":4200,"unit":"per acre"},{"name":"Maize shelling","price":60,"unit":"per bag"}]'::jsonb, 'Daily 6am–6pm', '254700000126', -0.21313, 35.1258, 'Odhiambo (sample)', 'approved', false, 'AG-MIW01', true, '2026-12-02T00:00:00.000Z') on conflict (id) do nothing;
insert into public.listing_references (id, listing_id, client_name, client_phone, work_done, verified) values ('b-008-ref-0', 'b-008', 'Okoth (sample)', '254700000127', 'Ploughing', true) on conflict (id) do nothing;
insert into public.listing_references (id, listing_id, client_name, client_phone, work_done, verified) values ('b-008-ref-1', 'b-008', 'Wanjiru (sample)', '254700000128', 'Maize shelling', true) on conflict (id) do nothing;
insert into public.listing_references (id, listing_id, client_name, client_phone, work_done, verified) values ('b-008-ref-2', 'b-008', 'Achieng (sample)', '254700000129', 'Ploughing', true) on conflict (id) do nothing;
insert into public.listings (id, type, name, category, sub_category, ward_id, sub_location, description, offerings, hours, phone, lat, lng, owner_name, status, verified, created_by, sample, created_at) values ('b-009', 'business', 'Muhoroni Mega Mart', 'retail', 'Supermarkets', 'muhoroni-koru', 'Muhoroni Town', 'Groceries, household goods and fresh produce. M-Pesa accepted.', '[{"name":"Unga 2kg","price":180,"unit":""},{"name":"Sugar 1kg","price":160,"unit":""},{"name":"Cooking oil 1L","price":330,"unit":""},{"name":"Rice 2kg","price":300,"unit":""}]'::jsonb, 'Daily 7am–9pm', '254700000130', -0.14734, 35.20578, 'Chebet (sample)', 'approved', false, 'AG-MUH01', true, '2026-12-03T00:00:00.000Z') on conflict (id) do nothing;
insert into public.listing_references (id, listing_id, client_name, client_phone, work_done, verified) values ('b-009-ref-0', 'b-009', 'Onyango (sample)', '254700000131', 'Unga 2kg', true) on conflict (id) do nothing;
insert into public.listing_references (id, listing_id, client_name, client_phone, work_done, verified) values ('b-009-ref-1', 'b-009', 'Chebet (sample)', '254700000132', 'Sugar 1kg', true) on conflict (id) do nothing;
insert into public.listing_references (id, listing_id, client_name, client_phone, work_done, verified) values ('b-009-ref-2', 'b-009', 'Akinyi (sample)', '254700000133', 'Cooking oil 1L', true) on conflict (id) do nothing;
insert into public.listing_references (id, listing_id, client_name, client_phone, work_done, verified) values ('b-009-ref-3', 'b-009', 'Adhiambo (sample)', '254700000134', 'Rice 2kg', false) on conflict (id) do nothing;
insert into public.listings (id, type, name, category, sub_category, ward_id, sub_location, description, offerings, hours, phone, lat, lng, owner_name, status, verified, created_by, sample, created_at) values ('b-010', 'business', 'Chemelil Family Supermarket', 'retail', 'Supermarkets', 'chemelil', 'Chemelil Town', 'Neighbourhood supermarket near the factory gate.', '[{"name":"Unga 2kg","price":185,"unit":""},{"name":"Bread 400g","price":65,"unit":""},{"name":"Milk 500ml","price":60,"unit":""}]'::jsonb, 'Daily 7am–9pm', '254700000135', -0.08749, 35.14197, 'Achieng (sample)', 'approved', true, 'admin', true, '2026-11-28T00:00:00.000Z') on conflict (id) do nothing;
insert into public.listings (id, type, name, category, sub_category, ward_id, sub_location, description, offerings, hours, phone, lat, lng, owner_name, status, verified, created_by, sample, created_at) values ('b-011', 'business', 'Koru Hardware & Building Centre', 'retail', 'Hardware stores', 'muhoroni-koru', 'Koru', 'Cement, iron sheets, timber and plumbing fittings. Delivery within 10km.', '[{"name":"Cement 50kg","price":820,"unit":""},{"name":"Iron sheet 3m","price":1150,"unit":""},{"name":"Nails 1kg","price":250,"unit":""},{"name":"Local delivery","price":500,"unit":""}]'::jsonb, 'Mon–Sat 7:30am–6:30pm', '254700000136', -0.14797, 35.19739, 'Onyango (sample)', 'approved', false, 'AG-CHE01', true, '2026-11-02T00:00:00.000Z') on conflict (id) do nothing;
insert into public.listing_references (id, listing_id, client_name, client_phone, work_done, verified) values ('b-011-ref-0', 'b-011', 'Mwangi (sample)', '254700000137', 'Cement 50kg', true) on conflict (id) do nothing;
insert into public.listing_references (id, listing_id, client_name, client_phone, work_done, verified) values ('b-011-ref-1', 'b-011', 'Odhiambo (sample)', '254700000138', 'Iron sheet 3m', true) on conflict (id) do nothing;
insert into public.listing_references (id, listing_id, client_name, client_phone, work_done, verified) values ('b-011-ref-2', 'b-011', 'Odhiambo (sample)', '254700000139', 'Nails 1kg', true) on conflict (id) do nothing;
insert into public.listing_references (id, listing_id, client_name, client_phone, work_done, verified) values ('b-011-ref-3', 'b-011', 'Achieng (sample)', '254700000140', 'Local delivery', true) on conflict (id) do nothing;
insert into public.listings (id, type, name, category, sub_category, ward_id, sub_location, description, offerings, hours, phone, lat, lng, owner_name, status, verified, created_by, sample, created_at) values ('b-012', 'business', 'Miwani Hardware Stores', 'retail', 'Hardware stores', 'miwani', 'Miwani Town', 'Building materials and tools at wholesale prices.', '[{"name":"Cement 50kg","price":810,"unit":""},{"name":"Wheelbarrow","price":5500,"unit":""},{"name":"Paint 4L","price":2400,"unit":""}]'::jsonb, 'Mon–Sat 7:30am–6:30pm', '254700000141', -0.06861, 35.08626, 'Kiprono (sample)', 'approved', true, 'AG-MIW01', true, '2026-11-10T00:00:00.000Z') on conflict (id) do nothing;
insert into public.listing_references (id, listing_id, client_name, client_phone, work_done, verified) values ('b-012-ref-0', 'b-012', 'Odhiambo (sample)', '254700000142', 'Cement 50kg', true) on conflict (id) do nothing;
insert into public.listing_references (id, listing_id, client_name, client_phone, work_done, verified) values ('b-012-ref-1', 'b-012', 'Awino (sample)', '254700000143', 'Wheelbarrow', true) on conflict (id) do nothing;
insert into public.listing_references (id, listing_id, client_name, client_phone, work_done, verified) values ('b-012-ref-2', 'b-012', 'Nekesa (sample)', '254700000144', 'Paint 4L', true) on conflict (id) do nothing;
insert into public.listing_references (id, listing_id, client_name, client_phone, work_done, verified) values ('b-012-ref-3', 'b-012', 'Chebet (sample)', '254700000145', 'Cement 50kg', false) on conflict (id) do nothing;
insert into public.listings (id, type, name, category, sub_category, ward_id, sub_location, description, offerings, hours, phone, lat, lng, owner_name, status, verified, created_by, sample, created_at) values ('b-013', 'business', 'Nyang''oma Tailoring & Boutique', 'retail', 'Boutiques/tailors', 'masogo-nyangoma', 'Nyang''oma', 'School uniforms, dresses and alterations. Quick turnaround.', '[{"name":"School uniform set","price":1800,"unit":""},{"name":"Dress tailoring","price":1200,"unit":""},{"name":"Alteration","price":200,"unit":""}]'::jsonb, 'Mon–Sat 7:30am–6:30pm', '254700000146', -0.22285, 35.13484, 'Odhiambo (sample)', 'approved', true, 'AG-CHE01', true, '2026-11-01T00:00:00.000Z') on conflict (id) do nothing;
insert into public.listing_references (id, listing_id, client_name, client_phone, work_done, verified) values ('b-013-ref-0', 'b-013', 'Awino (sample)', '254700000147', 'School uniform set', true) on conflict (id) do nothing;
insert into public.listing_references (id, listing_id, client_name, client_phone, work_done, verified) values ('b-013-ref-1', 'b-013', 'Okoth (sample)', '254700000148', 'Dress tailoring', true) on conflict (id) do nothing;
insert into public.listing_references (id, listing_id, client_name, client_phone, work_done, verified) values ('b-013-ref-2', 'b-013', 'Mwangi (sample)', '254700000149', 'Alteration', true) on conflict (id) do nothing;
insert into public.listing_references (id, listing_id, client_name, client_phone, work_done, verified) values ('b-013-ref-3', 'b-013', 'Odhiambo (sample)', '254700000150', 'School uniform set', true) on conflict (id) do nothing;
insert into public.listings (id, type, name, category, sub_category, ward_id, sub_location, description, offerings, hours, phone, lat, lng, owner_name, status, verified, created_by, sample, created_at) values ('b-014', 'business', 'Muhoroni Style Boutique', 'retail', 'Boutiques/tailors', 'muhoroni-koru', 'Muhoroni Town', 'Ladies and gents fashion, shoes and bags.', '[{"name":"Ladies dress","price":1500,"unit":""},{"name":"Men shirt","price":900,"unit":""},{"name":"Shoes","price":2200,"unit":""}]'::jsonb, 'Mon–Sat 7:30am–6:30pm', '254700000151', -0.16175, 35.1983, 'Adhiambo (sample)', 'approved', true, 'admin', true, '2026-11-21T00:00:00.000Z') on conflict (id) do nothing;
insert into public.listing_references (id, listing_id, client_name, client_phone, work_done, verified) values ('b-014-ref-0', 'b-014', 'Kiprono (sample)', '254700000152', 'Ladies dress', true) on conflict (id) do nothing;
insert into public.listing_references (id, listing_id, client_name, client_phone, work_done, verified) values ('b-014-ref-1', 'b-014', 'Ouma (sample)', '254700000153', 'Men shirt', true) on conflict (id) do nothing;
insert into public.listings (id, type, name, category, sub_category, ward_id, sub_location, description, offerings, hours, phone, lat, lng, owner_name, status, verified, created_by, sample, created_at) values ('b-015', 'business', 'Chemelil Electronics & Phones', 'retail', 'Electronics', 'chemelil', 'Chemelil Town', 'Phones, accessories, TVs and phone repairs.', '[{"name":"Smartphone (entry)","price":8500,"unit":""},{"name":"Screen replacement","price":2500,"unit":""},{"name":"Phone charger","price":400,"unit":""}]'::jsonb, 'Mon–Sat 7:30am–6:30pm', '254700000154', -0.07832, 35.15248, 'Kiprono (sample)', 'approved', true, 'AG-MIW01', true, '2026-11-03T00:00:00.000Z') on conflict (id) do nothing;
insert into public.listing_references (id, listing_id, client_name, client_phone, work_done, verified) values ('b-015-ref-0', 'b-015', 'Nekesa (sample)', '254700000155', 'Smartphone (entry)', true) on conflict (id) do nothing;
insert into public.listing_references (id, listing_id, client_name, client_phone, work_done, verified) values ('b-015-ref-1', 'b-015', 'Onyango (sample)', '254700000156', 'Screen replacement', true) on conflict (id) do nothing;
insert into public.listing_references (id, listing_id, client_name, client_phone, work_done, verified) values ('b-015-ref-2', 'b-015', 'Onyango (sample)', '254700000157', 'Phone charger', true) on conflict (id) do nothing;
insert into public.listing_references (id, listing_id, client_name, client_phone, work_done, verified) values ('b-015-ref-3', 'b-015', 'Atieno (sample)', '254700000158', 'Smartphone (entry)', true) on conflict (id) do nothing;
insert into public.listings (id, type, name, category, sub_category, ward_id, sub_location, description, offerings, hours, phone, lat, lng, owner_name, status, verified, created_by, sample, created_at) values ('b-016', 'business', 'Ombeyi General Wholesalers', 'retail', 'Wholesale', 'ombeyi', 'Ombeyi Centre', 'Wholesale foodstuffs and soap for shops and kiosks.', '[{"name":"Sugar 50kg bale","price":7600,"unit":""},{"name":"Soap carton","price":1450,"unit":""},{"name":"Unga bale 12x2kg","price":2050,"unit":""}]'::jsonb, 'Mon–Sat 7am–7pm', '254700000159', -0.1728, 35.0386, 'Awino (sample)', 'approved', true, 'AG-MUH01', true, '2026-11-30T00:00:00.000Z') on conflict (id) do nothing;
insert into public.listing_references (id, listing_id, client_name, client_phone, work_done, verified) values ('b-016-ref-0', 'b-016', 'Achieng (sample)', '254700000160', 'Sugar 50kg bale', true) on conflict (id) do nothing;
insert into public.listing_references (id, listing_id, client_name, client_phone, work_done, verified) values ('b-016-ref-1', 'b-016', 'Achieng (sample)', '254700000161', 'Soap carton', true) on conflict (id) do nothing;
insert into public.listing_references (id, listing_id, client_name, client_phone, work_done, verified) values ('b-016-ref-2', 'b-016', 'Wanjiru (sample)', '254700000162', 'Unga bale 12x2kg', true) on conflict (id) do nothing;
insert into public.listing_references (id, listing_id, client_name, client_phone, work_done, verified) values ('b-016-ref-3', 'b-016', 'Okoth (sample)', '254700000163', 'Sugar 50kg bale', true) on conflict (id) do nothing;
insert into public.listing_references (id, listing_id, client_name, client_phone, work_done, verified) values ('b-016-ref-4', 'b-016', 'Wafula (sample)', '254700000164', 'Soap carton', false) on conflict (id) do nothing;
insert into public.listings (id, type, name, category, sub_category, ward_id, sub_location, description, offerings, hours, phone, lat, lng, owner_name, status, verified, created_by, sample, created_at) values ('b-017', 'business', 'Muhoroni Stage Boda Riders Group', 'transport', 'Boda boda stages', 'muhoroni-koru', 'Muhoroni Town', 'Registered riders with helmets for passengers. Parcels too.', '[{"name":"Town trip","price":50,"unit":""},{"name":"To Koru","price":250,"unit":""},{"name":"Parcel delivery","price":150,"unit":""}]'::jsonb, 'Daily 5am–10pm', '254700000165', -0.15616, 35.19901, 'Mwangi (sample)', 'approved', false, 'admin', true, '2026-12-06T00:00:00.000Z') on conflict (id) do nothing;
insert into public.listing_references (id, listing_id, client_name, client_phone, work_done, verified) values ('b-017-ref-0', 'b-017', 'Chebet (sample)', '254700000166', 'Town trip', true) on conflict (id) do nothing;
insert into public.listing_references (id, listing_id, client_name, client_phone, work_done, verified) values ('b-017-ref-1', 'b-017', 'Okoth (sample)', '254700000167', 'To Koru', true) on conflict (id) do nothing;
insert into public.listing_references (id, listing_id, client_name, client_phone, work_done, verified) values ('b-017-ref-2', 'b-017', 'Nekesa (sample)', '254700000168', 'Parcel delivery', true) on conflict (id) do nothing;
insert into public.listing_references (id, listing_id, client_name, client_phone, work_done, verified) values ('b-017-ref-3', 'b-017', 'Okoth (sample)', '254700000169', 'Town trip', false) on conflict (id) do nothing;
insert into public.listings (id, type, name, category, sub_category, ward_id, sub_location, description, offerings, hours, phone, lat, lng, owner_name, status, verified, created_by, sample, created_at) values ('b-018', 'business', 'Chemelil Junction Boda Stage', 'transport', 'Boda boda stages', 'chemelil', 'Chemelil Town', 'Riders at Chemelil junction. Call ahead for night trips.', '[{"name":"Town trip","price":50,"unit":""},{"name":"To Muhoroni","price":300,"unit":""},{"name":"To Miwani","price":250,"unit":""}]'::jsonb, 'Daily 5am–10pm', '254700000170', -0.09227, 35.14073, 'Adhiambo (sample)', 'approved', true, 'AG-MIW01', true, '2026-12-04T00:00:00.000Z') on conflict (id) do nothing;
insert into public.listing_references (id, listing_id, client_name, client_phone, work_done, verified) values ('b-018-ref-0', 'b-018', 'Kiprono (sample)', '254700000171', 'Town trip', false) on conflict (id) do nothing;
insert into public.listings (id, type, name, category, sub_category, ward_id, sub_location, description, offerings, hours, phone, lat, lng, owner_name, status, verified, created_by, sample, created_at) values ('b-019', 'business', 'Muhoroni Express Matatu SACCO', 'transport', 'Matatu SACCOs', 'muhoroni-koru', 'Muhoroni Town', 'Daily matatus to Kisumu, Kericho and Awasi.', '[{"name":"Muhoroni–Kisumu","price":250,"unit":""},{"name":"Muhoroni–Kericho","price":300,"unit":""},{"name":"Parcel","price":200,"unit":""}]'::jsonb, 'Daily 5am–8pm', '254700000172', -0.15027, 35.19319, 'Onyango (sample)', 'approved', true, 'AG-MUH01', true, '2026-11-17T00:00:00.000Z') on conflict (id) do nothing;
insert into public.listing_references (id, listing_id, client_name, client_phone, work_done, verified) values ('b-019-ref-0', 'b-019', 'Okoth (sample)', '254700000173', 'Muhoroni–Kisumu', true) on conflict (id) do nothing;
insert into public.listing_references (id, listing_id, client_name, client_phone, work_done, verified) values ('b-019-ref-1', 'b-019', 'Wanjiru (sample)', '254700000174', 'Muhoroni–Kericho', true) on conflict (id) do nothing;
insert into public.listing_references (id, listing_id, client_name, client_phone, work_done, verified) values ('b-019-ref-2', 'b-019', 'Onyango (sample)', '254700000175', 'Parcel', true) on conflict (id) do nothing;
insert into public.listing_references (id, listing_id, client_name, client_phone, work_done, verified) values ('b-019-ref-3', 'b-019', 'Nekesa (sample)', '254700000176', 'Muhoroni–Kisumu', true) on conflict (id) do nothing;
insert into public.listing_references (id, listing_id, client_name, client_phone, work_done, verified) values ('b-019-ref-4', 'b-019', 'Wanjiru (sample)', '254700000177', 'Muhoroni–Kericho', false) on conflict (id) do nothing;
insert into public.listings (id, type, name, category, sub_category, ward_id, sub_location, description, offerings, hours, phone, lat, lng, owner_name, status, verified, created_by, sample, created_at) values ('b-020', 'business', 'Miwani Line Shuttles SACCO', 'transport', 'Matatu SACCOs', 'miwani', 'Miwani Town', 'Shuttles Miwani–Kisumu every 30 minutes.', '[{"name":"Miwani–Kisumu","price":150,"unit":""},{"name":"Miwani–Ahero","price":100,"unit":""}]'::jsonb, 'Daily 5:30am–8pm', '254700000178', -0.0835, 35.07346, 'Wafula (sample)', 'approved', false, 'admin', true, '2026-11-11T00:00:00.000Z') on conflict (id) do nothing;
insert into public.listing_references (id, listing_id, client_name, client_phone, work_done, verified) values ('b-020-ref-0', 'b-020', 'Achieng (sample)', '254700000179', 'Miwani–Kisumu', false) on conflict (id) do nothing;
insert into public.listings (id, type, name, category, sub_category, ward_id, sub_location, description, offerings, hours, phone, lat, lng, owner_name, status, verified, created_by, sample, created_at) values ('b-021', 'business', 'Koru Cargo Movers', 'transport', 'Cargo trucks', 'muhoroni-koru', 'Koru', '3-tonne and 7-tonne trucks for produce and house moves.', '[{"name":"3-tonne local","price":5000,"unit":"per trip"},{"name":"7-tonne to Kisumu","price":15000,"unit":"per trip"},{"name":"House move","price":8000,"unit":""}]'::jsonb, 'Daily 6am–8pm', '254700000180', -0.15374, 35.20335, 'Nekesa (sample)', 'approved', false, 'admin', true, '2026-11-15T00:00:00.000Z') on conflict (id) do nothing;
insert into public.listings (id, type, name, category, sub_category, ward_id, sub_location, description, offerings, hours, phone, lat, lng, owner_name, status, verified, created_by, sample, created_at) values ('b-022', 'business', 'Masogo Auto Garage', 'transport', 'Garages/mechanics', 'masogo-nyangoma', 'Masogo', 'Motorbike and small vehicle repairs, tyre fitting.', '[{"name":"Motorbike service","price":800,"unit":""},{"name":"Car service","price":3500,"unit":""},{"name":"Puncture repair","price":200,"unit":""}]'::jsonb, 'Mon–Sat 7:30am–6:30pm', '254700000181', -0.21422, 35.13056, 'Odhiambo (sample)', 'approved', false, 'AG-MUH01', true, '2026-12-09T00:00:00.000Z') on conflict (id) do nothing;
insert into public.listing_references (id, listing_id, client_name, client_phone, work_done, verified) values ('b-022-ref-0', 'b-022', 'Chebet (sample)', '254700000182', 'Motorbike service', true) on conflict (id) do nothing;
insert into public.listing_references (id, listing_id, client_name, client_phone, work_done, verified) values ('b-022-ref-1', 'b-022', 'Ouma (sample)', '254700000183', 'Car service', false) on conflict (id) do nothing;
insert into public.listings (id, type, name, category, sub_category, ward_id, sub_location, description, offerings, hours, phone, lat, lng, owner_name, status, verified, created_by, sample, created_at) values ('b-023', 'business', 'Chemelil Motor Works', 'transport', 'Garages/mechanics', 'chemelil', 'Chemelil Town', 'Tractor and truck mechanics, welding and spares.', '[{"name":"Tractor service","price":6000,"unit":""},{"name":"Brake repair","price":2500,"unit":""},{"name":"Diagnostics","price":1000,"unit":""}]'::jsonb, 'Mon–Sat 7:30am–6:30pm', '254700000184', -0.08758, 35.14247, 'Okoth (sample)', 'approved', true, 'AG-MUH01', true, '2026-12-08T00:00:00.000Z') on conflict (id) do nothing;
insert into public.listing_references (id, listing_id, client_name, client_phone, work_done, verified) values ('b-023-ref-0', 'b-023', 'Odhiambo (sample)', '254700000185', 'Tractor service', true) on conflict (id) do nothing;
insert into public.listing_references (id, listing_id, client_name, client_phone, work_done, verified) values ('b-023-ref-1', 'b-023', 'Wanjiru (sample)', '254700000186', 'Brake repair', true) on conflict (id) do nothing;
insert into public.listing_references (id, listing_id, client_name, client_phone, work_done, verified) values ('b-023-ref-2', 'b-023', 'Onyango (sample)', '254700000187', 'Diagnostics', true) on conflict (id) do nothing;
insert into public.listing_references (id, listing_id, client_name, client_phone, work_done, verified) values ('b-023-ref-3', 'b-023', 'Odhiambo (sample)', '254700000188', 'Tractor service', true) on conflict (id) do nothing;
insert into public.listings (id, type, name, category, sub_category, ward_id, sub_location, description, offerings, hours, phone, lat, lng, owner_name, status, verified, created_by, sample, created_at) values ('b-024', 'business', 'Sugarbelt Lodge Muhoroni', 'hospitality', 'Hotels & lodges', 'muhoroni-koru', 'Muhoroni Town', 'Clean self-contained rooms, restaurant and conference hall.', '[{"name":"Single room","price":1800,"unit":"per night"},{"name":"Double room","price":2500,"unit":"per night"},{"name":"Conference hall","price":8000,"unit":"per day"}]'::jsonb, 'Open 24 hours', '254700000189', -0.15239, 35.19655, 'Mwangi (sample)', 'approved', false, 'AG-MUH01', true, '2026-12-02T00:00:00.000Z') on conflict (id) do nothing;
insert into public.listing_references (id, listing_id, client_name, client_phone, work_done, verified) values ('b-024-ref-0', 'b-024', 'Odhiambo (sample)', '254700000190', 'Single room', true) on conflict (id) do nothing;
insert into public.listing_references (id, listing_id, client_name, client_phone, work_done, verified) values ('b-024-ref-1', 'b-024', 'Wanjiru (sample)', '254700000191', 'Double room', true) on conflict (id) do nothing;
insert into public.listing_references (id, listing_id, client_name, client_phone, work_done, verified) values ('b-024-ref-2', 'b-024', 'Wafula (sample)', '254700000192', 'Conference hall', true) on conflict (id) do nothing;
insert into public.listing_references (id, listing_id, client_name, client_phone, work_done, verified) values ('b-024-ref-3', 'b-024', 'Onyango (sample)', '254700000193', 'Single room', true) on conflict (id) do nothing;
insert into public.listings (id, type, name, category, sub_category, ward_id, sub_location, description, offerings, hours, phone, lat, lng, owner_name, status, verified, created_by, sample, created_at) values ('b-025', 'business', 'Koru Highlands Guest House', 'hospitality', 'Hotels & lodges', 'muhoroni-koru', 'Koru', 'Quiet guest house with breakfast included.', '[{"name":"Room + breakfast","price":2200,"unit":"per night"},{"name":"Lunch","price":400,"unit":""}]'::jsonb, 'Open 24 hours', '254700000194', -0.16301, 35.19073, 'Wafula (sample)', 'approved', true, 'AG-MUH01', true, '2026-11-01T00:00:00.000Z') on conflict (id) do nothing;
insert into public.listing_references (id, listing_id, client_name, client_phone, work_done, verified) values ('b-025-ref-0', 'b-025', 'Wanjiru (sample)', '254700000195', 'Room + breakfast', true) on conflict (id) do nothing;
insert into public.listing_references (id, listing_id, client_name, client_phone, work_done, verified) values ('b-025-ref-1', 'b-025', 'Achieng (sample)', '254700000196', 'Lunch', true) on conflict (id) do nothing;
insert into public.listing_references (id, listing_id, client_name, client_phone, work_done, verified) values ('b-025-ref-2', 'b-025', 'Kiprono (sample)', '254700000197', 'Room + breakfast', true) on conflict (id) do nothing;
insert into public.listings (id, type, name, category, sub_category, ward_id, sub_location, description, offerings, hours, phone, lat, lng, owner_name, status, verified, created_by, sample, created_at) values ('b-026', 'business', 'Mama Fish Eatery Miwani', 'hospitality', 'Local eateries', 'miwani', 'Miwani Town', 'Fresh tilapia, ugali and sukuma. Local favourite.', '[{"name":"Fish & ugali","price":450,"unit":""},{"name":"Chicken & chapati","price":400,"unit":""},{"name":"Tea & mandazi","price":60,"unit":""}]'::jsonb, 'Daily 7am–10pm', '254700000198', -0.07179, 35.08698, 'Otieno (sample)', 'approved', false, 'AG-MIW01', true, '2026-11-18T00:00:00.000Z') on conflict (id) do nothing;
insert into public.listing_references (id, listing_id, client_name, client_phone, work_done, verified) values ('b-026-ref-0', 'b-026', 'Nekesa (sample)', '254700000199', 'Fish & ugali', true) on conflict (id) do nothing;
insert into public.listing_references (id, listing_id, client_name, client_phone, work_done, verified) values ('b-026-ref-1', 'b-026', 'Wafula (sample)', '254700000200', 'Chicken & chapati', true) on conflict (id) do nothing;
insert into public.listings (id, type, name, category, sub_category, ward_id, sub_location, description, offerings, hours, phone, lat, lng, owner_name, status, verified, created_by, sample, created_at) values ('b-027', 'business', 'Chemelil Corner Café', 'hospitality', 'Local eateries', 'chemelil', 'Chemelil Town', 'Breakfast, lunch and takeaway near the factory.', '[{"name":"Breakfast set","price":200,"unit":""},{"name":"Rice & beans","price":150,"unit":""},{"name":"Chips","price":120,"unit":""}]'::jsonb, 'Daily 6am–9pm', '254700000201', -0.0792, 35.14875, 'Otieno (sample)', 'approved', true, 'AG-CHE01', true, '2026-11-23T00:00:00.000Z') on conflict (id) do nothing;
insert into public.listing_references (id, listing_id, client_name, client_phone, work_done, verified) values ('b-027-ref-0', 'b-027', 'Wafula (sample)', '254700000202', 'Breakfast set', true) on conflict (id) do nothing;
insert into public.listing_references (id, listing_id, client_name, client_phone, work_done, verified) values ('b-027-ref-1', 'b-027', 'Odhiambo (sample)', '254700000203', 'Rice & beans', true) on conflict (id) do nothing;
insert into public.listing_references (id, listing_id, client_name, client_phone, work_done, verified) values ('b-027-ref-2', 'b-027', 'Atieno (sample)', '254700000204', 'Chips', true) on conflict (id) do nothing;
insert into public.listing_references (id, listing_id, client_name, client_phone, work_done, verified) values ('b-027-ref-3', 'b-027', 'Okoth (sample)', '254700000205', 'Breakfast set', true) on conflict (id) do nothing;
insert into public.listing_references (id, listing_id, client_name, client_phone, work_done, verified) values ('b-027-ref-4', 'b-027', 'Okoth (sample)', '254700000206', 'Rice & beans', false) on conflict (id) do nothing;
insert into public.listings (id, type, name, category, sub_category, ward_id, sub_location, description, offerings, hours, phone, lat, lng, owner_name, status, verified, created_by, sample, created_at) values ('b-028', 'business', 'Ombeyi Village Kitchen', 'hospitality', 'Local eateries', 'ombeyi', 'Ombeyi Centre', 'Home-style Luo dishes and pilau.', '[{"name":"Pilau","price":250,"unit":""},{"name":"Omena & ugali","price":200,"unit":""},{"name":"Fresh juice","price":80,"unit":""}]'::jsonb, 'Daily 7am–8pm', '254700000207', -0.1693, 35.0448, 'Ouma (sample)', 'approved', false, 'admin', true, '2026-11-22T00:00:00.000Z') on conflict (id) do nothing;
insert into public.listing_references (id, listing_id, client_name, client_phone, work_done, verified) values ('b-028-ref-0', 'b-028', 'Akinyi (sample)', '254700000208', 'Pilau', true) on conflict (id) do nothing;
insert into public.listing_references (id, listing_id, client_name, client_phone, work_done, verified) values ('b-028-ref-1', 'b-028', 'Onyango (sample)', '254700000209', 'Omena & ugali', true) on conflict (id) do nothing;
insert into public.listing_references (id, listing_id, client_name, client_phone, work_done, verified) values ('b-028-ref-2', 'b-028', 'Achieng (sample)', '254700000210', 'Fresh juice', true) on conflict (id) do nothing;
insert into public.listing_references (id, listing_id, client_name, client_phone, work_done, verified) values ('b-028-ref-3', 'b-028', 'Ouma (sample)', '254700000211', 'Pilau', true) on conflict (id) do nothing;
insert into public.listings (id, type, name, category, sub_category, ward_id, sub_location, description, offerings, hours, phone, lat, lng, owner_name, status, verified, created_by, sample, created_at) values ('b-029', 'business', 'Lakeside Outside Catering', 'hospitality', 'Outside catering', 'masogo-nyangoma', 'Masogo', 'Catering for weddings, funerals and fundraisers.', '[{"name":"Catering per guest","price":350,"unit":""},{"name":"Cooks & servers","price":6000,"unit":"per event"}]'::jsonb, 'By booking', '254700000212', -0.2121, 35.12944, 'Wafula (sample)', 'approved', false, 'AG-MIW01', true, '2026-11-01T00:00:00.000Z') on conflict (id) do nothing;
insert into public.listing_references (id, listing_id, client_name, client_phone, work_done, verified) values ('b-029-ref-0', 'b-029', 'Akinyi (sample)', '254700000213', 'Catering per guest', false) on conflict (id) do nothing;
insert into public.listings (id, type, name, category, sub_category, ward_id, sub_location, description, offerings, hours, phone, lat, lng, owner_name, status, verified, created_by, sample, created_at) values ('b-030', 'business', 'Muhoroni Tents, Chairs & PA', 'hospitality', 'Tents/chairs/PA hire', 'muhoroni-koru', 'Muhoroni Town', 'Tents, plastic chairs and PA systems for events.', '[{"name":"100-seat tent","price":6000,"unit":""},{"name":"Chair","price":15,"unit":"per chair"},{"name":"PA system","price":5000,"unit":"per day"}]'::jsonb, 'Daily 7am–7pm', '254700000214', -0.15313, 35.20215, 'Chebet (sample)', 'approved', true, 'AG-MIW01', true, '2026-11-16T00:00:00.000Z') on conflict (id) do nothing;
insert into public.listing_references (id, listing_id, client_name, client_phone, work_done, verified) values ('b-030-ref-0', 'b-030', 'Adhiambo (sample)', '254700000215', '100-seat tent', true) on conflict (id) do nothing;
insert into public.listing_references (id, listing_id, client_name, client_phone, work_done, verified) values ('b-030-ref-1', 'b-030', 'Chebet (sample)', '254700000216', 'Chair', true) on conflict (id) do nothing;
insert into public.listing_references (id, listing_id, client_name, client_phone, work_done, verified) values ('b-030-ref-2', 'b-030', 'Achieng (sample)', '254700000217', 'PA system', false) on conflict (id) do nothing;
insert into public.listings (id, type, name, category, sub_category, ward_id, sub_location, description, offerings, hours, phone, lat, lng, owner_name, status, verified, created_by, sample, created_at) values ('b-031', 'business', 'Koru Plumbing Works', 'construction', 'Plumbers', 'muhoroni-koru', 'Koru', 'Water tank installation, pipework and repairs.', '[{"name":"Tank installation","price":3500,"unit":""},{"name":"Leak repair","price":800,"unit":""},{"name":"Toilet installation","price":2500,"unit":""}]'::jsonb, 'Mon–Sat 7:30am–6:30pm', '254700000218', -0.14739, 35.19212, 'Okoth (sample)', 'approved', true, 'AG-MUH01', true, '2026-11-03T00:00:00.000Z') on conflict (id) do nothing;
insert into public.listing_references (id, listing_id, client_name, client_phone, work_done, verified) values ('b-031-ref-0', 'b-031', 'Adhiambo (sample)', '254700000219', 'Tank installation', true) on conflict (id) do nothing;
insert into public.listings (id, type, name, category, sub_category, ward_id, sub_location, description, offerings, hours, phone, lat, lng, owner_name, status, verified, created_by, sample, created_at) values ('b-032', 'business', 'Miwani Quick Plumbers', 'construction', 'Plumbers', 'miwani', 'Kibigori', 'Emergency plumbing and borehole pump fitting.', '[{"name":"Callout","price":500,"unit":""},{"name":"Pump fitting","price":4000,"unit":""},{"name":"Pipe extension","price":1200,"unit":""}]'::jsonb, 'Daily 7am–8pm', '254700000220', -0.06593, 35.07874, 'Kiprono (sample)', 'approved', true, 'AG-MIW01', true, '2026-11-06T00:00:00.000Z') on conflict (id) do nothing;
insert into public.listing_references (id, listing_id, client_name, client_phone, work_done, verified) values ('b-032-ref-0', 'b-032', 'Chebet (sample)', '254700000221', 'Callout', true) on conflict (id) do nothing;
insert into public.listing_references (id, listing_id, client_name, client_phone, work_done, verified) values ('b-032-ref-1', 'b-032', 'Atieno (sample)', '254700000222', 'Pump fitting', true) on conflict (id) do nothing;
insert into public.listing_references (id, listing_id, client_name, client_phone, work_done, verified) values ('b-032-ref-2', 'b-032', 'Nekesa (sample)', '254700000223', 'Pipe extension', true) on conflict (id) do nothing;
insert into public.listing_references (id, listing_id, client_name, client_phone, work_done, verified) values ('b-032-ref-3', 'b-032', 'Otieno (sample)', '254700000224', 'Callout', true) on conflict (id) do nothing;
insert into public.listing_references (id, listing_id, client_name, client_phone, work_done, verified) values ('b-032-ref-4', 'b-032', 'Awino (sample)', '254700000225', 'Pump fitting', false) on conflict (id) do nothing;
insert into public.listings (id, type, name, category, sub_category, ward_id, sub_location, description, offerings, hours, phone, lat, lng, owner_name, status, verified, created_by, sample, created_at) values ('b-033', 'business', 'Chemelil Power Electricals', 'construction', 'Electricians', 'chemelil', 'Chemelil Town', 'House wiring, KPLC applications and repairs.', '[{"name":"House wiring (3 rooms)","price":15000,"unit":""},{"name":"Socket installation","price":500,"unit":""},{"name":"Fault finding","price":1000,"unit":""}]'::jsonb, 'Mon–Sat 7:30am–6:30pm', '254700000226', -0.08363, 35.13809, 'Achieng (sample)', 'approved', true, 'AG-CHE01', true, '2026-12-09T00:00:00.000Z') on conflict (id) do nothing;
insert into public.listing_references (id, listing_id, client_name, client_phone, work_done, verified) values ('b-033-ref-0', 'b-033', 'Wafula (sample)', '254700000227', 'House wiring (3 rooms)', true) on conflict (id) do nothing;
insert into public.listing_references (id, listing_id, client_name, client_phone, work_done, verified) values ('b-033-ref-1', 'b-033', 'Awino (sample)', '254700000228', 'Socket installation', true) on conflict (id) do nothing;
insert into public.listing_references (id, listing_id, client_name, client_phone, work_done, verified) values ('b-033-ref-2', 'b-033', 'Adhiambo (sample)', '254700000229', 'Fault finding', false) on conflict (id) do nothing;
insert into public.listings (id, type, name, category, sub_category, ward_id, sub_location, description, offerings, hours, phone, lat, lng, owner_name, status, verified, created_by, sample, created_at) values ('b-034', 'business', 'Masogo Stone Masons Group', 'construction', 'Masons', 'masogo-nyangoma', 'Masogo', 'Foundations, walling and plastering crews.', '[{"name":"Walling","price":600,"unit":"per sq m"},{"name":"Plastering","price":250,"unit":"per sq m"},{"name":"Foundation (per room)","price":12000,"unit":""}]'::jsonb, 'Mon–Sat 7am–5pm', '254700000230', -0.22417, 35.12086, 'Adhiambo (sample)', 'approved', false, 'AG-MIW01', true, '2026-11-19T00:00:00.000Z') on conflict (id) do nothing;
insert into public.listing_references (id, listing_id, client_name, client_phone, work_done, verified) values ('b-034-ref-0', 'b-034', 'Onyango (sample)', '254700000231', 'Walling', true) on conflict (id) do nothing;
insert into public.listing_references (id, listing_id, client_name, client_phone, work_done, verified) values ('b-034-ref-1', 'b-034', 'Mwangi (sample)', '254700000232', 'Plastering', false) on conflict (id) do nothing;
insert into public.listings (id, type, name, category, sub_category, ward_id, sub_location, description, offerings, hours, phone, lat, lng, owner_name, status, verified, created_by, sample, created_at) values ('b-035', 'business', 'Muhoroni Metal & Welding', 'construction', 'Welders', 'muhoroni-koru', 'Muhoroni Town', 'Gates, window grills, carts and repairs.', '[{"name":"Steel gate","price":28000,"unit":""},{"name":"Window grill","price":2500,"unit":""},{"name":"Cart repair","price":1500,"unit":""}]'::jsonb, 'Mon–Sat 7:30am–6:30pm', '254700000233', -0.15153, 35.19412, 'Nekesa (sample)', 'approved', false, 'AG-MIW01', true, '2026-11-27T00:00:00.000Z') on conflict (id) do nothing;
insert into public.listing_references (id, listing_id, client_name, client_phone, work_done, verified) values ('b-035-ref-0', 'b-035', 'Otieno (sample)', '254700000234', 'Steel gate', true) on conflict (id) do nothing;
insert into public.listing_references (id, listing_id, client_name, client_phone, work_done, verified) values ('b-035-ref-1', 'b-035', 'Adhiambo (sample)', '254700000235', 'Window grill', true) on conflict (id) do nothing;
insert into public.listing_references (id, listing_id, client_name, client_phone, work_done, verified) values ('b-035-ref-2', 'b-035', 'Wanjiru (sample)', '254700000236', 'Cart repair', true) on conflict (id) do nothing;
insert into public.listing_references (id, listing_id, client_name, client_phone, work_done, verified) values ('b-035-ref-3', 'b-035', 'Kiprono (sample)', '254700000237', 'Steel gate', true) on conflict (id) do nothing;
insert into public.listing_references (id, listing_id, client_name, client_phone, work_done, verified) values ('b-035-ref-4', 'b-035', 'Adhiambo (sample)', '254700000238', 'Window grill', false) on conflict (id) do nothing;
insert into public.listings (id, type, name, category, sub_category, ward_id, sub_location, description, offerings, hours, phone, lat, lng, owner_name, status, verified, created_by, sample, created_at) values ('b-036', 'business', 'SunBright Solar Muhoroni', 'construction', 'Solar technicians', 'muhoroni-koru', 'Muhoroni Town', 'Home solar kits, installation and maintenance.', '[{"name":"Solar home kit","price":18000,"unit":""},{"name":"Installation","price":2500,"unit":""},{"name":"Battery check","price":500,"unit":""}]'::jsonb, 'Mon–Sat 7:30am–6:30pm', '254700000239', -0.15885, 35.20195, 'Mwangi (sample)', 'approved', true, 'AG-MUH01', true, '2026-11-02T00:00:00.000Z') on conflict (id) do nothing;
insert into public.listing_references (id, listing_id, client_name, client_phone, work_done, verified) values ('b-036-ref-0', 'b-036', 'Ouma (sample)', '254700000240', 'Solar home kit', true) on conflict (id) do nothing;
insert into public.listing_references (id, listing_id, client_name, client_phone, work_done, verified) values ('b-036-ref-1', 'b-036', 'Kiprono (sample)', '254700000241', 'Installation', false) on conflict (id) do nothing;
insert into public.listings (id, type, name, category, sub_category, ward_id, sub_location, description, offerings, hours, phone, lat, lng, owner_name, status, verified, created_by, sample, created_at) values ('b-037', 'business', 'Ombeyi Solar & Electric', 'construction', 'Solar technicians', 'ombeyi', 'Ombeyi Centre', 'Solar water pumps for irrigation and home lighting.', '[{"name":"Solar pump install","price":35000,"unit":""},{"name":"Lighting kit","price":9500,"unit":""}]'::jsonb, 'Mon–Sat 7:30am–6:30pm', '254700000242', -0.16021, 35.0421, 'Ouma (sample)', 'approved', true, 'AG-MUH01', true, '2026-11-30T00:00:00.000Z') on conflict (id) do nothing;
insert into public.listing_references (id, listing_id, client_name, client_phone, work_done, verified) values ('b-037-ref-0', 'b-037', 'Awino (sample)', '254700000243', 'Solar pump install', true) on conflict (id) do nothing;
insert into public.listing_references (id, listing_id, client_name, client_phone, work_done, verified) values ('b-037-ref-1', 'b-037', 'Adhiambo (sample)', '254700000244', 'Lighting kit', true) on conflict (id) do nothing;
insert into public.listing_references (id, listing_id, client_name, client_phone, work_done, verified) values ('b-037-ref-2', 'b-037', 'Akinyi (sample)', '254700000245', 'Solar pump install', true) on conflict (id) do nothing;
insert into public.listings (id, type, name, category, sub_category, ward_id, sub_location, description, offerings, hours, phone, lat, lng, owner_name, status, verified, created_by, sample, created_at) values ('b-038', 'business', 'Sugarbelt Farmers SACCO', 'finance', 'SACCOs', 'chemelil', 'Chemelil Town', 'Savings and loans for cane farmers and traders.', '[{"name":"Membership fee","price":1000,"unit":""},{"name":"Share capital minimum","price":5000,"unit":""},{"name":"Loan processing","price":500,"unit":""}]'::jsonb, 'Mon–Fri 8am–5pm', '254700000246', -0.09039, 35.14647, 'Nekesa (sample)', 'approved', true, 'AG-CHE01', true, '2026-11-11T00:00:00.000Z') on conflict (id) do nothing;
insert into public.listing_references (id, listing_id, client_name, client_phone, work_done, verified) values ('b-038-ref-0', 'b-038', 'Akinyi (sample)', '254700000247', 'Membership fee', true) on conflict (id) do nothing;
insert into public.listings (id, type, name, category, sub_category, ward_id, sub_location, description, offerings, hours, phone, lat, lng, owner_name, status, verified, created_by, sample, created_at) values ('b-039', 'business', 'Muhoroni M-Pesa & Bank Agent', 'finance', 'M-Pesa/bank agents', 'muhoroni-koru', 'Muhoroni Town', 'M-Pesa, Equity, KCB and Co-op agent services.', '[{"name":"Cash deposit","price":0,"unit":""},{"name":"Withdrawal","price":0,"unit":""}]'::jsonb, 'Daily 7am–9pm', '254700000248', -0.16124, 35.19456, 'Otieno (sample)', 'approved', false, 'AG-MUH01', true, '2026-12-10T00:00:00.000Z') on conflict (id) do nothing;
insert into public.listing_references (id, listing_id, client_name, client_phone, work_done, verified) values ('b-039-ref-0', 'b-039', 'Chebet (sample)', '254700000249', 'Cash deposit', true) on conflict (id) do nothing;
insert into public.listings (id, type, name, category, sub_category, ward_id, sub_location, description, offerings, hours, phone, lat, lng, owner_name, status, verified, created_by, sample, created_at) values ('b-040', 'business', 'Miwani Mobile Money Point', 'finance', 'M-Pesa/bank agents', 'miwani', 'Miwani Town', 'M-Pesa and Airtel Money agent with float all day.', '[{"name":"Cash deposit","price":0,"unit":""},{"name":"Withdrawal","price":0,"unit":""}]'::jsonb, 'Daily 7am–8pm', '254700000250', -0.07627, 35.07291, 'Kiprono (sample)', 'approved', true, 'admin', true, '2026-12-09T00:00:00.000Z') on conflict (id) do nothing;
insert into public.listing_references (id, listing_id, client_name, client_phone, work_done, verified) values ('b-040-ref-0', 'b-040', 'Ouma (sample)', '254700000251', 'Cash deposit', true) on conflict (id) do nothing;
insert into public.listing_references (id, listing_id, client_name, client_phone, work_done, verified) values ('b-040-ref-1', 'b-040', 'Nekesa (sample)', '254700000252', 'Withdrawal', true) on conflict (id) do nothing;
insert into public.listing_references (id, listing_id, client_name, client_phone, work_done, verified) values ('b-040-ref-2', 'b-040', 'Mwangi (sample)', '254700000253', 'Cash deposit', true) on conflict (id) do nothing;
insert into public.listing_references (id, listing_id, client_name, client_phone, work_done, verified) values ('b-040-ref-3', 'b-040', 'Wanjiru (sample)', '254700000254', 'Withdrawal', true) on conflict (id) do nothing;
insert into public.listings (id, type, name, category, sub_category, ward_id, sub_location, description, offerings, hours, phone, lat, lng, owner_name, status, verified, created_by, sample, created_at) values ('b-041', 'business', 'Koru Cyber & Printing', 'finance', 'Cyber cafes', 'muhoroni-koru', 'Koru', 'Printing, KRA, eCitizen, HELB and KUCCPS services.', '[{"name":"Printing","price":10,"unit":"per page"},{"name":"KRA PIN registration","price":200,"unit":""},{"name":"eCitizen service","price":150,"unit":""},{"name":"Lamination","price":50,"unit":""}]'::jsonb, 'Mon–Sat 7:30am–6:30pm', '254700000255', -0.14923, 35.18926, 'Awino (sample)', 'approved', false, 'AG-CHE01', true, '2026-11-29T00:00:00.000Z') on conflict (id) do nothing;
insert into public.listing_references (id, listing_id, client_name, client_phone, work_done, verified) values ('b-041-ref-0', 'b-041', 'Okoth (sample)', '254700000256', 'Printing', true) on conflict (id) do nothing;
insert into public.listing_references (id, listing_id, client_name, client_phone, work_done, verified) values ('b-041-ref-1', 'b-041', 'Nekesa (sample)', '254700000257', 'KRA PIN registration', true) on conflict (id) do nothing;
insert into public.listing_references (id, listing_id, client_name, client_phone, work_done, verified) values ('b-041-ref-2', 'b-041', 'Odhiambo (sample)', '254700000258', 'eCitizen service', true) on conflict (id) do nothing;
insert into public.listings (id, type, name, category, sub_category, ward_id, sub_location, description, offerings, hours, phone, lat, lng, owner_name, status, verified, created_by, sample, created_at) values ('b-042', 'business', 'Chemelil Digital Hub', 'finance', 'Cyber cafes', 'chemelil', 'Chemelil Town', 'Internet, photocopy and online applications.', '[{"name":"Internet","price":2,"unit":"per minute"},{"name":"Photocopy","price":5,"unit":"per page"},{"name":"CV typing","price":300,"unit":""}]'::jsonb, 'Mon–Sat 7:30am–6:30pm', '254700000259', -0.08491, 35.15009, 'Otieno (sample)', 'approved', true, 'admin', true, '2026-11-23T00:00:00.000Z') on conflict (id) do nothing;
insert into public.listing_references (id, listing_id, client_name, client_phone, work_done, verified) values ('b-042-ref-0', 'b-042', 'Wanjiru (sample)', '254700000260', 'Internet', true) on conflict (id) do nothing;
insert into public.listing_references (id, listing_id, client_name, client_phone, work_done, verified) values ('b-042-ref-1', 'b-042', 'Mwangi (sample)', '254700000261', 'Photocopy', true) on conflict (id) do nothing;
insert into public.listings (id, type, name, category, sub_category, ward_id, sub_location, description, offerings, hours, phone, lat, lng, owner_name, status, verified, created_by, sample, created_at) values ('b-043', 'business', 'Muhoroni Tax & Books Consultants', 'finance', 'Accountants', 'muhoroni-koru', 'Muhoroni Town', 'Bookkeeping, KRA returns and business registration.', '[{"name":"Individual KRA return","price":500,"unit":""},{"name":"Business registration","price":2500,"unit":""},{"name":"Monthly bookkeeping","price":4000,"unit":""}]'::jsonb, 'Mon–Fri 8am–5pm', '254700000262', -0.16048, 35.19655, 'Mwangi (sample)', 'approved', true, 'admin', true, '2026-12-05T00:00:00.000Z') on conflict (id) do nothing;
insert into public.listing_references (id, listing_id, client_name, client_phone, work_done, verified) values ('b-043-ref-0', 'b-043', 'Odhiambo (sample)', '254700000263', 'Individual KRA return', true) on conflict (id) do nothing;
insert into public.listing_references (id, listing_id, client_name, client_phone, work_done, verified) values ('b-043-ref-1', 'b-043', 'Akinyi (sample)', '254700000264', 'Business registration', true) on conflict (id) do nothing;
insert into public.listing_references (id, listing_id, client_name, client_phone, work_done, verified) values ('b-043-ref-2', 'b-043', 'Achieng (sample)', '254700000265', 'Monthly bookkeeping', true) on conflict (id) do nothing;
insert into public.listing_references (id, listing_id, client_name, client_phone, work_done, verified) values ('b-043-ref-3', 'b-043', 'Otieno (sample)', '254700000266', 'Individual KRA return', true) on conflict (id) do nothing;
insert into public.listings (id, type, name, category, sub_category, ward_id, sub_location, description, offerings, hours, phone, lat, lng, owner_name, status, verified, created_by, sample, created_at) values ('b-044', 'business', 'Koru Family Medical Clinic', 'health-private', 'Private clinics', 'muhoroni-koru', 'Koru', 'Outpatient care, lab tests and maternal care. SHA accepted.', '[{"name":"Consultation","price":300,"unit":""},{"name":"Malaria test","price":200,"unit":""},{"name":"Full blood count","price":600,"unit":""}]'::jsonb, 'Daily 7am–9pm', '254700000267', -0.15769, 35.19123, 'Awino (sample)', 'approved', true, 'admin', true, '2026-11-01T00:00:00.000Z') on conflict (id) do nothing;
insert into public.listing_references (id, listing_id, client_name, client_phone, work_done, verified) values ('b-044-ref-0', 'b-044', 'Akinyi (sample)', '254700000268', 'Consultation', true) on conflict (id) do nothing;
insert into public.listings (id, type, name, category, sub_category, ward_id, sub_location, description, offerings, hours, phone, lat, lng, owner_name, status, verified, created_by, sample, created_at) values ('b-045', 'business', 'Chemelil Care Nursing Home', 'health-private', 'Private clinics', 'chemelil', 'Chemelil Town', 'Outpatient, minor surgery and antenatal clinic.', '[{"name":"Consultation","price":400,"unit":""},{"name":"Antenatal visit","price":500,"unit":""},{"name":"Wound dressing","price":300,"unit":""}]'::jsonb, 'Open 24 hours', '254700000269', -0.08894, 35.14643, 'Achieng (sample)', 'approved', true, 'admin', true, '2026-11-13T00:00:00.000Z') on conflict (id) do nothing;
insert into public.listing_references (id, listing_id, client_name, client_phone, work_done, verified) values ('b-045-ref-0', 'b-045', 'Akinyi (sample)', '254700000270', 'Consultation', true) on conflict (id) do nothing;
insert into public.listing_references (id, listing_id, client_name, client_phone, work_done, verified) values ('b-045-ref-1', 'b-045', 'Chebet (sample)', '254700000271', 'Antenatal visit', true) on conflict (id) do nothing;
insert into public.listing_references (id, listing_id, client_name, client_phone, work_done, verified) values ('b-045-ref-2', 'b-045', 'Atieno (sample)', '254700000272', 'Wound dressing', true) on conflict (id) do nothing;
insert into public.listing_references (id, listing_id, client_name, client_phone, work_done, verified) values ('b-045-ref-3', 'b-045', 'Awino (sample)', '254700000273', 'Consultation', false) on conflict (id) do nothing;
insert into public.listings (id, type, name, category, sub_category, ward_id, sub_location, description, offerings, hours, phone, lat, lng, owner_name, status, verified, created_by, sample, created_at) values ('b-046', 'business', 'Muhoroni Wellness Chemist', 'health-private', 'Chemists/pharmacies', 'muhoroni-koru', 'Muhoroni Town', 'Licensed pharmacy with blood pressure checks.', '[{"name":"BP check","price":50,"unit":""},{"name":"Blood sugar test","price":150,"unit":""},{"name":"Pain relief pack","price":100,"unit":""}]'::jsonb, 'Daily 7am–10pm', '254700000274', -0.16008, 35.19726, 'Awino (sample)', 'approved', true, 'AG-MUH01', true, '2026-11-23T00:00:00.000Z') on conflict (id) do nothing;
insert into public.listing_references (id, listing_id, client_name, client_phone, work_done, verified) values ('b-046-ref-0', 'b-046', 'Okoth (sample)', '254700000275', 'BP check', true) on conflict (id) do nothing;
insert into public.listing_references (id, listing_id, client_name, client_phone, work_done, verified) values ('b-046-ref-1', 'b-046', 'Akinyi (sample)', '254700000276', 'Blood sugar test', true) on conflict (id) do nothing;
insert into public.listing_references (id, listing_id, client_name, client_phone, work_done, verified) values ('b-046-ref-2', 'b-046', 'Okoth (sample)', '254700000277', 'Pain relief pack', true) on conflict (id) do nothing;
insert into public.listing_references (id, listing_id, client_name, client_phone, work_done, verified) values ('b-046-ref-3', 'b-046', 'Achieng (sample)', '254700000278', 'BP check', true) on conflict (id) do nothing;
insert into public.listings (id, type, name, category, sub_category, ward_id, sub_location, description, offerings, hours, phone, lat, lng, owner_name, status, verified, created_by, sample, created_at) values ('b-047', 'business', 'Miwani Pharmacy', 'health-private', 'Chemists/pharmacies', 'miwani', 'Miwani Town', 'Prescription and over-the-counter medicines.', '[{"name":"BP check","price":50,"unit":""},{"name":"Pregnancy test","price":150,"unit":""}]'::jsonb, 'Daily 7am–9pm', '254700000279', -0.08049, 35.07499, 'Okoth (sample)', 'approved', false, 'AG-MUH01', true, '2026-11-10T00:00:00.000Z') on conflict (id) do nothing;
insert into public.listing_references (id, listing_id, client_name, client_phone, work_done, verified) values ('b-047-ref-0', 'b-047', 'Wafula (sample)', '254700000280', 'BP check', true) on conflict (id) do nothing;
insert into public.listing_references (id, listing_id, client_name, client_phone, work_done, verified) values ('b-047-ref-1', 'b-047', 'Kiprono (sample)', '254700000281', 'Pregnancy test', true) on conflict (id) do nothing;
insert into public.listing_references (id, listing_id, client_name, client_phone, work_done, verified) values ('b-047-ref-2', 'b-047', 'Odhiambo (sample)', '254700000282', 'BP check', false) on conflict (id) do nothing;
insert into public.listings (id, type, name, category, sub_category, ward_id, sub_location, description, offerings, hours, phone, lat, lng, owner_name, status, verified, created_by, sample, created_at) values ('b-048', 'business', 'Glow Beauty Salon Chemelil', 'health-private', 'Salons', 'chemelil', 'Chemelil Town', 'Braiding, weaving, manicure and pedicure.', '[{"name":"Braids","price":1500,"unit":""},{"name":"Weave fixing","price":800,"unit":""},{"name":"Manicure","price":400,"unit":""}]'::jsonb, 'Daily 8am–8pm', '254700000283', -0.09257, 35.14486, 'Okoth (sample)', 'approved', true, 'admin', true, '2026-11-05T00:00:00.000Z') on conflict (id) do nothing;
insert into public.listing_references (id, listing_id, client_name, client_phone, work_done, verified) values ('b-048-ref-0', 'b-048', 'Onyango (sample)', '254700000284', 'Braids', true) on conflict (id) do nothing;
insert into public.listing_references (id, listing_id, client_name, client_phone, work_done, verified) values ('b-048-ref-1', 'b-048', 'Chebet (sample)', '254700000285', 'Weave fixing', true) on conflict (id) do nothing;
insert into public.listing_references (id, listing_id, client_name, client_phone, work_done, verified) values ('b-048-ref-2', 'b-048', 'Wanjiru (sample)', '254700000286', 'Manicure', false) on conflict (id) do nothing;
insert into public.listings (id, type, name, category, sub_category, ward_id, sub_location, description, offerings, hours, phone, lat, lng, owner_name, status, verified, created_by, sample, created_at) values ('b-049', 'business', 'Masogo Classic Barbers', 'health-private', 'Barbershops', 'masogo-nyangoma', 'Masogo', 'Clean cuts, shaves and kids haircuts.', '[{"name":"Haircut","price":100,"unit":""},{"name":"Kids haircut","price":70,"unit":""},{"name":"Shave","price":50,"unit":""}]'::jsonb, 'Daily 8am–9pm', '254700000287', -0.22587, 35.13024, 'Akinyi (sample)', 'approved', true, 'AG-MIW01', true, '2026-12-08T00:00:00.000Z') on conflict (id) do nothing;
insert into public.listings (id, type, name, category, sub_category, ward_id, sub_location, description, offerings, hours, phone, lat, lng, owner_name, status, verified, created_by, sample, created_at) values ('b-050', 'business', 'Ombeyi Unisex Salon', 'health-private', 'Salons', 'ombeyi', 'Ombeyi Centre', 'Hair, nails and barbering for all.', '[{"name":"Haircut","price":100,"unit":""},{"name":"Braids","price":1200,"unit":""},{"name":"Manicure","price":300,"unit":""}]'::jsonb, 'Daily 8am–8pm', '254700000288', -0.15648, 35.04865, 'Awino (sample)', 'approved', true, 'AG-MIW01', true, '2026-12-01T00:00:00.000Z') on conflict (id) do nothing;
insert into public.listing_references (id, listing_id, client_name, client_phone, work_done, verified) values ('b-050-ref-0', 'b-050', 'Awino (sample)', '254700000289', 'Haircut', true) on conflict (id) do nothing;
insert into public.listing_references (id, listing_id, client_name, client_phone, work_done, verified) values ('b-050-ref-1', 'b-050', 'Otieno (sample)', '254700000290', 'Braids', true) on conflict (id) do nothing;
insert into public.listing_references (id, listing_id, client_name, client_phone, work_done, verified) values ('b-050-ref-2', 'b-050', 'Otieno (sample)', '254700000291', 'Manicure', true) on conflict (id) do nothing;
insert into public.listing_references (id, listing_id, client_name, client_phone, work_done, verified) values ('b-050-ref-3', 'b-050', 'Adhiambo (sample)', '254700000292', 'Haircut', true) on conflict (id) do nothing;
insert into public.listings (id, type, name, category, sub_category, ward_id, sub_location, description, offerings, hours, phone, lat, lng, owner_name, status, verified, created_by, sample, created_at) values ('f-001', 'facility', 'Muhoroni Deputy County Commissioner (DCC) Office', 'admin', 'DCC office', 'muhoroni-koru', 'Muhoroni Town', 'National Government administration for Muhoroni Sub-County.', '[{"name":"Security matters","price":null,"unit":""},{"name":"Permits & letters","price":null,"unit":""},{"name":"Public complaints","price":null,"unit":""}]'::jsonb, 'Mon–Fri 8am–5pm', '', -0.15404, 35.2038, '', 'approved', true, 'admin', true, '2026-12-01T00:00:00.000Z') on conflict (id) do nothing;
insert into public.listings (id, type, name, category, sub_category, ward_id, sub_location, description, offerings, hours, phone, lat, lng, owner_name, status, verified, created_by, sample, created_at) values ('f-002', 'facility', 'Muhoroni Sub-County Administrator Office', 'admin', 'Ward Admin offices', 'muhoroni-koru', 'Muhoroni Town', 'County Government of Kisumu sub-county office.', '[{"name":"County services","price":null,"unit":""},{"name":"Bursary enquiries","price":null,"unit":""},{"name":"Development projects","price":null,"unit":""}]'::jsonb, 'Mon–Fri 8am–5pm', '', -0.14883, 35.18996, '', 'approved', true, 'admin', true, '2026-11-26T00:00:00.000Z') on conflict (id) do nothing;
insert into public.listings (id, type, name, category, sub_category, ward_id, sub_location, description, offerings, hours, phone, lat, lng, owner_name, status, verified, created_by, sample, created_at) values ('f-003', 'facility', 'Miwani Chief''s Camp', 'admin', 'Chiefs/Assistant Chiefs'' camps', 'miwani', 'Miwani Town', 'Location chief and assistant chiefs.', '[{"name":"Introduction letters","price":null,"unit":""},{"name":"ID application support","price":null,"unit":""},{"name":"Dispute resolution","price":null,"unit":""}]'::jsonb, 'Mon–Fri 8am–5pm', '', -0.07209, 35.0822, '', 'approved', true, 'admin', true, '2026-12-05T00:00:00.000Z') on conflict (id) do nothing;
insert into public.listings (id, type, name, category, sub_category, ward_id, sub_location, description, offerings, hours, phone, lat, lng, owner_name, status, verified, created_by, sample, created_at) values ('f-004', 'facility', 'Chemelil Chief''s Camp', 'admin', 'Chiefs/Assistant Chiefs'' camps', 'chemelil', 'Chemelil Town', 'Location chief and assistant chiefs.', '[{"name":"Introduction letters","price":null,"unit":""},{"name":"Burial permits support","price":null,"unit":""},{"name":"Dispute resolution","price":null,"unit":""}]'::jsonb, 'Mon–Fri 8am–5pm', '', -0.08992, 35.14508, '', 'approved', true, 'admin', true, '2026-11-16T00:00:00.000Z') on conflict (id) do nothing;
insert into public.listings (id, type, name, category, sub_category, ward_id, sub_location, description, offerings, hours, phone, lat, lng, owner_name, status, verified, created_by, sample, created_at) values ('f-005', 'facility', 'Ombeyi Chief''s Camp', 'admin', 'Chiefs/Assistant Chiefs'' camps', 'ombeyi', 'Ombeyi Centre', 'Location chief and assistant chiefs.', '[{"name":"Introduction letters","price":null,"unit":""},{"name":"Dispute resolution","price":null,"unit":""}]'::jsonb, 'Mon–Fri 8am–5pm', '', -0.17053, 35.03687, '', 'approved', true, 'admin', true, '2026-11-05T00:00:00.000Z') on conflict (id) do nothing;
insert into public.listings (id, type, name, category, sub_category, ward_id, sub_location, description, offerings, hours, phone, lat, lng, owner_name, status, verified, created_by, sample, created_at) values ('f-006', 'facility', 'Masogo Ward Administrator Office', 'admin', 'Ward Admin offices', 'masogo-nyangoma', 'Masogo', 'County ward administration.', '[{"name":"Bursary forms","price":null,"unit":""},{"name":"Ward development fund","price":null,"unit":""}]'::jsonb, 'Mon–Fri 8am–5pm', '', -0.22052, 35.12412, '', 'approved', true, 'admin', true, '2026-11-04T00:00:00.000Z') on conflict (id) do nothing;
insert into public.listing_references (id, listing_id, client_name, client_phone, work_done, verified) values ('f-006-ref-0', 'f-006', 'Wafula (sample)', '254700000293', 'Bursary forms', false) on conflict (id) do nothing;
insert into public.listings (id, type, name, category, sub_category, ward_id, sub_location, description, offerings, hours, phone, lat, lng, owner_name, status, verified, created_by, sample, created_at) values ('f-007', 'facility', 'Muhoroni County Hospital', 'health-public', 'Hospitals', 'muhoroni-koru', 'Muhoroni Town', 'Sub-county referral hospital: outpatient, inpatient, maternity, lab and pharmacy.', '[{"name":"Outpatient","price":null,"unit":""},{"name":"Maternity","price":null,"unit":""},{"name":"Laboratory","price":null,"unit":""},{"name":"Pharmacy","price":null,"unit":""},{"name":"Ambulance","price":null,"unit":""}]'::jsonb, 'Open 24 hours', '', -0.15414, 35.19631, '', 'approved', true, 'admin', true, '2026-12-10T00:00:00.000Z') on conflict (id) do nothing;
insert into public.listings (id, type, name, category, sub_category, ward_id, sub_location, description, offerings, hours, phone, lat, lng, owner_name, status, verified, created_by, sample, created_at) values ('f-008', 'facility', 'Chemelil Health Centre', 'health-public', 'Health centres', 'chemelil', 'Chemelil Town', 'Public health centre with maternity and immunisation.', '[{"name":"Outpatient","price":null,"unit":""},{"name":"Immunisation","price":null,"unit":""},{"name":"Maternity","price":null,"unit":""},{"name":"HIV testing","price":null,"unit":""}]'::jsonb, 'Daily 8am–5pm (emergencies 24h)', '', -0.08002, 35.13808, '', 'approved', true, 'admin', true, '2026-11-30T00:00:00.000Z') on conflict (id) do nothing;
insert into public.listings (id, type, name, category, sub_category, ward_id, sub_location, description, offerings, hours, phone, lat, lng, owner_name, status, verified, created_by, sample, created_at) values ('f-009', 'facility', 'Miwani Dispensary', 'health-public', 'Dispensaries', 'miwani', 'Miwani Town', 'Primary care dispensary.', '[{"name":"Outpatient","price":null,"unit":""},{"name":"Immunisation","price":null,"unit":""},{"name":"Family planning","price":null,"unit":""}]'::jsonb, 'Mon–Fri 8am–5pm', '', -0.06816, 35.08337, '', 'approved', true, 'admin', true, '2026-11-22T00:00:00.000Z') on conflict (id) do nothing;
insert into public.listings (id, type, name, category, sub_category, ward_id, sub_location, description, offerings, hours, phone, lat, lng, owner_name, status, verified, created_by, sample, created_at) values ('f-010', 'facility', 'Ombeyi Dispensary', 'health-public', 'Dispensaries', 'ombeyi', 'Ombeyi Centre', 'Primary care dispensary.', '[{"name":"Outpatient","price":null,"unit":""},{"name":"Malaria testing","price":null,"unit":""},{"name":"Immunisation","price":null,"unit":""}]'::jsonb, 'Mon–Fri 8am–5pm', '', -0.17189, 35.04478, '', 'approved', true, 'admin', true, '2026-11-24T00:00:00.000Z') on conflict (id) do nothing;
insert into public.listings (id, type, name, category, sub_category, ward_id, sub_location, description, offerings, hours, phone, lat, lng, owner_name, status, verified, created_by, sample, created_at) values ('f-011', 'facility', 'Koru Dispensary', 'health-public', 'Dispensaries', 'muhoroni-koru', 'Koru', 'Primary care dispensary.', '[{"name":"Outpatient","price":null,"unit":""},{"name":"Antenatal","price":null,"unit":""},{"name":"Immunisation","price":null,"unit":""}]'::jsonb, 'Mon–Fri 8am–5pm', '', -0.15968, 35.20236, '', 'approved', true, 'admin', true, '2026-11-21T00:00:00.000Z') on conflict (id) do nothing;
insert into public.listings (id, type, name, category, sub_category, ward_id, sub_location, description, offerings, hours, phone, lat, lng, owner_name, status, verified, created_by, sample, created_at) values ('f-012', 'facility', 'Muhoroni Primary School', 'education', 'Primary schools', 'muhoroni-koru', 'Muhoroni Town', 'Public primary & junior school.', '[{"name":"Grades 1–9","price":null,"unit":""},{"name":"School feeding","price":null,"unit":""}]'::jsonb, 'Mon–Fri 7am–4pm', '', -0.15394, 35.19442, '', 'approved', true, 'admin', true, '2026-11-09T00:00:00.000Z') on conflict (id) do nothing;
insert into public.listings (id, type, name, category, sub_category, ward_id, sub_location, description, offerings, hours, phone, lat, lng, owner_name, status, verified, created_by, sample, created_at) values ('f-013', 'facility', 'Chemelil Primary School', 'education', 'Primary schools', 'chemelil', 'Chemelil Town', 'Public primary & junior school.', '[{"name":"Grades 1–9","price":null,"unit":""}]'::jsonb, 'Mon–Fri 7am–4pm', '', -0.09327, 35.14109, '', 'approved', true, 'admin', true, '2026-11-15T00:00:00.000Z') on conflict (id) do nothing;
insert into public.listing_references (id, listing_id, client_name, client_phone, work_done, verified) values ('f-013-ref-0', 'f-013', 'Ouma (sample)', '254700000294', 'Grades 1–9', false) on conflict (id) do nothing;
insert into public.listings (id, type, name, category, sub_category, ward_id, sub_location, description, offerings, hours, phone, lat, lng, owner_name, status, verified, created_by, sample, created_at) values ('f-014', 'facility', 'Miwani Secondary School', 'education', 'Secondary schools', 'miwani', 'Miwani Town', 'Public mixed day secondary school.', '[{"name":"Senior school","price":null,"unit":""},{"name":"Science labs","price":null,"unit":""}]'::jsonb, 'Mon–Fri 7am–5pm', '', -0.0756, 35.07932, '', 'approved', true, 'admin', true, '2026-11-28T00:00:00.000Z') on conflict (id) do nothing;
insert into public.listings (id, type, name, category, sub_category, ward_id, sub_location, description, offerings, hours, phone, lat, lng, owner_name, status, verified, created_by, sample, created_at) values ('f-015', 'facility', 'Koru Secondary School', 'education', 'Secondary schools', 'muhoroni-koru', 'Koru', 'Public secondary school.', '[{"name":"Senior school","price":null,"unit":""},{"name":"Boarding","price":null,"unit":""}]'::jsonb, 'Mon–Fri 7am–5pm', '', -0.16385, 35.19213, '', 'approved', true, 'admin', true, '2026-11-26T00:00:00.000Z') on conflict (id) do nothing;
insert into public.listings (id, type, name, category, sub_category, ward_id, sub_location, description, offerings, hours, phone, lat, lng, owner_name, status, verified, created_by, sample, created_at) values ('f-016', 'facility', 'Muhoroni Vocational Training Centre', 'education', 'Polytechnics/TVETs', 'muhoroni-koru', 'Muhoroni Town', 'Courses in tailoring, masonry, electrical, motor vehicle mechanics and ICT.', '[{"name":"Tailoring","price":null,"unit":""},{"name":"Masonry","price":null,"unit":""},{"name":"Electrical installation","price":null,"unit":""},{"name":"Motor vehicle mechanics","price":null,"unit":""},{"name":"ICT","price":null,"unit":""}]'::jsonb, 'Mon–Fri 8am–5pm', '', -0.16188, 35.20228, '', 'approved', true, 'admin', true, '2026-11-11T00:00:00.000Z') on conflict (id) do nothing;
insert into public.listings (id, type, name, category, sub_category, ward_id, sub_location, description, offerings, hours, phone, lat, lng, owner_name, status, verified, created_by, sample, created_at) values ('f-017', 'facility', 'Muhoroni Police Station', 'security', 'Police stations', 'muhoroni-koru', 'Muhoroni Town', 'Report crime, P3 forms, police abstracts.', '[{"name":"Report a crime","price":null,"unit":""},{"name":"Police abstract","price":null,"unit":""},{"name":"P3 forms","price":null,"unit":""},{"name":"Emergency 999 / 112","price":null,"unit":""}]'::jsonb, 'Open 24 hours', '', -0.15647, 35.18854, '', 'approved', true, 'admin', true, '2026-11-12T00:00:00.000Z') on conflict (id) do nothing;
insert into public.listing_references (id, listing_id, client_name, client_phone, work_done, verified) values ('f-017-ref-0', 'f-017', 'Achieng (sample)', '254700000295', 'Report a crime', false) on conflict (id) do nothing;
insert into public.listings (id, type, name, category, sub_category, ward_id, sub_location, description, offerings, hours, phone, lat, lng, owner_name, status, verified, created_by, sample, created_at) values ('f-018', 'facility', 'Chemelil Police Post', 'security', 'Patrol bases', 'chemelil', 'Chemelil Town', 'Police post serving Chemelil.', '[{"name":"Report a crime","price":null,"unit":""},{"name":"Patrols","price":null,"unit":""}]'::jsonb, 'Open 24 hours', '', -0.09103, 35.14299, '', 'approved', true, 'admin', true, '2026-12-02T00:00:00.000Z') on conflict (id) do nothing;
insert into public.listings (id, type, name, category, sub_category, ward_id, sub_location, description, offerings, hours, phone, lat, lng, owner_name, status, verified, created_by, sample, created_at) values ('f-019', 'facility', 'Miwani Police Patrol Base', 'security', 'Patrol bases', 'miwani', 'Miwani Town', 'Patrol base serving Miwani ward.', '[{"name":"Report a crime","price":null,"unit":""},{"name":"Patrols","price":null,"unit":""}]'::jsonb, 'Open 24 hours', '', -0.07537, 35.07925, '', 'approved', true, 'admin', true, '2026-12-02T00:00:00.000Z') on conflict (id) do nothing;
insert into public.listings (id, type, name, category, sub_category, ward_id, sub_location, description, offerings, hours, phone, lat, lng, owner_name, status, verified, created_by, sample, created_at) values ('f-020', 'facility', 'Muhoroni Law Courts', 'security', 'Law courts', 'muhoroni-koru', 'Muhoroni Town', 'Magistrate''s court for Muhoroni.', '[{"name":"Court registry","price":null,"unit":""},{"name":"Small claims","price":null,"unit":""},{"name":"Bail & bond enquiries","price":null,"unit":""}]'::jsonb, 'Mon–Fri 8am–5pm', '', -0.14726, 35.19558, '', 'approved', true, 'admin', true, '2026-11-13T00:00:00.000Z') on conflict (id) do nothing;
insert into public.listings (id, type, name, category, sub_category, ward_id, sub_location, description, offerings, hours, phone, lat, lng, owner_name, status, verified, created_by, sample, created_at) values ('f-021', 'facility', 'Muhoroni Water Supply Kiosk', 'utilities', 'Water kiosks/supply', 'muhoroni-koru', 'Muhoroni Town', 'Community water kiosk.', '[{"name":"Water 20L jerrican","price":5,"unit":""}]'::jsonb, 'Daily 6am–7pm', '', -0.15993, 35.20379, '', 'approved', true, 'admin', true, '2026-11-04T00:00:00.000Z') on conflict (id) do nothing;
insert into public.listing_references (id, listing_id, client_name, client_phone, work_done, verified) values ('f-021-ref-0', 'f-021', 'Atieno (sample)', '254700000296', 'Water 20L jerrican', false) on conflict (id) do nothing;
insert into public.listings (id, type, name, category, sub_category, ward_id, sub_location, description, offerings, hours, phone, lat, lng, owner_name, status, verified, created_by, sample, created_at) values ('f-022', 'facility', 'Ombeyi Community Water Scheme', 'utilities', 'Water kiosks/supply', 'ombeyi', 'Ombeyi Centre', 'Piped water scheme. New connections at the office.', '[{"name":"Water 20L jerrican","price":5,"unit":""},{"name":"New connection","price":3500,"unit":""}]'::jsonb, 'Mon–Sat 7am–6pm', '', -0.157, 35.05027, '', 'approved', true, 'admin', true, '2026-11-03T00:00:00.000Z') on conflict (id) do nothing;
insert into public.listing_references (id, listing_id, client_name, client_phone, work_done, verified) values ('f-022-ref-0', 'f-022', 'Chebet (sample)', '254700000297', 'Water 20L jerrican', false) on conflict (id) do nothing;
insert into public.listings (id, type, name, category, sub_category, ward_id, sub_location, description, offerings, hours, phone, lat, lng, owner_name, status, verified, created_by, sample, created_at) values ('f-023', 'facility', 'Muhoroni Open-Air Market', 'utilities', 'Public markets', 'muhoroni-koru', 'Muhoroni Town', 'Main market. Big market days Tuesday and Friday.', '[{"name":"Market stall fee","price":50,"unit":"per day"}]'::jsonb, 'Daily 6am–6pm', '', -0.15058, 35.20587, '', 'approved', true, 'admin', true, '2026-12-08T00:00:00.000Z') on conflict (id) do nothing;
insert into public.listing_references (id, listing_id, client_name, client_phone, work_done, verified) values ('f-023-ref-0', 'f-023', 'Wafula (sample)', '254700000298', 'Market stall fee', false) on conflict (id) do nothing;
insert into public.listings (id, type, name, category, sub_category, ward_id, sub_location, description, offerings, hours, phone, lat, lng, owner_name, status, verified, created_by, sample, created_at) values ('f-024', 'facility', 'Chemelil Market', 'utilities', 'Public markets', 'chemelil', 'Chemelil Town', 'Fresh produce and livestock market.', '[{"name":"Market stall fee","price":50,"unit":"per day"}]'::jsonb, 'Daily 6am–6pm', '', -0.08971, 35.13875, '', 'approved', true, 'admin', true, '2026-11-28T00:00:00.000Z') on conflict (id) do nothing;
insert into public.listing_references (id, listing_id, client_name, client_phone, work_done, verified) values ('f-024-ref-0', 'f-024', 'Achieng (sample)', '254700000299', 'Market stall fee', false) on conflict (id) do nothing;
insert into public.listings (id, type, name, category, sub_category, ward_id, sub_location, description, offerings, hours, phone, lat, lng, owner_name, status, verified, created_by, sample, created_at) values ('f-025', 'facility', 'Masogo Cattle Dip', 'utilities', 'Cattle dips', 'masogo-nyangoma', 'Masogo', 'Community cattle dip.', '[{"name":"Dipping","price":20,"unit":"per animal"}]'::jsonb, 'Tue & Fri 7am–12pm', '', -0.22582, 35.13659, '', 'approved', true, 'admin', true, '2026-12-05T00:00:00.000Z') on conflict (id) do nothing;
insert into public.listing_references (id, listing_id, client_name, client_phone, work_done, verified) values ('f-025-ref-0', 'f-025', 'Ouma (sample)', '254700000300', 'Dipping', false) on conflict (id) do nothing;
insert into public.listings (id, type, name, category, sub_category, ward_id, sub_location, description, offerings, hours, phone, lat, lng, owner_name, status, verified, created_by, sample, created_at) values ('f-026', 'facility', 'Koru Cattle Dip', 'utilities', 'Cattle dips', 'muhoroni-koru', 'Koru', 'Community cattle dip.', '[{"name":"Dipping","price":20,"unit":"per animal"}]'::jsonb, 'Wed & Sat 7am–12pm', '', -0.16224, 35.20195, '', 'approved', true, 'admin', true, '2026-11-03T00:00:00.000Z') on conflict (id) do nothing;
insert into public.listing_references (id, listing_id, client_name, client_phone, work_done, verified) values ('f-026-ref-0', 'f-026', 'Ouma (sample)', '254700000301', 'Dipping', false) on conflict (id) do nothing;
insert into public.listings (id, type, name, category, sub_category, ward_id, sub_location, description, offerings, hours, phone, lat, lng, owner_name, status, verified, created_by, sample, created_at) values ('f-027', 'facility', 'Muhoroni Public Service Desk (Huduma)', 'utilities', 'Huduma/public service desks', 'muhoroni-koru', 'Muhoroni Town', 'Help with ID, NHIF/SHA, NSSF, KRA and eCitizen services.', '[{"name":"ID replacement support","price":null,"unit":""},{"name":"SHA registration","price":null,"unit":""},{"name":"KRA services","price":null,"unit":""},{"name":"Good conduct applications","price":null,"unit":""}]'::jsonb, 'Mon–Fri 8am–5pm', '', -0.16312, 35.19021, '', 'approved', true, 'admin', true, '2026-11-04T00:00:00.000Z') on conflict (id) do nothing;
insert into public.listings (id, type, name, category, sub_category, ward_id, sub_location, description, offerings, hours, phone, lat, lng, owner_name, status, verified, created_by, sample, created_at) values ('f-028', 'facility', 'Kenya Power Muhoroni Sub-Office', 'utilities', 'Kenya Power offices', 'muhoroni-koru', 'Muhoroni Town', 'New connections, token issues and outage reports.', '[{"name":"New connection application","price":null,"unit":""},{"name":"Token problems","price":null,"unit":""},{"name":"Report outage","price":null,"unit":""}]'::jsonb, 'Mon–Fri 8am–5pm', '', -0.14788, 35.18873, '', 'approved', true, 'admin', true, '2026-11-27T00:00:00.000Z') on conflict (id) do nothing;
insert into public.listing_references (id, listing_id, client_name, client_phone, work_done, verified) values ('f-028-ref-0', 'f-028', 'Wafula (sample)', '254700000302', 'New connection application', false) on conflict (id) do nothing;
insert into public.reviews (id, listing_id, resident_id, resident_name, rating, service, text, status, moderated, sample, created_at) values ('r-1', 'b-001', null, 'Wanjiru (sample)', 3, 'DAP fertiliser 50kg', 'Reliable. Have used them for two seasons now.', 'published', true, true, '2026-12-05T00:00:00.000Z') on conflict (id) do nothing;
insert into public.reviews (id, listing_id, resident_id, resident_name, rating, service, text, status, moderated, sample, created_at) values ('r-2', 'b-001', null, 'Nekesa (sample)', 4, 'DAP fertiliser 50kg', 'Excellent! Recommended to my neighbours.', 'published', true, true, '2026-11-13T00:00:00.000Z') on conflict (id) do nothing;
insert into public.reviews (id, listing_id, resident_id, resident_name, rating, service, text, status, moderated, sample, created_at) values ('r-3', 'b-001', null, 'Chebet (sample)', 3, 'Dairy meal 70kg', 'Good service and fair prices. Will come back.', 'published', false, true, '2026-11-24T00:00:00.000Z') on conflict (id) do nothing;
insert into public.reviews (id, listing_id, resident_id, resident_name, rating, service, text, status, moderated, sample, created_at) values ('r-4', 'b-003', null, 'Awino (sample)', 5, 'Harrowing', 'Friendly staff, a bit slow on market days.', 'published', true, true, '2026-11-28T00:00:00.000Z') on conflict (id) do nothing;
insert into public.reviews (id, listing_id, resident_id, resident_name, rating, service, text, status, moderated, sample, created_at) values ('r-5', 'b-004', null, 'Mwangi (sample)', 4, 'Cane haulage', 'Average service, could improve communication.', 'published', true, true, '2026-11-16T00:00:00.000Z') on conflict (id) do nothing;
insert into public.reviews (id, listing_id, resident_id, resident_name, rating, service, text, status, moderated, sample, created_at) values ('r-6', 'b-004', null, 'Kiprono (sample)', 4, 'Cane haulage', 'Very helpful, explained everything clearly.', 'published', true, true, '2026-11-10T00:00:00.000Z') on conflict (id) do nothing;
insert into public.reviews (id, listing_id, resident_id, resident_name, rating, service, text, status, moderated, sample, created_at) values ('r-7', 'b-005', null, 'Nekesa (sample)', 3, 'Grading', 'Good service and fair prices. Will come back.', 'published', false, true, '2026-11-12T00:00:00.000Z') on conflict (id) do nothing;
insert into public.reviews (id, listing_id, resident_id, resident_name, rating, service, text, status, moderated, sample, created_at) values ('r-8', 'b-005', null, 'Adhiambo (sample)', 3, 'Milling', 'Excellent! Recommended to my neighbours.', 'published', false, true, '2026-11-15T00:00:00.000Z') on conflict (id) do nothing;
insert into public.reviews (id, listing_id, resident_id, resident_name, rating, service, text, status, moderated, sample, created_at) values ('r-9', 'b-007', null, 'Adhiambo (sample)', 3, 'Artificial insemination', 'Price was okay but I had to wait long.', 'published', true, true, '2026-11-26T00:00:00.000Z') on conflict (id) do nothing;
insert into public.reviews (id, listing_id, resident_id, resident_name, rating, service, text, status, moderated, sample, created_at) values ('r-10', 'b-008', null, 'Ouma (sample)', 4, 'Maize shelling', 'Friendly staff, a bit slow on market days.', 'published', false, true, '2026-11-16T00:00:00.000Z') on conflict (id) do nothing;
insert into public.reviews (id, listing_id, resident_id, resident_name, rating, service, text, status, moderated, sample, created_at) values ('r-11', 'b-009', null, 'Kiprono (sample)', 3, 'Rice 2kg', 'Average service, could improve communication.', 'published', true, true, '2026-12-01T00:00:00.000Z') on conflict (id) do nothing;
insert into public.reviews (id, listing_id, resident_id, resident_name, rating, service, text, status, moderated, sample, created_at) values ('r-12', 'b-009', null, 'Achieng (sample)', 3, 'Unga 2kg', 'Average service, could improve communication.', 'published', false, true, '2026-12-07T00:00:00.000Z') on conflict (id) do nothing;
insert into public.reviews (id, listing_id, resident_id, resident_name, rating, service, text, status, moderated, sample, created_at) values ('r-13', 'b-010', null, 'Adhiambo (sample)', 3, 'Bread 400g', 'Friendly staff, a bit slow on market days.', 'published', false, true, '2026-12-09T00:00:00.000Z') on conflict (id) do nothing;
insert into public.reviews (id, listing_id, resident_id, resident_name, rating, service, text, status, moderated, sample, created_at) values ('r-14', 'b-010', null, 'Wanjiru (sample)', 4, 'Unga 2kg', 'Excellent! Recommended to my neighbours.', 'published', true, true, '2026-11-25T00:00:00.000Z') on conflict (id) do nothing;
insert into public.reviews (id, listing_id, resident_id, resident_name, rating, service, text, status, moderated, sample, created_at) values ('r-15', 'b-010', null, 'Awino (sample)', 5, 'Unga 2kg', 'Average service, could improve communication.', 'published', true, true, '2026-11-18T00:00:00.000Z') on conflict (id) do nothing;
insert into public.reviews (id, listing_id, resident_id, resident_name, rating, service, text, status, moderated, sample, created_at) values ('r-16', 'b-011', null, 'Mwangi (sample)', 3, 'Nails 1kg', 'Average service, could improve communication.', 'published', true, true, '2026-12-09T00:00:00.000Z') on conflict (id) do nothing;
insert into public.reviews (id, listing_id, resident_id, resident_name, rating, service, text, status, moderated, sample, created_at) values ('r-17', 'b-011', null, 'Adhiambo (sample)', 3, 'Cement 50kg', 'Friendly staff, a bit slow on market days.', 'published', false, true, '2026-12-08T00:00:00.000Z') on conflict (id) do nothing;
insert into public.reviews (id, listing_id, resident_id, resident_name, rating, service, text, status, moderated, sample, created_at) values ('r-18', 'b-011', null, 'Achieng (sample)', 4, 'Nails 1kg', 'Good service and fair prices. Will come back.', 'published', true, true, '2026-11-17T00:00:00.000Z') on conflict (id) do nothing;
insert into public.reviews (id, listing_id, resident_id, resident_name, rating, service, text, status, moderated, sample, created_at) values ('r-19', 'b-012', null, 'Atieno (sample)', 4, 'Wheelbarrow', 'Good service and fair prices. Will come back.', 'published', true, true, '2026-11-22T00:00:00.000Z') on conflict (id) do nothing;
insert into public.reviews (id, listing_id, resident_id, resident_name, rating, service, text, status, moderated, sample, created_at) values ('r-20', 'b-012', null, 'Wanjiru (sample)', 5, 'Cement 50kg', 'Reliable. Have used them for two seasons now.', 'published', false, true, '2026-11-27T00:00:00.000Z') on conflict (id) do nothing;
insert into public.reviews (id, listing_id, resident_id, resident_name, rating, service, text, status, moderated, sample, created_at) values ('r-21', 'b-012', null, 'Atieno (sample)', 5, 'Cement 50kg', 'Good service and fair prices. Will come back.', 'published', false, true, '2026-11-21T00:00:00.000Z') on conflict (id) do nothing;
insert into public.reviews (id, listing_id, resident_id, resident_name, rating, service, text, status, moderated, sample, created_at) values ('r-22', 'b-013', null, 'Ouma (sample)', 5, 'School uniform set', 'Very helpful, explained everything clearly.', 'published', false, true, '2026-11-18T00:00:00.000Z') on conflict (id) do nothing;
insert into public.reviews (id, listing_id, resident_id, resident_name, rating, service, text, status, moderated, sample, created_at) values ('r-23', 'b-013', null, 'Okoth (sample)', 3, 'Dress tailoring', 'They were on time and the work was neat.', 'published', false, true, '2026-11-29T00:00:00.000Z') on conflict (id) do nothing;
insert into public.reviews (id, listing_id, resident_id, resident_name, rating, service, text, status, moderated, sample, created_at) values ('r-24', 'b-014', null, 'Okoth (sample)', 5, 'Shoes', 'Excellent! Recommended to my neighbours.', 'published', true, true, '2026-11-10T00:00:00.000Z') on conflict (id) do nothing;
insert into public.reviews (id, listing_id, resident_id, resident_name, rating, service, text, status, moderated, sample, created_at) values ('r-25', 'b-016', null, 'Nekesa (sample)', 5, 'Sugar 50kg bale', 'They were on time and the work was neat.', 'published', false, true, '2026-11-22T00:00:00.000Z') on conflict (id) do nothing;
insert into public.reviews (id, listing_id, resident_id, resident_name, rating, service, text, status, moderated, sample, created_at) values ('r-26', 'b-017', null, 'Otieno (sample)', 3, 'To Koru', 'Good service and fair prices. Will come back.', 'published', false, true, '2026-12-04T00:00:00.000Z') on conflict (id) do nothing;
insert into public.reviews (id, listing_id, resident_id, resident_name, rating, service, text, status, moderated, sample, created_at) values ('r-27', 'b-018', null, 'Wanjiru (sample)', 5, 'To Muhoroni', 'Very helpful, explained everything clearly.', 'published', true, true, '2026-12-08T00:00:00.000Z') on conflict (id) do nothing;
insert into public.reviews (id, listing_id, resident_id, resident_name, rating, service, text, status, moderated, sample, created_at) values ('r-28', 'b-018', null, 'Adhiambo (sample)', 5, 'Town trip', 'Average service, could improve communication.', 'published', true, true, '2026-11-10T00:00:00.000Z') on conflict (id) do nothing;
insert into public.reviews (id, listing_id, resident_id, resident_name, rating, service, text, status, moderated, sample, created_at) values ('r-29', 'b-018', null, 'Atieno (sample)', 3, 'To Miwani', 'Friendly staff, a bit slow on market days.', 'published', false, true, '2026-11-18T00:00:00.000Z') on conflict (id) do nothing;
insert into public.reviews (id, listing_id, resident_id, resident_name, rating, service, text, status, moderated, sample, created_at) values ('r-30', 'b-019', null, 'Ouma (sample)', 4, 'Muhoroni–Kericho', 'Very helpful, explained everything clearly.', 'published', true, true, '2026-12-09T00:00:00.000Z') on conflict (id) do nothing;
insert into public.reviews (id, listing_id, resident_id, resident_name, rating, service, text, status, moderated, sample, created_at) values ('r-31', 'b-019', null, 'Chebet (sample)', 5, 'Muhoroni–Kisumu', 'Very helpful, explained everything clearly.', 'published', true, true, '2026-11-12T00:00:00.000Z') on conflict (id) do nothing;
insert into public.reviews (id, listing_id, resident_id, resident_name, rating, service, text, status, moderated, sample, created_at) values ('r-32', 'b-019', null, 'Akinyi (sample)', 4, 'Parcel', 'Excellent! Recommended to my neighbours.', 'published', true, true, '2026-11-21T00:00:00.000Z') on conflict (id) do nothing;
insert into public.reviews (id, listing_id, resident_id, resident_name, rating, service, text, status, moderated, sample, created_at) values ('r-33', 'b-019', null, 'Otieno (sample)', 5, 'Parcel', 'Excellent! Recommended to my neighbours.', 'published', true, true, '2026-11-26T00:00:00.000Z') on conflict (id) do nothing;
insert into public.reviews (id, listing_id, resident_id, resident_name, rating, service, text, status, moderated, sample, created_at) values ('r-34', 'b-020', null, 'Chebet (sample)', 5, 'Miwani–Ahero', 'Average service, could improve communication.', 'published', false, true, '2026-11-15T00:00:00.000Z') on conflict (id) do nothing;
insert into public.reviews (id, listing_id, resident_id, resident_name, rating, service, text, status, moderated, sample, created_at) values ('r-35', 'b-020', null, 'Chebet (sample)', 4, 'Miwani–Kisumu', 'Excellent! Recommended to my neighbours.', 'published', true, true, '2026-11-25T00:00:00.000Z') on conflict (id) do nothing;
insert into public.reviews (id, listing_id, resident_id, resident_name, rating, service, text, status, moderated, sample, created_at) values ('r-36', 'b-020', null, 'Onyango (sample)', 4, 'Miwani–Ahero', 'Reliable. Have used them for two seasons now.', 'published', true, true, '2026-11-11T00:00:00.000Z') on conflict (id) do nothing;
insert into public.reviews (id, listing_id, resident_id, resident_name, rating, service, text, status, moderated, sample, created_at) values ('r-37', 'b-020', null, 'Otieno (sample)', 5, 'Miwani–Ahero', 'Excellent! Recommended to my neighbours.', 'published', true, true, '2026-12-04T00:00:00.000Z') on conflict (id) do nothing;
insert into public.reviews (id, listing_id, resident_id, resident_name, rating, service, text, status, moderated, sample, created_at) values ('r-38', 'b-020', null, 'Odhiambo (sample)', 4, 'Miwani–Kisumu', 'They were on time and the work was neat.', 'published', false, true, '2026-11-20T00:00:00.000Z') on conflict (id) do nothing;
insert into public.reviews (id, listing_id, resident_id, resident_name, rating, service, text, status, moderated, sample, created_at) values ('r-39', 'b-021', null, 'Akinyi (sample)', 3, 'House move', 'They were on time and the work was neat.', 'published', true, true, '2026-11-17T00:00:00.000Z') on conflict (id) do nothing;
insert into public.reviews (id, listing_id, resident_id, resident_name, rating, service, text, status, moderated, sample, created_at) values ('r-40', 'b-022', null, 'Akinyi (sample)', 5, 'Puncture repair', 'They were on time and the work was neat.', 'published', false, true, '2026-11-27T00:00:00.000Z') on conflict (id) do nothing;
insert into public.reviews (id, listing_id, resident_id, resident_name, rating, service, text, status, moderated, sample, created_at) values ('r-41', 'b-022', null, 'Kiprono (sample)', 4, 'Motorbike service', 'Reliable. Have used them for two seasons now.', 'published', true, true, '2026-11-16T00:00:00.000Z') on conflict (id) do nothing;
insert into public.reviews (id, listing_id, resident_id, resident_name, rating, service, text, status, moderated, sample, created_at) values ('r-42', 'b-022', null, 'Ouma (sample)', 4, 'Car service', 'They were on time and the work was neat.', 'published', true, true, '2026-12-07T00:00:00.000Z') on conflict (id) do nothing;
insert into public.reviews (id, listing_id, resident_id, resident_name, rating, service, text, status, moderated, sample, created_at) values ('r-43', 'b-022', null, 'Kiprono (sample)', 3, 'Puncture repair', 'Friendly staff, a bit slow on market days.', 'published', true, true, '2026-11-11T00:00:00.000Z') on conflict (id) do nothing;
insert into public.reviews (id, listing_id, resident_id, resident_name, rating, service, text, status, moderated, sample, created_at) values ('r-44', 'b-023', null, 'Akinyi (sample)', 4, 'Diagnostics', 'They were on time and the work was neat.', 'published', false, true, '2026-11-25T00:00:00.000Z') on conflict (id) do nothing;
insert into public.reviews (id, listing_id, resident_id, resident_name, rating, service, text, status, moderated, sample, created_at) values ('r-45', 'b-023', null, 'Chebet (sample)', 4, 'Tractor service', 'Average service, could improve communication.', 'published', true, true, '2026-11-17T00:00:00.000Z') on conflict (id) do nothing;
insert into public.reviews (id, listing_id, resident_id, resident_name, rating, service, text, status, moderated, sample, created_at) values ('r-46', 'b-023', null, 'Adhiambo (sample)', 3, 'Diagnostics', 'Price was okay but I had to wait long.', 'published', false, true, '2026-11-16T00:00:00.000Z') on conflict (id) do nothing;
insert into public.reviews (id, listing_id, resident_id, resident_name, rating, service, text, status, moderated, sample, created_at) values ('r-47', 'b-023', null, 'Atieno (sample)', 3, 'Diagnostics', 'Excellent! Recommended to my neighbours.', 'published', true, true, '2026-12-03T00:00:00.000Z') on conflict (id) do nothing;
insert into public.reviews (id, listing_id, resident_id, resident_name, rating, service, text, status, moderated, sample, created_at) values ('r-48', 'b-023', null, 'Akinyi (sample)', 3, 'Brake repair', 'Good service and fair prices. Will come back.', 'published', true, true, '2026-12-04T00:00:00.000Z') on conflict (id) do nothing;
insert into public.reviews (id, listing_id, resident_id, resident_name, rating, service, text, status, moderated, sample, created_at) values ('r-49', 'b-025', null, 'Chebet (sample)', 4, 'Lunch', 'Friendly staff, a bit slow on market days.', 'published', false, true, '2026-11-16T00:00:00.000Z') on conflict (id) do nothing;
insert into public.reviews (id, listing_id, resident_id, resident_name, rating, service, text, status, moderated, sample, created_at) values ('r-50', 'b-025', null, 'Okoth (sample)', 4, 'Room + breakfast', 'Excellent! Recommended to my neighbours.', 'published', true, true, '2026-11-16T00:00:00.000Z') on conflict (id) do nothing;
insert into public.reviews (id, listing_id, resident_id, resident_name, rating, service, text, status, moderated, sample, created_at) values ('r-51', 'b-026', null, 'Nekesa (sample)', 3, 'Chicken & chapati', 'Friendly staff, a bit slow on market days.', 'published', false, true, '2026-11-24T00:00:00.000Z') on conflict (id) do nothing;
insert into public.reviews (id, listing_id, resident_id, resident_name, rating, service, text, status, moderated, sample, created_at) values ('r-52', 'b-026', null, 'Chebet (sample)', 4, 'Chicken & chapati', 'Good service and fair prices. Will come back.', 'published', true, true, '2026-12-01T00:00:00.000Z') on conflict (id) do nothing;
insert into public.reviews (id, listing_id, resident_id, resident_name, rating, service, text, status, moderated, sample, created_at) values ('r-53', 'b-026', null, 'Chebet (sample)', 4, 'Fish & ugali', 'Average service, could improve communication.', 'published', true, true, '2026-12-02T00:00:00.000Z') on conflict (id) do nothing;
insert into public.reviews (id, listing_id, resident_id, resident_name, rating, service, text, status, moderated, sample, created_at) values ('r-54', 'b-026', null, 'Okoth (sample)', 3, 'Tea & mandazi', 'Friendly staff, a bit slow on market days.', 'published', false, true, '2026-11-13T00:00:00.000Z') on conflict (id) do nothing;
insert into public.reviews (id, listing_id, resident_id, resident_name, rating, service, text, status, moderated, sample, created_at) values ('r-55', 'b-026', null, 'Okoth (sample)', 3, 'Fish & ugali', 'They were on time and the work was neat.', 'published', false, true, '2026-12-09T00:00:00.000Z') on conflict (id) do nothing;
insert into public.reviews (id, listing_id, resident_id, resident_name, rating, service, text, status, moderated, sample, created_at) values ('r-56', 'b-027', null, 'Mwangi (sample)', 3, 'Chips', 'Good service and fair prices. Will come back.', 'published', true, true, '2026-11-18T00:00:00.000Z') on conflict (id) do nothing;
insert into public.reviews (id, listing_id, resident_id, resident_name, rating, service, text, status, moderated, sample, created_at) values ('r-57', 'b-027', null, 'Odhiambo (sample)', 5, 'Rice & beans', 'Price was okay but I had to wait long.', 'published', false, true, '2026-11-14T00:00:00.000Z') on conflict (id) do nothing;
insert into public.reviews (id, listing_id, resident_id, resident_name, rating, service, text, status, moderated, sample, created_at) values ('r-58', 'b-027', null, 'Kiprono (sample)', 3, 'Chips', 'Very helpful, explained everything clearly.', 'published', true, true, '2026-12-01T00:00:00.000Z') on conflict (id) do nothing;
insert into public.reviews (id, listing_id, resident_id, resident_name, rating, service, text, status, moderated, sample, created_at) values ('r-59', 'b-027', null, 'Kiprono (sample)', 3, 'Rice & beans', 'Excellent! Recommended to my neighbours.', 'published', false, true, '2026-11-29T00:00:00.000Z') on conflict (id) do nothing;
insert into public.reviews (id, listing_id, resident_id, resident_name, rating, service, text, status, moderated, sample, created_at) values ('r-60', 'b-028', null, 'Adhiambo (sample)', 4, 'Fresh juice', 'Very helpful, explained everything clearly.', 'published', true, true, '2026-11-13T00:00:00.000Z') on conflict (id) do nothing;
insert into public.reviews (id, listing_id, resident_id, resident_name, rating, service, text, status, moderated, sample, created_at) values ('r-61', 'b-028', null, 'Odhiambo (sample)', 4, 'Fresh juice', 'Price was okay but I had to wait long.', 'published', true, true, '2026-11-24T00:00:00.000Z') on conflict (id) do nothing;
insert into public.reviews (id, listing_id, resident_id, resident_name, rating, service, text, status, moderated, sample, created_at) values ('r-62', 'b-028', null, 'Otieno (sample)', 3, 'Fresh juice', 'Good service and fair prices. Will come back.', 'published', false, true, '2026-11-12T00:00:00.000Z') on conflict (id) do nothing;
insert into public.reviews (id, listing_id, resident_id, resident_name, rating, service, text, status, moderated, sample, created_at) values ('r-63', 'b-028', null, 'Okoth (sample)', 5, 'Pilau', 'Friendly staff, a bit slow on market days.', 'published', true, true, '2026-11-23T00:00:00.000Z') on conflict (id) do nothing;
insert into public.reviews (id, listing_id, resident_id, resident_name, rating, service, text, status, moderated, sample, created_at) values ('r-64', 'b-031', null, 'Chebet (sample)', 3, 'Leak repair', 'Excellent! Recommended to my neighbours.', 'published', false, true, '2026-12-01T00:00:00.000Z') on conflict (id) do nothing;
insert into public.reviews (id, listing_id, resident_id, resident_name, rating, service, text, status, moderated, sample, created_at) values ('r-65', 'b-031', null, 'Atieno (sample)', 4, 'Tank installation', 'Good service and fair prices. Will come back.', 'published', true, true, '2026-12-05T00:00:00.000Z') on conflict (id) do nothing;
insert into public.reviews (id, listing_id, resident_id, resident_name, rating, service, text, status, moderated, sample, created_at) values ('r-66', 'b-031', null, 'Onyango (sample)', 5, 'Leak repair', 'Price was okay but I had to wait long.', 'published', true, true, '2026-12-06T00:00:00.000Z') on conflict (id) do nothing;
insert into public.reviews (id, listing_id, resident_id, resident_name, rating, service, text, status, moderated, sample, created_at) values ('r-67', 'b-031', null, 'Odhiambo (sample)', 5, 'Toilet installation', 'Good service and fair prices. Will come back.', 'published', true, true, '2026-12-06T00:00:00.000Z') on conflict (id) do nothing;
insert into public.reviews (id, listing_id, resident_id, resident_name, rating, service, text, status, moderated, sample, created_at) values ('r-68', 'b-031', null, 'Wafula (sample)', 5, 'Leak repair', 'Price was okay but I had to wait long.', 'published', true, true, '2026-11-12T00:00:00.000Z') on conflict (id) do nothing;
insert into public.reviews (id, listing_id, resident_id, resident_name, rating, service, text, status, moderated, sample, created_at) values ('r-69', 'b-032', null, 'Wafula (sample)', 4, 'Pipe extension', 'Excellent! Recommended to my neighbours.', 'published', true, true, '2026-11-27T00:00:00.000Z') on conflict (id) do nothing;
insert into public.reviews (id, listing_id, resident_id, resident_name, rating, service, text, status, moderated, sample, created_at) values ('r-70', 'b-032', null, 'Akinyi (sample)', 3, 'Callout', 'Friendly staff, a bit slow on market days.', 'published', false, true, '2026-12-09T00:00:00.000Z') on conflict (id) do nothing;
insert into public.reviews (id, listing_id, resident_id, resident_name, rating, service, text, status, moderated, sample, created_at) values ('r-71', 'b-032', null, 'Akinyi (sample)', 4, 'Pipe extension', 'Very helpful, explained everything clearly.', 'published', false, true, '2026-11-29T00:00:00.000Z') on conflict (id) do nothing;
insert into public.reviews (id, listing_id, resident_id, resident_name, rating, service, text, status, moderated, sample, created_at) values ('r-72', 'b-033', null, 'Achieng (sample)', 4, 'House wiring (3 rooms)', 'Average service, could improve communication.', 'published', true, true, '2026-11-20T00:00:00.000Z') on conflict (id) do nothing;
insert into public.reviews (id, listing_id, resident_id, resident_name, rating, service, text, status, moderated, sample, created_at) values ('r-73', 'b-033', null, 'Ouma (sample)', 4, 'Socket installation', 'Price was okay but I had to wait long.', 'published', true, true, '2026-11-27T00:00:00.000Z') on conflict (id) do nothing;
insert into public.reviews (id, listing_id, resident_id, resident_name, rating, service, text, status, moderated, sample, created_at) values ('r-74', 'b-033', null, 'Adhiambo (sample)', 3, 'House wiring (3 rooms)', 'Average service, could improve communication.', 'published', true, true, '2026-11-25T00:00:00.000Z') on conflict (id) do nothing;
insert into public.reviews (id, listing_id, resident_id, resident_name, rating, service, text, status, moderated, sample, created_at) values ('r-75', 'b-034', null, 'Kiprono (sample)', 4, 'Walling', 'Good service and fair prices. Will come back.', 'published', false, true, '2026-12-06T00:00:00.000Z') on conflict (id) do nothing;
insert into public.reviews (id, listing_id, resident_id, resident_name, rating, service, text, status, moderated, sample, created_at) values ('r-76', 'b-034', null, 'Nekesa (sample)', 4, 'Walling', 'Very helpful, explained everything clearly.', 'published', false, true, '2026-11-28T00:00:00.000Z') on conflict (id) do nothing;
insert into public.reviews (id, listing_id, resident_id, resident_name, rating, service, text, status, moderated, sample, created_at) values ('r-77', 'b-034', null, 'Ouma (sample)', 4, 'Foundation (per room)', 'Average service, could improve communication.', 'published', true, true, '2026-11-18T00:00:00.000Z') on conflict (id) do nothing;
insert into public.reviews (id, listing_id, resident_id, resident_name, rating, service, text, status, moderated, sample, created_at) values ('r-78', 'b-035', null, 'Mwangi (sample)', 4, 'Window grill', 'Price was okay but I had to wait long.', 'published', true, true, '2026-12-07T00:00:00.000Z') on conflict (id) do nothing;
insert into public.reviews (id, listing_id, resident_id, resident_name, rating, service, text, status, moderated, sample, created_at) values ('r-79', 'b-036', null, 'Onyango (sample)', 3, 'Installation', 'Good service and fair prices. Will come back.', 'published', true, true, '2026-12-07T00:00:00.000Z') on conflict (id) do nothing;
insert into public.reviews (id, listing_id, resident_id, resident_name, rating, service, text, status, moderated, sample, created_at) values ('r-80', 'b-036', null, 'Mwangi (sample)', 4, 'Battery check', 'Very helpful, explained everything clearly.', 'published', true, true, '2026-12-08T00:00:00.000Z') on conflict (id) do nothing;
insert into public.reviews (id, listing_id, resident_id, resident_name, rating, service, text, status, moderated, sample, created_at) values ('r-81', 'b-036', null, 'Atieno (sample)', 5, 'Battery check', 'Very helpful, explained everything clearly.', 'published', true, true, '2026-11-13T00:00:00.000Z') on conflict (id) do nothing;
insert into public.reviews (id, listing_id, resident_id, resident_name, rating, service, text, status, moderated, sample, created_at) values ('r-82', 'b-036', null, 'Wafula (sample)', 3, 'Solar home kit', 'Excellent! Recommended to my neighbours.', 'published', false, true, '2026-12-09T00:00:00.000Z') on conflict (id) do nothing;
insert into public.reviews (id, listing_id, resident_id, resident_name, rating, service, text, status, moderated, sample, created_at) values ('r-83', 'b-037', null, 'Kiprono (sample)', 4, 'Lighting kit', 'They were on time and the work was neat.', 'published', true, true, '2026-11-30T00:00:00.000Z') on conflict (id) do nothing;
insert into public.reviews (id, listing_id, resident_id, resident_name, rating, service, text, status, moderated, sample, created_at) values ('r-84', 'b-037', null, 'Akinyi (sample)', 4, 'Lighting kit', 'Reliable. Have used them for two seasons now.', 'published', true, true, '2026-11-23T00:00:00.000Z') on conflict (id) do nothing;
insert into public.reviews (id, listing_id, resident_id, resident_name, rating, service, text, status, moderated, sample, created_at) values ('r-85', 'b-037', null, 'Wafula (sample)', 4, 'Solar pump install', 'Very helpful, explained everything clearly.', 'published', true, true, '2026-11-10T00:00:00.000Z') on conflict (id) do nothing;
insert into public.reviews (id, listing_id, resident_id, resident_name, rating, service, text, status, moderated, sample, created_at) values ('r-86', 'b-037', null, 'Chebet (sample)', 4, 'Solar pump install', 'Reliable. Have used them for two seasons now.', 'published', true, true, '2026-12-04T00:00:00.000Z') on conflict (id) do nothing;
insert into public.reviews (id, listing_id, resident_id, resident_name, rating, service, text, status, moderated, sample, created_at) values ('r-87', 'b-038', null, 'Chebet (sample)', 4, 'Share capital minimum', 'Price was okay but I had to wait long.', 'published', true, true, '2026-12-01T00:00:00.000Z') on conflict (id) do nothing;
insert into public.reviews (id, listing_id, resident_id, resident_name, rating, service, text, status, moderated, sample, created_at) values ('r-88', 'b-038', null, 'Onyango (sample)', 3, 'Loan processing', 'Friendly staff, a bit slow on market days.', 'published', true, true, '2026-11-18T00:00:00.000Z') on conflict (id) do nothing;
insert into public.reviews (id, listing_id, resident_id, resident_name, rating, service, text, status, moderated, sample, created_at) values ('r-89', 'b-038', null, 'Odhiambo (sample)', 4, 'Share capital minimum', 'They were on time and the work was neat.', 'published', true, true, '2026-12-02T00:00:00.000Z') on conflict (id) do nothing;
insert into public.reviews (id, listing_id, resident_id, resident_name, rating, service, text, status, moderated, sample, created_at) values ('r-90', 'b-038', null, 'Onyango (sample)', 5, 'Membership fee', 'Price was okay but I had to wait long.', 'published', true, true, '2026-12-02T00:00:00.000Z') on conflict (id) do nothing;
insert into public.reviews (id, listing_id, resident_id, resident_name, rating, service, text, status, moderated, sample, created_at) values ('r-91', 'b-041', null, 'Mwangi (sample)', 4, 'Lamination', 'Reliable. Have used them for two seasons now.', 'published', false, true, '2026-11-21T00:00:00.000Z') on conflict (id) do nothing;
insert into public.reviews (id, listing_id, resident_id, resident_name, rating, service, text, status, moderated, sample, created_at) values ('r-92', 'b-042', null, 'Awino (sample)', 4, 'CV typing', 'Good service and fair prices. Will come back.', 'published', false, true, '2026-11-21T00:00:00.000Z') on conflict (id) do nothing;
insert into public.reviews (id, listing_id, resident_id, resident_name, rating, service, text, status, moderated, sample, created_at) values ('r-93', 'b-042', null, 'Awino (sample)', 5, 'CV typing', 'Reliable. Have used them for two seasons now.', 'published', true, true, '2026-12-04T00:00:00.000Z') on conflict (id) do nothing;
insert into public.reviews (id, listing_id, resident_id, resident_name, rating, service, text, status, moderated, sample, created_at) values ('r-94', 'b-043', null, 'Onyango (sample)', 3, 'Individual KRA return', 'Reliable. Have used them for two seasons now.', 'published', true, true, '2026-11-15T00:00:00.000Z') on conflict (id) do nothing;
insert into public.reviews (id, listing_id, resident_id, resident_name, rating, service, text, status, moderated, sample, created_at) values ('r-95', 'b-043', null, 'Wafula (sample)', 5, 'Individual KRA return', 'Friendly staff, a bit slow on market days.', 'published', true, true, '2026-11-23T00:00:00.000Z') on conflict (id) do nothing;
insert into public.reviews (id, listing_id, resident_id, resident_name, rating, service, text, status, moderated, sample, created_at) values ('r-96', 'b-043', null, 'Mwangi (sample)', 4, 'Business registration', 'Excellent! Recommended to my neighbours.', 'published', true, true, '2026-11-18T00:00:00.000Z') on conflict (id) do nothing;
insert into public.reviews (id, listing_id, resident_id, resident_name, rating, service, text, status, moderated, sample, created_at) values ('r-97', 'b-044', null, 'Odhiambo (sample)', 4, 'Consultation', 'Excellent! Recommended to my neighbours.', 'published', true, true, '2026-12-05T00:00:00.000Z') on conflict (id) do nothing;
insert into public.reviews (id, listing_id, resident_id, resident_name, rating, service, text, status, moderated, sample, created_at) values ('r-98', 'b-044', null, 'Atieno (sample)', 4, 'Consultation', 'Friendly staff, a bit slow on market days.', 'published', true, true, '2026-12-07T00:00:00.000Z') on conflict (id) do nothing;
insert into public.reviews (id, listing_id, resident_id, resident_name, rating, service, text, status, moderated, sample, created_at) values ('r-99', 'b-044', null, 'Atieno (sample)', 4, 'Full blood count', 'Friendly staff, a bit slow on market days.', 'published', false, true, '2026-11-20T00:00:00.000Z') on conflict (id) do nothing;
insert into public.reviews (id, listing_id, resident_id, resident_name, rating, service, text, status, moderated, sample, created_at) values ('r-100', 'b-044', null, 'Mwangi (sample)', 3, 'Consultation', 'Very helpful, explained everything clearly.', 'published', true, true, '2026-11-28T00:00:00.000Z') on conflict (id) do nothing;
insert into public.reviews (id, listing_id, resident_id, resident_name, rating, service, text, status, moderated, sample, created_at) values ('r-101', 'b-044', null, 'Otieno (sample)', 5, 'Full blood count', 'Price was okay but I had to wait long.', 'published', false, true, '2026-11-21T00:00:00.000Z') on conflict (id) do nothing;
insert into public.reviews (id, listing_id, resident_id, resident_name, rating, service, text, status, moderated, sample, created_at) values ('r-102', 'b-045', null, 'Wanjiru (sample)', 3, 'Consultation', 'Excellent! Recommended to my neighbours.', 'published', true, true, '2026-11-13T00:00:00.000Z') on conflict (id) do nothing;
insert into public.reviews (id, listing_id, resident_id, resident_name, rating, service, text, status, moderated, sample, created_at) values ('r-103', 'b-045', null, 'Akinyi (sample)', 3, 'Wound dressing', 'They were on time and the work was neat.', 'published', true, true, '2026-11-13T00:00:00.000Z') on conflict (id) do nothing;
insert into public.reviews (id, listing_id, resident_id, resident_name, rating, service, text, status, moderated, sample, created_at) values ('r-104', 'b-045', null, 'Nekesa (sample)', 4, 'Wound dressing', 'Very helpful, explained everything clearly.', 'published', true, true, '2026-11-15T00:00:00.000Z') on conflict (id) do nothing;
insert into public.reviews (id, listing_id, resident_id, resident_name, rating, service, text, status, moderated, sample, created_at) values ('r-105', 'b-046', null, 'Wafula (sample)', 5, 'Pain relief pack', 'Price was okay but I had to wait long.', 'published', true, true, '2026-11-15T00:00:00.000Z') on conflict (id) do nothing;
insert into public.reviews (id, listing_id, resident_id, resident_name, rating, service, text, status, moderated, sample, created_at) values ('r-106', 'b-046', null, 'Wanjiru (sample)', 4, 'Blood sugar test', 'They were on time and the work was neat.', 'published', true, true, '2026-11-23T00:00:00.000Z') on conflict (id) do nothing;
insert into public.reviews (id, listing_id, resident_id, resident_name, rating, service, text, status, moderated, sample, created_at) values ('r-107', 'b-046', null, 'Wafula (sample)', 4, 'Blood sugar test', 'Very helpful, explained everything clearly.', 'published', true, true, '2026-11-30T00:00:00.000Z') on conflict (id) do nothing;
insert into public.reviews (id, listing_id, resident_id, resident_name, rating, service, text, status, moderated, sample, created_at) values ('r-108', 'b-046', null, 'Kiprono (sample)', 3, 'Pain relief pack', 'Very helpful, explained everything clearly.', 'published', false, true, '2026-11-26T00:00:00.000Z') on conflict (id) do nothing;
insert into public.reviews (id, listing_id, resident_id, resident_name, rating, service, text, status, moderated, sample, created_at) values ('r-109', 'b-047', null, 'Kiprono (sample)', 5, 'BP check', 'Excellent! Recommended to my neighbours.', 'published', true, true, '2026-11-21T00:00:00.000Z') on conflict (id) do nothing;
insert into public.reviews (id, listing_id, resident_id, resident_name, rating, service, text, status, moderated, sample, created_at) values ('r-110', 'b-047', null, 'Wafula (sample)', 3, 'Pregnancy test', 'Reliable. Have used them for two seasons now.', 'published', true, true, '2026-12-04T00:00:00.000Z') on conflict (id) do nothing;
insert into public.reviews (id, listing_id, resident_id, resident_name, rating, service, text, status, moderated, sample, created_at) values ('r-111', 'b-047', null, 'Nekesa (sample)', 5, 'Pregnancy test', 'They were on time and the work was neat.', 'published', false, true, '2026-11-23T00:00:00.000Z') on conflict (id) do nothing;
insert into public.reviews (id, listing_id, resident_id, resident_name, rating, service, text, status, moderated, sample, created_at) values ('r-112', 'b-047', null, 'Wanjiru (sample)', 3, 'BP check', 'Very helpful, explained everything clearly.', 'published', true, true, '2026-11-25T00:00:00.000Z') on conflict (id) do nothing;
insert into public.reviews (id, listing_id, resident_id, resident_name, rating, service, text, status, moderated, sample, created_at) values ('r-113', 'b-047', null, 'Wafula (sample)', 3, 'BP check', 'Very helpful, explained everything clearly.', 'published', false, true, '2026-11-27T00:00:00.000Z') on conflict (id) do nothing;
insert into public.reviews (id, listing_id, resident_id, resident_name, rating, service, text, status, moderated, sample, created_at) values ('r-114', 'b-049', null, 'Wanjiru (sample)', 3, 'Kids haircut', 'They were on time and the work was neat.', 'published', false, true, '2026-11-30T00:00:00.000Z') on conflict (id) do nothing;
insert into public.reviews (id, listing_id, resident_id, resident_name, rating, service, text, status, moderated, sample, created_at) values ('r-115', 'b-049', null, 'Akinyi (sample)', 4, 'Kids haircut', 'Friendly staff, a bit slow on market days.', 'published', false, true, '2026-12-09T00:00:00.000Z') on conflict (id) do nothing;
insert into public.reviews (id, listing_id, resident_id, resident_name, rating, service, text, status, moderated, sample, created_at) values ('r-116', 'b-049', null, 'Achieng (sample)', 5, 'Kids haircut', 'Excellent! Recommended to my neighbours.', 'published', true, true, '2026-11-27T00:00:00.000Z') on conflict (id) do nothing;
insert into public.reviews (id, listing_id, resident_id, resident_name, rating, service, text, status, moderated, sample, created_at) values ('r-117', 'b-049', null, 'Achieng (sample)', 4, 'Haircut', 'Average service, could improve communication.', 'published', true, true, '2026-11-11T00:00:00.000Z') on conflict (id) do nothing;
insert into public.reviews (id, listing_id, resident_id, resident_name, rating, service, text, status, moderated, sample, created_at) values ('r-118', 'b-049', null, 'Akinyi (sample)', 4, 'Haircut', 'Friendly staff, a bit slow on market days.', 'published', true, true, '2026-11-14T00:00:00.000Z') on conflict (id) do nothing;
insert into public.reviews (id, listing_id, resident_id, resident_name, rating, service, text, status, moderated, sample, created_at) values ('r-119', 'f-002', null, 'Otieno (sample)', 5, 'County services', 'Very helpful, explained everything clearly.', 'published', true, true, '2026-11-17T00:00:00.000Z') on conflict (id) do nothing;
insert into public.reviews (id, listing_id, resident_id, resident_name, rating, service, text, status, moderated, sample, created_at) values ('r-120', 'f-002', null, 'Kiprono (sample)', 5, 'Development projects', 'Excellent! Recommended to my neighbours.', 'published', true, true, '2026-11-23T00:00:00.000Z') on conflict (id) do nothing;
insert into public.reviews (id, listing_id, resident_id, resident_name, rating, service, text, status, moderated, sample, created_at) values ('r-121', 'f-003', null, 'Okoth (sample)', 4, 'Introduction letters', 'Good service and fair prices. Will come back.', 'published', false, true, '2026-11-27T00:00:00.000Z') on conflict (id) do nothing;
insert into public.reviews (id, listing_id, resident_id, resident_name, rating, service, text, status, moderated, sample, created_at) values ('r-122', 'f-003', null, 'Wanjiru (sample)', 4, 'Introduction letters', 'Reliable. Have used them for two seasons now.', 'published', false, true, '2026-11-29T00:00:00.000Z') on conflict (id) do nothing;
insert into public.reviews (id, listing_id, resident_id, resident_name, rating, service, text, status, moderated, sample, created_at) values ('r-123', 'f-006', null, 'Atieno (sample)', 3, 'Ward development fund', 'Average service, could improve communication.', 'published', true, true, '2026-11-14T00:00:00.000Z') on conflict (id) do nothing;
insert into public.reviews (id, listing_id, resident_id, resident_name, rating, service, text, status, moderated, sample, created_at) values ('r-124', 'f-006', null, 'Atieno (sample)', 5, 'Ward development fund', 'Good service and fair prices. Will come back.', 'published', true, true, '2026-12-03T00:00:00.000Z') on conflict (id) do nothing;
insert into public.reviews (id, listing_id, resident_id, resident_name, rating, service, text, status, moderated, sample, created_at) values ('r-125', 'f-007', null, 'Otieno (sample)', 3, 'Pharmacy', 'Reliable. Have used them for two seasons now.', 'published', false, true, '2026-12-02T00:00:00.000Z') on conflict (id) do nothing;
insert into public.reviews (id, listing_id, resident_id, resident_name, rating, service, text, status, moderated, sample, created_at) values ('r-126', 'f-007', null, 'Awino (sample)', 3, 'Pharmacy', 'Reliable. Have used them for two seasons now.', 'published', true, true, '2026-12-03T00:00:00.000Z') on conflict (id) do nothing;
insert into public.reviews (id, listing_id, resident_id, resident_name, rating, service, text, status, moderated, sample, created_at) values ('r-127', 'f-011', null, 'Akinyi (sample)', 5, 'Outpatient', 'Good service and fair prices. Will come back.', 'published', false, true, '2026-11-18T00:00:00.000Z') on conflict (id) do nothing;
insert into public.reviews (id, listing_id, resident_id, resident_name, rating, service, text, status, moderated, sample, created_at) values ('r-128', 'f-012', null, 'Akinyi (sample)', 4, 'Grades 1–9', 'Average service, could improve communication.', 'published', false, true, '2026-11-25T00:00:00.000Z') on conflict (id) do nothing;
insert into public.reviews (id, listing_id, resident_id, resident_name, rating, service, text, status, moderated, sample, created_at) values ('r-129', 'f-013', null, 'Awino (sample)', 3, 'Grades 1–9', 'They were on time and the work was neat.', 'published', true, true, '2026-11-30T00:00:00.000Z') on conflict (id) do nothing;
insert into public.reviews (id, listing_id, resident_id, resident_name, rating, service, text, status, moderated, sample, created_at) values ('r-130', 'f-014', null, 'Achieng (sample)', 3, 'Senior school', 'Good service and fair prices. Will come back.', 'published', true, true, '2026-11-19T00:00:00.000Z') on conflict (id) do nothing;
insert into public.reviews (id, listing_id, resident_id, resident_name, rating, service, text, status, moderated, sample, created_at) values ('r-131', 'f-015', null, 'Ouma (sample)', 4, 'Boarding', 'Price was okay but I had to wait long.', 'published', true, true, '2026-12-01T00:00:00.000Z') on conflict (id) do nothing;
insert into public.reviews (id, listing_id, resident_id, resident_name, rating, service, text, status, moderated, sample, created_at) values ('r-132', 'f-015', null, 'Okoth (sample)', 4, 'Boarding', 'Average service, could improve communication.', 'published', false, true, '2026-11-12T00:00:00.000Z') on conflict (id) do nothing;
insert into public.reviews (id, listing_id, resident_id, resident_name, rating, service, text, status, moderated, sample, created_at) values ('r-133', 'f-016', null, 'Okoth (sample)', 4, 'ICT', 'Reliable. Have used them for two seasons now.', 'published', false, true, '2026-11-13T00:00:00.000Z') on conflict (id) do nothing;
insert into public.reviews (id, listing_id, resident_id, resident_name, rating, service, text, status, moderated, sample, created_at) values ('r-134', 'f-016', null, 'Akinyi (sample)', 4, 'ICT', 'Average service, could improve communication.', 'published', false, true, '2026-12-09T00:00:00.000Z') on conflict (id) do nothing;
insert into public.reviews (id, listing_id, resident_id, resident_name, rating, service, text, status, moderated, sample, created_at) values ('r-135', 'f-018', null, 'Mwangi (sample)', 4, 'Report a crime', 'Friendly staff, a bit slow on market days.', 'published', false, true, '2026-12-05T00:00:00.000Z') on conflict (id) do nothing;
insert into public.reviews (id, listing_id, resident_id, resident_name, rating, service, text, status, moderated, sample, created_at) values ('r-136', 'f-019', null, 'Onyango (sample)', 3, 'Report a crime', 'Average service, could improve communication.', 'published', true, true, '2026-11-29T00:00:00.000Z') on conflict (id) do nothing;
insert into public.reviews (id, listing_id, resident_id, resident_name, rating, service, text, status, moderated, sample, created_at) values ('r-137', 'f-021', null, 'Okoth (sample)', 4, 'Water 20L jerrican', 'They were on time and the work was neat.', 'published', true, true, '2026-11-27T00:00:00.000Z') on conflict (id) do nothing;
insert into public.reviews (id, listing_id, resident_id, resident_name, rating, service, text, status, moderated, sample, created_at) values ('r-138', 'f-021', null, 'Wafula (sample)', 5, 'Water 20L jerrican', 'Average service, could improve communication.', 'published', true, true, '2026-11-26T00:00:00.000Z') on conflict (id) do nothing;
insert into public.reviews (id, listing_id, resident_id, resident_name, rating, service, text, status, moderated, sample, created_at) values ('r-139', 'f-022', null, 'Achieng (sample)', 3, 'Water 20L jerrican', 'They were on time and the work was neat.', 'published', true, true, '2026-12-02T00:00:00.000Z') on conflict (id) do nothing;
insert into public.reviews (id, listing_id, resident_id, resident_name, rating, service, text, status, moderated, sample, created_at) values ('r-140', 'f-022', null, 'Mwangi (sample)', 4, 'Water 20L jerrican', 'They were on time and the work was neat.', 'published', false, true, '2026-11-11T00:00:00.000Z') on conflict (id) do nothing;
insert into public.reviews (id, listing_id, resident_id, resident_name, rating, service, text, status, moderated, sample, created_at) values ('r-141', 'f-023', null, 'Chebet (sample)', 3, 'Market stall fee', 'Friendly staff, a bit slow on market days.', 'published', true, true, '2026-11-23T00:00:00.000Z') on conflict (id) do nothing;
insert into public.reviews (id, listing_id, resident_id, resident_name, rating, service, text, status, moderated, sample, created_at) values ('r-142', 'f-023', null, 'Kiprono (sample)', 5, 'Market stall fee', 'Very helpful, explained everything clearly.', 'published', true, true, '2026-11-12T00:00:00.000Z') on conflict (id) do nothing;
insert into public.reviews (id, listing_id, resident_id, resident_name, rating, service, text, status, moderated, sample, created_at) values ('r-143', 'f-026', null, 'Akinyi (sample)', 3, 'Dipping', 'Reliable. Have used them for two seasons now.', 'published', false, true, '2026-11-19T00:00:00.000Z') on conflict (id) do nothing;
insert into public.reviews (id, listing_id, resident_id, resident_name, rating, service, text, status, moderated, sample, created_at) values ('r-144', 'f-027', null, 'Odhiambo (sample)', 3, 'KRA services', 'Price was okay but I had to wait long.', 'published', true, true, '2026-12-09T00:00:00.000Z') on conflict (id) do nothing;
insert into public.reviews (id, listing_id, resident_id, resident_name, rating, service, text, status, moderated, sample, created_at) values ('r-145', 'f-028', null, 'Okoth (sample)', 4, 'Report outage', 'Good service and fair prices. Will come back.', 'published', true, true, '2026-11-17T00:00:00.000Z') on conflict (id) do nothing;
insert into public.agents (id, code, name, phone, ward_ids, sample) values ('ag-test', 'AG-TEST01', 'Test Field Agent (sample)', '254700000999', array['miwani','ombeyi','masogo-nyangoma','chemelil','muhoroni-koru']::text[], true) on conflict (id) do nothing;
insert into public.credentials (role, account_id, pin_hash) values ('admin', 'admin', extensions.crypt('867487', extensions.gen_salt('bf'))) on conflict (role, account_id) do update set pin_hash = excluded.pin_hash, failed_attempts = 0, locked_until = null;
insert into public.credentials (role, account_id, pin_hash) values ('agent', 'ag-test', extensions.crypt('700354', extensions.gen_salt('bf'))) on conflict (role, account_id) do update set pin_hash = excluded.pin_hash, failed_attempts = 0, locked_until = null;
insert into public.credentials (role, account_id, pin_hash) values ('business', 'b-001', extensions.crypt('385342', extensions.gen_salt('bf'))) on conflict (role, account_id) do update set pin_hash = excluded.pin_hash, failed_attempts = 0, locked_until = null;
commit;
