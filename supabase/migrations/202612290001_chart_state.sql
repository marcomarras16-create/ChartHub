-- Solo nel progetto dedicato a ChartHub. Una riga per proprietario.
begin;
create table public.chart_state (
  owner uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  revision bigint not null default 1 check (revision between 1 and 9007199254740991),
  payload jsonb not null check (
    jsonb_typeof(payload) = 'object'
    and (jsonb_typeof(payload->'data') = 'object') is true
    and (jsonb_typeof(payload->'deleted') = 'array') is true
    and octet_length(payload::text) <= 15728640
  )
);
alter table public.chart_state enable row level security;
alter table public.chart_state force row level security;
revoke all on public.chart_state from public, anon, authenticated;
grant select, insert, update(payload,revision), delete on public.chart_state to authenticated;
create policy personal on public.chart_state for all to authenticated
  using (owner = (select auth.uid())) with check (owner = (select auth.uid()));

create function public.chart_revision() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
  if (tg_op = 'INSERT' and new.revision <> 1)
    or (tg_op = 'UPDATE' and new.revision <> old.revision + 1) then
    raise exception 'Revisione non valida';
  end if;
  return new;
end;
$$;
revoke execute on function public.chart_revision() from public, anon, authenticated;
create trigger enforce_revision before insert or update on public.chart_state
  for each row execute function public.chart_revision();
commit;
