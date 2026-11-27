-- Планировщик: схема базы Supabase.
-- Адаптировано из BossYoki (database/database.py), но с доступом через
-- стандартный Supabase Auth (RLS), а не через один «серверный» логин.
--
-- Выполнять один раз в Supabase → SQL Editor → New query → Run.
-- ВАЖНО: RLS включён. Каждый пользователь видит только свои строки.
-- Секреты (service_role) сюда НЕ нужны и в браузере использоваться не должны.

-- ---------------------------------------------------------------
-- Задачи (основная таблица планировщика)
-- ---------------------------------------------------------------
create table if not exists public.tasks (
    id          uuid primary key default gen_random_uuid(),
    user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
    title       text not null,
    note        text not null default '',
    date        text not null default '',        -- YYYY-MM-DD или пусто («Без даты»)
    time        text not null default '',        -- HH:MM или пусто
    priority    text not null default 'medium',
    category    text not null default '',
    status      text not null default 'active',  -- active | in_progress | done | cancelled
    is_earning  boolean not null default false,  -- отметка «связано с заработком»
    steps       jsonb not null default '[]'::jsonb,   -- [{"text":"...","done":false}]
    progress    jsonb not null default '{}'::jsonb,   -- {"done":0,"total":0,"unit":""}
    history     jsonb not null default '[]'::jsonb,   -- разборы/изменения статусов
    created_at  timestamptz not null default now(),
    updated_at  timestamptz not null default now(),
    completed_at timestamptz
);

create index if not exists idx_tasks_user_id on public.tasks (user_id);
create index if not exists idx_tasks_status on public.tasks (status);
create index if not exists idx_tasks_date on public.tasks (date);

-- ---------------------------------------------------------------
-- Предложения из чата (публичные примеры и принятые предложения)
-- ---------------------------------------------------------------
create table if not exists public.suggestions (
    id          uuid primary key default gen_random_uuid(),
    user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
    title       text not null,
    date        text not null default '',
    time        text not null default '',
    reason      text not null default '',
    status      text not null default 'new',     -- new | accepted | later | noted | removed
    created_at  timestamptz not null default now()
);

create index if not exists idx_suggestions_user_id on public.suggestions (user_id);

-- ---------------------------------------------------------------
-- Напоминания (для будущих VK-напоминаний через GitHub Actions)
-- ---------------------------------------------------------------
create table if not exists public.reminders (
    id          uuid primary key default gen_random_uuid(),
    user_id     uuid not null references auth.users (id) on delete cascade,
    task_id     uuid not null references public.tasks (id) on delete cascade,
    remind_at   timestamptz not null,
    sent        boolean not null default false,
    created_at  timestamptz not null default now()
);

create index if not exists idx_reminders_pending on public.reminders (sent, remind_at);

-- ---------------------------------------------------------------
-- Row Level Security: пользователь работает только со строками user_id = auth.uid()
-- ---------------------------------------------------------------
alter table public.tasks enable row level security;
alter table public.suggestions enable row level security;
alter table public.reminders enable row level security;

-- tasks
drop policy if exists "tasks_select_own" on public.tasks;
create policy "tasks_select_own" on public.tasks
    for select using (auth.uid() = user_id);

drop policy if exists "tasks_insert_own" on public.tasks;
create policy "tasks_insert_own" on public.tasks
    for insert with check (auth.uid() = user_id);

drop policy if exists "tasks_update_own" on public.tasks;
create policy "tasks_update_own" on public.tasks
    for update using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "tasks_delete_own" on public.tasks;
create policy "tasks_delete_own" on public.tasks
    for delete using (auth.uid() = user_id);

-- suggestions
drop policy if exists "suggestions_all_own" on public.suggestions;
create policy "suggestions_all_own" on public.suggestions
    for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- reminders
drop policy if exists "reminders_all_own" on public.reminders;
create policy "reminders_all_own" on public.reminders
    for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- ---------------------------------------------------------------
-- Автообновление updated_at у задач
-- ---------------------------------------------------------------
create or replace function public.touch_updated_at()
returns trigger language plpgsql as $$
begin
    new.updated_at = now();
    return new;
end;
$$;

drop trigger if exists trg_tasks_touch on public.tasks;
create trigger trg_tasks_touch
    before update on public.tasks
    for each row execute function public.touch_updated_at();