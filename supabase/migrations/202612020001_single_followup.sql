begin;

do $$
declare constraint_name text;
begin
  for constraint_name in
    select conname from pg_constraint
    where conrelid = 'public.sesi'::regclass and contype = 'c'
      and pg_get_constraintdef(oid) like '%"rujukDetail"%'
  loop
    execute format('alter table public.sesi drop constraint %I', constraint_name);
  end loop;
end $$;
alter table public.sesi add constraint "sesi_rujukDetail_check"
  check (length("rujukDetail") <= 500);

-- Existing sessions may contain multiple choices; retain that history.
alter table public.sesi add constraint sesi_single_followup_check
  check (cardinality(tl) = 1) not valid;

commit;
