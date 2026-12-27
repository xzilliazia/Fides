-- Equipment inventory table.
create table if not exists public.equipment (
  id uuid primary key default gen_random_uuid(),
  asset_code text not null unique check (asset_code = btrim(asset_code) and btrim(asset_code) <> ''),
  name text not null check (btrim(name) <> ''),
  category text,
  description text,
  image_url text check (image_url is null or image_url ~* '^https?://'),
  status text not null default 'available'
    check (status in ('available', 'on_loan', 'maintenance', 'retired')),
  created_at timestamptz not null default now()
);

alter table public.equipment
  add column if not exists image_url text
  check (image_url is null or image_url ~* '^https?://');

-- Equipment loan requests and lifecycle metadata.
create table if not exists public.equipment_loans (
  id uuid primary key default gen_random_uuid(),
  equipment_id uuid not null references public.equipment(id) on delete restrict,
  borrower_id uuid not null references auth.users(id) on delete restrict,
  borrower_email text,
  status text not null default 'pending'
    check (status in ('pending', 'approved', 'rejected', 'return_pending', 'return_rejected', 'returned')),
  purpose text,
  notes text,
  planned_return_at timestamptz,
  requested_at timestamptz not null default now(),
  decided_at timestamptz,
  decided_by uuid,
  due_at timestamptz,
  return_requested_at timestamptz,
  return_rejected_at timestamptz,
  returned_at timestamptz,
  returned_by uuid,
  constraint equipment_loans_status_metadata_check check (
    (status = 'pending' and decided_at is null and decided_by is null and due_at is null
      and return_requested_at is null and return_rejected_at is null and returned_at is null and returned_by is null)
    or (status = 'rejected' and decided_at is not null and decided_by is not null and due_at is null
      and return_requested_at is null and return_rejected_at is null and returned_at is null and returned_by is null)
    or (status = 'approved' and decided_at is not null and decided_by is not null and due_at is not null
      and returned_at is null and returned_by is null)
    or (status = 'return_pending' and decided_at is not null and decided_by is not null and due_at is not null
      and return_requested_at is not null and returned_at is null and returned_by is null)
    or (status = 'return_rejected' and decided_at is not null and decided_by is not null and due_at is not null
      and return_requested_at is not null and return_rejected_at is not null and returned_at is null and returned_by is null)
    or (status = 'returned' and decided_at is not null and decided_by is not null and due_at is not null
      and return_requested_at is not null and returned_at is not null and returned_by is not null)
  )
);

alter table public.equipment_loans
  add column if not exists purpose text,
  add column if not exists notes text,
  add column if not exists planned_return_at timestamptz;

create unique index if not exists equipment_loans_one_active_loan_per_equipment
  on public.equipment_loans (equipment_id)
  where status in ('approved', 'return_pending', 'return_rejected');

create unique index if not exists equipment_loans_one_active_request_per_borrower
  on public.equipment_loans (equipment_id, borrower_id)
  where status in ('pending', 'approved', 'return_pending', 'return_rejected');

create index if not exists equipment_loans_borrower_requested_at
  on public.equipment_loans (borrower_id, requested_at desc);

alter table public.equipment enable row level security;
alter table public.equipment_loans enable row level security;

revoke all on public.equipment from anon, authenticated;
revoke all on public.equipment_loans from anon, authenticated;
grant select, insert, update, delete on public.equipment to authenticated;
grant select on public.equipment_loans to authenticated;

drop policy if exists "Authenticated users can view equipment" on public.equipment;
create policy "Authenticated users can view equipment"
  on public.equipment
  for select
  to authenticated
  using (true);

drop policy if exists "Admin can manage equipment" on public.equipment;
create policy "Admin can manage equipment"
  on public.equipment
  for all
  to authenticated
  using ((select auth.jwt() -> 'app_metadata' ->> 'role') = 'admin')
  with check ((select auth.jwt() -> 'app_metadata' ->> 'role') = 'admin');

drop policy if exists "Borrowers and Admin can view loans" on public.equipment_loans;
create policy "Borrowers and Admin can view loans"
  on public.equipment_loans
  for select
  to authenticated
  using (
    borrower_id = (select auth.uid())
    or (select auth.jwt() -> 'app_metadata' ->> 'role') = 'admin'
  );

drop function if exists public.request_equipment_loan(text);
create or replace function public.request_equipment_loan(
  p_asset_code text,
  p_purpose text default null,
  p_notes text default null,
  p_planned_return_at timestamptz default null
)
returns public.equipment_loans
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_user_id uuid := auth.uid();
  v_equipment public.equipment%rowtype;
  v_loan public.equipment_loans%rowtype;
begin
  if v_user_id is null then
    raise exception using message = 'Authentication required.', errcode = '42501';
  end if;

  if nullif(btrim(p_asset_code), '') is null then
    raise exception using message = 'Equipment code is required.', errcode = '22023';
  end if;

  if p_planned_return_at is not null and p_planned_return_at > now() + interval '3 days' then
    raise exception using message = 'Planned return date cannot exceed 2 days.', errcode = '22023';
  end if;

  select *
    into v_equipment
    from public.equipment
    where asset_code = btrim(p_asset_code)
    for update;

  if not found then
    raise exception using message = 'Equipment code was not found.', errcode = 'P0002';
  end if;

  if v_equipment.status <> 'available' then
    raise exception using message = 'Equipment is not available.', errcode = 'P0001';
  end if;

  if exists (
    select 1
      from public.equipment_loans
      where equipment_id = v_equipment.id
        and borrower_id = v_user_id
        and status in ('pending', 'approved', 'return_pending', 'return_rejected')
  ) then
    raise exception using message = 'You already have an active request for this equipment.', errcode = '23505';
  end if;

  insert into public.equipment_loans (
    equipment_id,
    borrower_id,
    borrower_email,
    purpose,
    notes,
    planned_return_at
  )
  values (
    v_equipment.id,
    v_user_id,
    auth.jwt() ->> 'email',
    nullif(btrim(p_purpose), ''),
    nullif(btrim(p_notes), ''),
    p_planned_return_at
  )
  returning * into v_loan;

  return v_loan;
