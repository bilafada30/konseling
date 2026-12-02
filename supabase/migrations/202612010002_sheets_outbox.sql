begin;

create table public.sheets_outbox (
  pengajuan_id uuid primary key references public.pengajuan(id) on delete cascade,
  event_id uuid not null unique default gen_random_uuid(),
  payload jsonb not null,
  status text not null default 'pending' check (status in ('pending','processing','sent','failed')),
  attempts integer not null default 0,
  attempted_at timestamptz,
  sent_at timestamptz,
  last_error text,
  lease_id uuid,
  lease_until timestamptz,
  created_at timestamptz not null default now()
);
alter table public.sheets_outbox enable row level security;
revoke all on public.sheets_outbox from anon, authenticated;

create function public.enqueue_sheet_submission() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.sheets_outbox(pengajuan_id,payload) values (new.id,jsonb_build_object(
    'kode',new.kode,'created_at',new.created_at,'nama',new.nama,'brand',new.brand,
    'jabatan',new.jabatan,'topik',new.topik,'tanggal',new.tanggal,'waktu',new.waktu
  ));
  return new;
end; $$;
revoke all on function public.enqueue_sheet_submission() from public,anon,authenticated;
create trigger enqueue_new_sheet_submission after insert on public.pengajuan
for each row execute function public.enqueue_sheet_submission();

create function public.get_sheet_delivery(p_ids uuid[]) returns table (
  pengajuan_id uuid, status text, attempts integer, attempted_at timestamptz,
  sent_at timestamptz, last_error text, lease_until timestamptz
) language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_editor() then raise exception 'Forbidden' using errcode = '42501'; end if;
  return query select q.pengajuan_id,q.status,q.attempts,q.attempted_at,q.sent_at,q.last_error,q.lease_until
    from public.sheets_outbox q where q.pengajuan_id = any(p_ids);
end; $$;

create function public.claim_sheet_delivery(p_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare job public.sheets_outbox;
begin
  if auth.role() is distinct from 'service_role' then raise exception 'Forbidden' using errcode = '42501'; end if;
  update public.sheets_outbox q set status='processing',attempts=attempts+1,
    attempted_at=now(),last_error=null,lease_id=gen_random_uuid(),lease_until=now()+interval '60 seconds'
    where q.pengajuan_id=p_id and q.status <> 'sent'
      and (q.status <> 'processing' or q.lease_until <= now()) returning * into job;
  if found then return jsonb_build_object('state','claimed','event_id',job.event_id,'lease_id',job.lease_id,'payload',job.payload); end if;
  select * into job from public.sheets_outbox where pengajuan_id=p_id;
  return jsonb_build_object('state',case when not found then 'not_queued' when job.status='sent' then 'sent' else 'processing' end);
end; $$;

create function public.finish_sheet_delivery(p_id uuid,p_lease uuid,p_success boolean,p_error text default null) returns boolean
language plpgsql security definer set search_path = '' as $$
declare updated integer;
begin
  if auth.role() is distinct from 'service_role' then raise exception 'Forbidden' using errcode = '42501'; end if;
  update public.sheets_outbox set status=case when p_success then 'sent' else 'failed' end,
    sent_at=case when p_success then now() else null end,
    last_error=case when p_success then null else left(coalesce(p_error,'Pengiriman belum berhasil.'),200) end,
    lease_id=null,lease_until=null
    where pengajuan_id=p_id and lease_id=p_lease and status='processing';
  get diagnostics updated = row_count;
  return updated=1;
end; $$;

revoke all on function public.get_sheet_delivery(uuid[]),public.claim_sheet_delivery(uuid),public.finish_sheet_delivery(uuid,uuid,boolean,text) from public,anon,authenticated;
grant execute on function public.get_sheet_delivery(uuid[]) to authenticated;
grant execute on function public.claim_sheet_delivery(uuid),public.finish_sheet_delivery(uuid,uuid,boolean,text) to service_role;

commit;
