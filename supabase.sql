-- Run only in a dedicated approved Supabase project.
create table if not exists public.lala_requests (
 id text primary key, body jsonb not null, fingerprint jsonb not null,
 created_at timestamptz not null default now()
);
alter table public.lala_requests enable row level security;
revoke all on public.lala_requests from anon, authenticated;
create or replace function public.lala_request_op(action text,payload jsonb,center text)
returns jsonb language plpgsql security invoker set search_path=public,pg_temp as $$
declare q jsonb; f jsonb; next_status text; hist jsonb;
begin
 if center not in ('g','i') then raise exception 'invalid center'; end if;
 if action='list' then return coalesce((select jsonb_agg(body order by created_at,id) from public.lala_requests),'[]'::jsonb); end if;
 perform pg_advisory_xact_lock(220221);
 if action='create' then
  select jsonb_build_array(payload->'basis',jsonb_agg(jsonb_build_array(t->'no',(select jsonb_agg(jsonb_build_array(i->'code',i->'date',i->'expiry',i->'box',i->'plt') order by i->>'code',i->>'date',i->>'expiry',i->>'box',i->>'plt') from jsonb_array_elements(t->'items') i)) order by (t->>'no')::int)) into f from jsonb_array_elements(payload->'trucks') t;
  if exists(select 1 from public.lala_requests where fingerprint=f and body->>'status'<>'취소') then raise sqlstate '23505' using message='duplicate request'; end if;
  hist=jsonb_build_object('status','요청 확정','role',center,'at',now());
  insert into public.lala_requests(id,body,fingerprint) values(payload->>'id',payload||jsonb_build_object('history',jsonb_build_array(hist)),f);
 elsif action='status' then
  select body into q from public.lala_requests where id=payload->>'id' for update;
  next_status=payload->>'status';
  if q is null or not ((q->>'status'='요청 확정' and next_status in ('작업 확인','취소')) or (q->>'status'='작업 확인' and next_status='배차 완료')) then raise sqlstate '23505' using message='state conflict'; end if;
  hist=jsonb_build_object('status',next_status,'role',center,'at',now());
  update public.lala_requests set body=q||jsonb_build_object('status',next_status,'history',coalesce(q->'history','[]'::jsonb)||jsonb_build_array(hist)) where id=payload->>'id';
 else raise exception 'invalid action'; end if;
 return '{"ok":true}'::jsonb;
end $$;
revoke all on function public.lala_request_op(text,jsonb,text) from public,anon,authenticated;
grant execute on function public.lala_request_op(text,jsonb,text) to service_role;
grant select,insert,update on public.lala_requests to service_role;
