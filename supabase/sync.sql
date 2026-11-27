-- Синхронизация всего состояния планировщика (единый JSON-снимок).
-- Выполнять один раз в SQL Editor после schema.sql и grants.sql.
-- У каждого пользователя — ровно одна строка со своим состоянием.

create table if not exists public.planner_state (
    user_id    uuid primary key references auth.users (id) on delete cascade,
    data       jsonb not null default '{}'::jsonb,
    updated_at timestamptz not null default now()
);

alter table public.planner_state enable row level security;

drop policy if exists "planner_state_select_own" on public.planner_state;
create policy "planner_state_select_own" on public.planner_state
    for select using (auth.uid() = user_id);

drop policy if exists "planner_state_insert_own" on public.planner_state;
create policy "planner_state_insert_own" on public.planner_state
    for insert with check (auth.uid() = user_id);

drop policy if exists "planner_state_update_own" on public.planner_state;
create policy "planner_state_update_own" on public.planner_state
    for update using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "planner_state_delete_own" on public.planner_state;
create policy "planner_state_delete_own" on public.planner_state
    for delete using (auth.uid() = user_id);

grant select, insert, update, delete on public.planner_state to authenticated;