end;
$$;

create or replace function public.decide_equipment_loan(p_loan_id uuid, p_approve boolean)
returns public.equipment_loans
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_loan public.equipment_loans%rowtype;
  v_equipment public.equipment%rowtype;
  v_now timestamptz := now();
begin
  if (auth.jwt() -> 'app_metadata' ->> 'role') is distinct from 'admin' then
    raise exception using message = 'Admin access required.', errcode = '42501';
  end if;
  if p_approve is null then
    raise exception using message = 'Approval decision is required.', errcode = '22023';
  end if;

  select *
    into v_loan
    from public.equipment_loans
    where id = p_loan_id and status = 'pending'
    for update;

  if not found then
    raise exception using message = 'Pending loan request was not found.', errcode = 'P0002';
  end if;
  if v_loan.borrower_id = auth.uid() then
    raise exception using message = 'You cannot decide your own loan request.', errcode = '42501';
  end if;

  if p_approve then
    select *
      into v_equipment
      from public.equipment
      where id = v_loan.equipment_id
      for update;

    if v_equipment.status <> 'available' then
      raise exception using message = 'Equipment is no longer available.', errcode = 'P0001';
    end if;

    update public.equipment
      set status = 'on_loan'
      where id = v_equipment.id;

    update public.equipment_loans
      set status = 'approved',
          decided_at = v_now,
          decided_by = auth.uid(),
          due_at = coalesce(v_loan.planned_return_at, v_now + interval '2 days')
      where id = v_loan.id
      returning * into v_loan;
  else
    update public.equipment_loans
      set status = 'rejected',
          decided_at = v_now,
          decided_by = auth.uid()
      where id = v_loan.id
      returning * into v_loan;
  end if;

  return v_loan;
end;
$$;

create or replace function public.request_equipment_return(p_loan_id uuid)
returns public.equipment_loans
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_loan public.equipment_loans%rowtype;
begin
  if auth.uid() is null then
    raise exception using message = 'Authentication required.', errcode = '42501';
  end if;

  select *
    into v_loan
    from public.equipment_loans
    where id = p_loan_id
      and borrower_id = auth.uid()
      and status in ('approved', 'return_rejected')
    for update;

  if not found then
    raise exception using message = 'Active loan was not found.', errcode = 'P0002';
  end if;

  update public.equipment_loans
    set status = 'return_pending',
        return_requested_at = now()
    where id = v_loan.id
    returning * into v_loan;

  return v_loan;
end;
$$;

create or replace function public.decide_equipment_return(p_loan_id uuid, p_accept boolean)
returns public.equipment_loans
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_loan public.equipment_loans%rowtype;
  v_now timestamptz := now();
begin
  if (auth.jwt() -> 'app_metadata' ->> 'role') is distinct from 'admin' then
    raise exception using message = 'Admin access required.', errcode = '42501';
  end if;
  if p_accept is null then
    raise exception using message = 'Return decision is required.', errcode = '22023';
  end if;

  select *
    into v_loan
    from public.equipment_loans
    where id = p_loan_id and status = 'return_pending'
    for update;

  if not found then
    raise exception using message = 'Pending return was not found.', errcode = 'P0002';
  end if;
  if v_loan.borrower_id = auth.uid() then
    raise exception using message = 'You cannot decide your own return.', errcode = '42501';
  end if;

  if p_accept then
    update public.equipment
      set status = 'available'
      where id = v_loan.equipment_id and status = 'on_loan';

    if not found then
      -- Allow closing return_pending loans even if equipment was already archived or in maintenance.
      perform 1
        from public.equipment
        where id = v_loan.equipment_id
          and status in ('retired', 'maintenance', 'available');
      if not found then
        raise exception using message = 'Equipment loan state is inconsistent.', errcode = 'P0001';
      end if;
    end if;

    update public.equipment_loans
      set status = 'returned',
          returned_at = v_now,
          returned_by = auth.uid()
      where id = v_loan.id
      returning * into v_loan;
  else
    update public.equipment_loans
      set status = 'return_rejected',
          return_rejected_at = v_now
      where id = v_loan.id
      returning * into v_loan;
  end if;

  return v_loan;
end;
$$;

revoke all on function public.request_equipment_loan(text, text, text, timestamptz) from public, anon;
revoke all on function public.decide_equipment_loan(uuid, boolean) from public, anon;
revoke all on function public.request_equipment_return(uuid) from public, anon;
revoke all on function public.decide_equipment_return(uuid, boolean) from public, anon;
grant execute on function public.request_equipment_loan(text, text, text, timestamptz) to authenticated;
grant execute on function public.decide_equipment_loan(uuid, boolean) to authenticated;
grant execute on function public.request_equipment_return(uuid) to authenticated;
grant execute on function public.decide_equipment_return(uuid, boolean) to authenticated;
