-- Push token storage per authenticated device.
create table if not exists public.user_push_tokens (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  expo_push_token text not null check (btrim(expo_push_token) <> ''),
  platform text not null check (platform in ('android', 'ios', 'web')),
  updated_at timestamptz not null default now(),
  unique (user_id, expo_push_token)
);

alter table public.user_push_tokens enable row level security;

revoke all on public.user_push_tokens from anon, authenticated;
grant select, insert, update, delete on public.user_push_tokens to authenticated, service_role;

drop policy if exists "Users can manage their own push tokens" on public.user_push_tokens;
create policy "Users can manage their own push tokens"
  on public.user_push_tokens
  for all
  to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

-- Notification history table (app displays the latest 24 hours).
create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  type text not null check (btrim(type) <> ''),
  title text not null check (btrim(title) <> ''),
  body text not null check (btrim(body) <> ''),
  data jsonb not null default '{}'::jsonb,
  read_at timestamptz,
  push_sent_at timestamptz,
  created_at timestamptz not null default now()
);

alter table public.notifications
  add column if not exists push_sent_at timestamptz;

create index if not exists notifications_unsent_push_idx
  on public.notifications (created_at desc)
  where push_sent_at is null;

create index if not exists notifications_user_created_at_idx
  on public.notifications (user_id, created_at desc);

alter table public.notifications enable row level security;

revoke all on public.notifications from anon, authenticated;
grant select, update on public.notifications to authenticated;
grant select, insert, update, delete on public.notifications to service_role;

drop policy if exists "Users can view their own notifications" on public.notifications;
create policy "Users can view their own notifications"
  on public.notifications
  for select
  to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists "Users can mark their own notifications read" on public.notifications;
create policy "Users can mark their own notifications read"
  on public.notifications
  for update
  to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

-- Automatically enqueue notifications whenever loan status changes.
create or replace function public.enqueue_loan_status_notification()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_equipment_name text := 'Alat laboratorium';
begin
  select coalesce(nullif(btrim(name), ''), 'Alat laboratorium')
    into v_equipment_name
    from public.equipment
    where id = new.equipment_id;

  if tg_op = 'INSERT' and new.status = 'pending' then
    insert into public.notifications (user_id, type, title, body, data)
    select
      u.id,
      'loan_requested',
      'Pengajuan peminjaman baru',
      format('%s mengajukan peminjaman %s.', coalesce(new.borrower_email, 'Peminjam'), v_equipment_name),
      jsonb_build_object('screen', '/staff-requests', 'loanId', new.id, 'event', 'loan_requested')
    from auth.users u
    where u.raw_app_meta_data ->> 'role' = 'admin';
    return new;
  end if;

  if tg_op = 'UPDATE' and old.status is distinct from new.status then
    if new.status = 'return_pending' then
      insert into public.notifications (user_id, type, title, body, data)
      select
        u.id,
        'return_requested',
        'Pengajuan pengembalian baru',
        format('%s mengajukan pengembalian %s.', coalesce(new.borrower_email, 'Peminjam'), v_equipment_name),
        jsonb_build_object('screen', '/staff-requests', 'loanId', new.id, 'event', 'return_requested')
      from auth.users u
      where u.raw_app_meta_data ->> 'role' = 'admin';
    elsif new.status = 'approved' then
      insert into public.notifications (user_id, type, title, body, data)
      values (
        new.borrower_id,
        'loan_approved',
        'Peminjaman disetujui',
        format('Permintaan peminjaman %s telah disetujui Admin.', v_equipment_name),
        jsonb_build_object('screen', '/loans', 'loanId', new.id, 'event', 'loan_approved')
      );
    elsif new.status = 'rejected' then
      insert into public.notifications (user_id, type, title, body, data)
      values (
        new.borrower_id,
        'loan_rejected',
        'Peminjaman ditolak',
        format('Permintaan peminjaman %s ditolak Admin.', v_equipment_name),
        jsonb_build_object('screen', '/loans', 'loanId', new.id, 'event', 'loan_rejected')
      );
    elsif new.status = 'return_rejected' then
      insert into public.notifications (user_id, type, title, body, data)
      values (
        new.borrower_id,
        'return_rejected',
        'Pengembalian perlu dikonfirmasi ulang',
        format('Pengembalian %s ditolak Admin. Periksa kembali alat.', v_equipment_name),
        jsonb_build_object('screen', '/loans', 'loanId', new.id, 'event', 'return_rejected')
      );
    elsif new.status = 'returned' then
      insert into public.notifications (user_id, type, title, body, data)
      values (
        new.borrower_id,
        'loan_returned',
        'Pengembalian dikonfirmasi',
        format('Pengembalian %s telah diterima Admin.', v_equipment_name),
        jsonb_build_object('screen', '/loans', 'loanId', new.id, 'event', 'loan_returned')
      );
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists equipment_loans_notify_trigger on public.equipment_loans;
create trigger equipment_loans_notify_trigger
  after insert or update of status on public.equipment_loans
  for each row
  execute function public.enqueue_loan_status_notification();

-- Automatically enqueue notifications whenever lab booking status changes.
create or replace function public.enqueue_lab_booking_notification()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
begin
  if tg_op = 'INSERT' and new.status = 'pending' then
    insert into public.notifications (user_id, type, title, body, data)
    select
      u.id,
      'lab_requested',
      'Pengajuan ruang lab baru',
      format(
        '%s mengajukan %s (%s %s-%s).',
        coalesce(new.borrower_email, 'Peminjam'),
        new.lab_label,
        new.booking_date,
        new.start_time,
        new.end_time
      ),
      jsonb_build_object(
        'screen', '/staff-requests',
        'tab', 'lab',
        'bookingId', new.id,
        'event', 'lab_requested'
      )
    from auth.users u
    where u.raw_app_meta_data ->> 'role' = 'admin';
    return new;
  end if;

  if tg_op = 'UPDATE' and old.status is distinct from new.status then
    if new.status = 'approved' then
      insert into public.notifications (user_id, type, title, body, data)
      values (
        new.borrower_id,
        'lab_approved',
        'Peminjaman LAB disetujui',
        format(
          'Pengajuan %s (%s %s-%s) telah disetujui Admin.',
          new.lab_label,
          new.booking_date,
          new.start_time,
          new.end_time
        ),
        jsonb_build_object(
          'screen', '/loans',
          'tab', 'lab',
          'bookingId', new.id,
          'event', 'lab_approved'
        )
      );
    elsif new.status = 'rejected' then
      insert into public.notifications (user_id, type, title, body, data)
      values (
        new.borrower_id,
        'lab_rejected',
        'Peminjaman LAB ditolak',
        format(
          'Pengajuan %s (%s %s-%s) ditolak Admin.',
          new.lab_label,
          new.booking_date,
          new.start_time,
          new.end_time
        ),
        jsonb_build_object(
          'screen', '/loans',
          'tab', 'lab',
          'bookingId', new.id,
          'event', 'lab_rejected'
        )
      );
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists lab_bookings_notify_trigger on public.lab_bookings;
create trigger lab_bookings_notify_trigger
  after insert or update of status on public.lab_bookings
  for each row
  execute function public.enqueue_lab_booking_notification();
