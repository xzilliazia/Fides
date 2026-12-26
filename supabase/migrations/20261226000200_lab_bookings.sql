-- Laboratory room reservations table and approval RPCs.
create table if not exists public.lab_bookings (
  id uuid primary key default gen_random_uuid(),
  lab_id text not null check (lab_id in ('lab-ab', 'lab-cd', 'lab-ef')),
  lab_label text not null check (btrim(lab_label) <> ''),
  booking_date date not null,
  start_time text not null,
  end_time text not null,
  purpose text not null check (btrim(purpose) <> ''),
  notes text,
  borrower_id uuid not null references auth.users(id) on delete restrict,
  borrower_email text,
  status text not null default 'pending'
    check (status in ('pending', 'approved', 'rejected', 'cancelled')),
  requested_at timestamptz not null default now(),
  decided_at timestamptz,
  decided_by uuid,
  constraint lab_bookings_time_order_check check (start_time < end_time)
);

create index if not exists lab_bookings_date_lab_idx
  on public.lab_bookings (booking_date, lab_id);

create index if not exists lab_bookings_borrower_requested_at_idx
  on public.lab_bookings (borrower_id, requested_at desc);

alter table public.lab_bookings enable row level security;

revoke all on public.lab_bookings from anon, authenticated;
grant select on public.lab_bookings to authenticated;

drop policy if exists "Users can view own, approved, or admin lab bookings" on public.lab_bookings;
create policy "Users can view own, approved, or admin lab bookings"
  on public.lab_bookings
  for select
  to authenticated
  using (
    borrower_id = (select auth.uid())
    or status = 'approved'
    or (select auth.jwt() -> 'app_metadata' ->> 'role') = 'admin'
  );

create or replace function public.request_lab_booking(
  p_lab_id text,
  p_lab_label text,
  p_booking_date date,
  p_start_time text,
  p_end_time text,
  p_purpose text,
  p_notes text default null
)
returns public.lab_bookings
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_user_id uuid := auth.uid();
  v_booking public.lab_bookings%rowtype;
begin
  if v_user_id is null then
    raise exception using message = 'Authentication required.', errcode = '42501';
  end if;

  if nullif(btrim(p_purpose), '') is null then
    raise exception using message = 'Booking purpose is required.', errcode = '22023';
  end if;

  if p_start_time >= p_end_time then
    raise exception using message = 'End time must be after start time.', errcode = '22023';
  end if;

  if exists (
    select 1
      from public.lab_bookings
      where lab_id = p_lab_id
        and booking_date = p_booking_date
        and status = 'approved'
        and start_time < p_end_time
        and end_time > p_start_time
  ) then
    raise exception using message = 'Selected lab time slot is already booked.', errcode = '23505';
  end if;

  insert into public.lab_bookings (
    lab_id,
    lab_label,
    booking_date,
    start_time,
    end_time,
    purpose,
    notes,
    borrower_id,
    borrower_email
  )
  values (
    p_lab_id,
    btrim(p_lab_label),
    p_booking_date,
    btrim(p_start_time),
    btrim(p_end_time),
    btrim(p_purpose),
    nullif(btrim(p_notes), ''),
    v_user_id,
    auth.jwt() ->> 'email'
  )
  returning * into v_booking;

  return v_booking;
end;
$$;

create or replace function public.decide_lab_booking(
  p_booking_id uuid,
  p_approve boolean
)
returns public.lab_bookings
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_booking public.lab_bookings%rowtype;
  v_now timestamptz := now();
begin
  if (auth.jwt() -> 'app_metadata' ->> 'role') is distinct from 'admin' then
    raise exception using message = 'Admin access required.', errcode = '42501';
  end if;

  if p_approve is null then
    raise exception using message = 'Approval decision is required.', errcode = '22023';
  end if;

  select *
    into v_booking
    from public.lab_bookings
    where id = p_booking_id and status = 'pending'
    for update;

  if not found then
    raise exception using message = 'Pending lab booking was not found.', errcode = 'P0002';
  end if;

  if v_booking.borrower_id = auth.uid() then
    raise exception using message = 'You cannot decide your own lab booking.', errcode = '42501';
  end if;

  if p_approve then
    if exists (
      select 1
        from public.lab_bookings
        where id <> v_booking.id
          and lab_id = v_booking.lab_id
          and booking_date = v_booking.booking_date
          and status = 'approved'
          and start_time < v_booking.end_time
          and end_time > v_booking.start_time
    ) then
      raise exception using message = 'Lab time slot conflicts with an approved booking.', errcode = '23505';
    end if;

    update public.lab_bookings
      set status = 'approved',
          decided_at = v_now,
          decided_by = auth.uid()
      where id = v_booking.id
      returning * into v_booking;
  else
    update public.lab_bookings
      set status = 'rejected',
          decided_at = v_now,
          decided_by = auth.uid()
      where id = v_booking.id
      returning * into v_booking;
  end if;

  return v_booking;
end;
$$;

revoke all on function public.request_lab_booking(text, text, date, text, text, text, text) from public, anon;
revoke all on function public.decide_lab_booking(uuid, boolean) from public, anon;
grant execute on function public.request_lab_booking(text, text, date, text, text, text, text) to authenticated;
grant execute on function public.decide_lab_booking(uuid, boolean) to authenticated;
