begin;
create table public.editors (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.editors enable row level security;
create policy "Editor can see own membership" on public.editors for select to authenticated using (user_id = auth.uid());
create function public.is_editor() returns boolean language sql stable security definer set search_path = '' as $$
  select exists(select 1 from public.editors where user_id = (select auth.uid()));
$$;
revoke all on function public.is_editor() from public, anon;
grant execute on function public.is_editor() to authenticated;
create sequence public.pengajuan_sequence;
create function public.next_code() returns text language sql volatile set search_path = '' as $$
  with n as (select nextval('public.pengajuan_sequence')::text as value)
  select 'HC-' || lpad(value, greatest(3, length(value)), '0') || to_char(now() at time zone 'Asia/Jakarta', 'MMYY') from n;
$$;
revoke all on function public.next_code() from public, anon, authenticated;
create table public.pengajuan (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null unique,
  kode text not null unique default public.next_code(),
  nama text not null check (length(trim(nama)) between 2 and 150),
  wa text not null default '' check (length(wa) <= 30),
  brand text not null check (brand in ('Selalu Teh','Selkop','tokokopidonat','Head Office')),
  jabatan text not null check (length(trim(jabatan)) between 1 and 100),
  topik text[] not null check (cardinality(topik) between 1 and 6 and topik <@ array['Kendala pekerjaan/beban kerja','Hubungan dengan atasan/rekan kerja','Motivasi dan semangat kerja','Masalah pribadi yang memengaruhi pekerjaan','Pengembangan karir','Lainnya']),
  ringkasan text not null default '' check (length(ringkasan) <= 1000),
  harapan text not null default '' check (length(harapan) <= 300),
  tanggal date,
  waktu text not null check (waktu in ('Pagi','Siang','Sore','Menyesuaikan jadwal shift/kerja')),
  status text not null default 'Baru' check (status in ('Baru','Dijadwalkan','Berjalan','Selesai','Dirujuk')),
  consent_at timestamptz,
  consent_version text,
  source text not null check (source in ('karyawan','editor')),
  created_at timestamptz not null default now(),
  check (source <> 'karyawan' or (consent_at is not null and consent_version is not null and tanggal is not null and length(trim(ringkasan)) >= 5 and length(trim(harapan)) >= 5))
);
create table public.sesi (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null unique,
  pengajuan_id uuid not null references public.pengajuan(id) on delete cascade,
  tgl date not null,
  konselor text not null check (length(trim(konselor)) between 2 and 150),
  jenis text not null check (jenis in ('Pertama','Lanjutan')),
  "jenisDesk" text not null default '' check (length("jenisDesk") <= 500 and (jenis <> 'Lanjutan' or length(trim("jenisDesk")) >= 5)),
  catatan jsonb not null check (jsonb_typeof(catatan) = 'array' and jsonb_array_length(catatan) between 1 and 5),
  tl text[] not null check (cardinality(tl) between 1 and 4 and tl <@ array['Sesi selesai, tidak memerlukan tindak lanjut','Memerlukan sesi konseling lanjutan','Memerlukan rencana tindak lanjut','Memerlukan rujukan atau penanganan khusus']),
  "rujukDetail" text not null default '' check (length("rujukDetail") <= 500 and (not ('Memerlukan rujukan atau penanganan khusus' = any(tl)) or length(trim("rujukDetail")) >= 5)),
  next date,
  status text not null check (status in ('Berjalan','Selesai','Dirujuk')),
  created_at timestamptz not null default now()
);
create index on public.pengajuan (created_at desc);
create index on public.sesi (pengajuan_id, created_at);
alter table public.pengajuan enable row level security;
alter table public.sesi enable row level security;
create policy "Editors read cases" on public.pengajuan for select to authenticated using ((select public.is_editor()));
create policy "Editors read sessions" on public.sesi for select to authenticated using ((select public.is_editor()));
revoke all on public.editors, public.pengajuan, public.sesi from anon, authenticated;
grant select on public.editors, public.pengajuan, public.sesi to authenticated;
revoke all on sequence public.pengajuan_sequence from anon, authenticated;

create function public.submit_pengajuan(p_data jsonb, p_employee boolean default true) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare result public.pengajuan; existing public.pengajuan; topics text[];
begin
  if p_employee then
    if auth.role() is distinct from 'service_role' then raise exception 'Forbidden' using errcode = '42501'; end if;
    if (p_data->>'setuju') is distinct from 'true' or length(trim(p_data->>'nama')) < 3
      or (p_data->>'tanggal')::date <= (now() at time zone 'Asia/Jakarta')::date
      or regexp_replace(p_data->>'wa', '[\s-]', '', 'g') !~ '^(\+62|62|0)8[0-9]{8,11}$'
      then raise exception 'Invalid employee submission' using errcode = '22023'; end if;
  elsif not public.is_editor() then raise exception 'Forbidden' using errcode = '42501'; end if;
  topics := array(select jsonb_array_elements_text(p_data->'topik'));
  perform pg_advisory_xact_lock(hashtextextended(p_data->>'request_id', 0));
  select * into existing from public.pengajuan where request_id = (p_data->>'request_id')::uuid;
  if found then
    if existing.nama is distinct from trim(p_data->>'nama') or existing.wa is distinct from trim(p_data->>'wa')
      or existing.brand is distinct from p_data->>'brand' or existing.jabatan is distinct from trim(p_data->>'jabatan')
      or existing.topik is distinct from topics or existing.ringkasan is distinct from trim(p_data->>'ringkasan')
      or existing.harapan is distinct from trim(p_data->>'harapan') or existing.tanggal is distinct from nullif(p_data->>'tanggal','')::date
      or existing.waktu is distinct from p_data->>'waktu' or existing.source <> (case when p_employee then 'karyawan' else 'editor' end)
      then raise exception 'Request already used with different content' using errcode = '23505'; end if;
    return jsonb_build_object('id', existing.id, 'kode', existing.kode);
  end if;
  insert into public.pengajuan(request_id,nama,wa,brand,jabatan,topik,ringkasan,harapan,tanggal,waktu,consent_at,consent_version,source)
  values ((p_data->>'request_id')::uuid,trim(p_data->>'nama'),trim(p_data->>'wa'),p_data->>'brand',trim(p_data->>'jabatan'),topics,trim(p_data->>'ringkasan'),trim(p_data->>'harapan'),nullif(p_data->>'tanggal','')::date,p_data->>'waktu',case when p_employee then now() end,case when p_employee then '2026-12-01' end,case when p_employee then 'karyawan' else 'editor' end) returning * into result;
  return jsonb_build_object('id',result.id,'kode',result.kode);
end; $$;

create function public.add_sesi(p_id uuid, p_data jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare follows text[]; new_status text; result uuid; existing public.sesi;
begin
  if not public.is_editor() then raise exception 'Forbidden' using errcode = '42501'; end if;
  perform 1 from public.pengajuan where id = p_id for update;
  if not found then raise exception 'Case not found' using errcode = 'P0002'; end if;
  follows := array(select jsonb_array_elements_text(p_data->'tl'));
  if jsonb_typeof(p_data->'catatan') <> 'array' or exists (
    select 1 from jsonb_array_elements(p_data->'catatan') c
    where jsonb_typeof(c->'k') is distinct from 'string' or c->>'k' not in ('Permasalahan utama','Kronologi singkat','Dampak terhadap pekerjaan','Upaya yang telah dilakukan','Harapan dan kebutuhan dukungan karyawan')
      or jsonb_typeof(c->'teks') is distinct from 'string' or length(trim(c->>'teks')) not between 5 and 500
  ) then raise exception 'Invalid notes' using errcode = '22023'; end if;
  select * into existing from public.sesi where request_id = (p_data->>'request_id')::uuid;
  if found then
    if existing.pengajuan_id <> p_id or existing.catatan is distinct from p_data->'catatan'
      or existing.tgl is distinct from (p_data->>'tgl')::date or existing.konselor is distinct from trim(p_data->>'konselor')
      or existing.jenis is distinct from p_data->>'jenis' or existing."jenisDesk" is distinct from trim(p_data->>'jenisDesk')
      or existing.tl is distinct from follows or existing."rujukDetail" is distinct from trim(p_data->>'rujukDetail')
      or existing.next is distinct from nullif(p_data->>'next','')::date
      then raise exception 'Request already used with different content' using errcode = '23505'; end if;
    return existing.id;
  end if;
  new_status := case when 'Memerlukan rujukan atau penanganan khusus' = any(follows) then 'Dirujuk'
    when follows && array['Memerlukan sesi konseling lanjutan','Memerlukan rencana tindak lanjut'] then 'Berjalan' else 'Selesai' end;
  insert into public.sesi(request_id,pengajuan_id,tgl,konselor,jenis,"jenisDesk",catatan,tl,"rujukDetail",next,status)
  values ((p_data->>'request_id')::uuid,p_id,(p_data->>'tgl')::date,trim(p_data->>'konselor'),p_data->>'jenis',trim(p_data->>'jenisDesk'),p_data->'catatan',follows,trim(p_data->>'rujukDetail'),nullif(p_data->>'next','')::date,new_status) returning id into result;
  update public.pengajuan set status = new_status where id = p_id;
  return result;
end; $$;
create function public.set_status(p_id uuid, p_status text) returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_editor() then raise exception 'Forbidden' using errcode = '42501'; end if;
  if p_status is null or p_status not in ('Baru','Dijadwalkan','Berjalan','Selesai','Dirujuk') then raise exception 'Invalid status' using errcode = '22023'; end if;
  update public.pengajuan set status = p_status where id = p_id;
  if not found then raise exception 'Case not found' using errcode = 'P0002'; end if;
end; $$;
create function public.delete_pengajuan(p_id uuid) returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_editor() then raise exception 'Forbidden' using errcode = '42501'; end if;
  delete from public.pengajuan where id = p_id;
  if not found then raise exception 'Case not found' using errcode = 'P0002'; end if;
end; $$;
revoke all on function public.submit_pengajuan(jsonb,boolean),public.add_sesi(uuid,jsonb),public.set_status(uuid,text),public.delete_pengajuan(uuid) from public,anon;
grant execute on function public.submit_pengajuan(jsonb,boolean) to service_role,authenticated;
grant execute on function public.add_sesi(uuid,jsonb),public.set_status(uuid,text),public.delete_pengajuan(uuid) to authenticated;
commit;
