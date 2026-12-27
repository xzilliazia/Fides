-- Enable Supabase Realtime postgres_changes broadcasts for all dynamic Fides tables.
-- Uses replica identity full so filtered UPDATE and DELETE events always include row identifiers.
do $$
declare
  v_table text;
  v_tables text[] := array[
    'equipment',
    'equipment_loans',
    'lab_bookings',
    'lab_documents',
    'notifications'
  ];
begin
  foreach v_table in array v_tables loop
    execute format('alter table public.%I replica identity full', v_table);

    if not exists (
      select 1
      from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = v_table
    ) then
      execute format('alter publication supabase_realtime add table public.%I', v_table);
    end if;
  end loop;
end;
$$;
