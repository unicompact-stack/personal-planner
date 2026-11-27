-- Права доступа для ролей Supabase (authenticated).
-- Выполнять один раз в SQL Editor после schema.sql.
-- RLS всё равно ограничивает строки; это лишь разрешает работать с таблицами.

grant usage on schema public to anon, authenticated;

grant select, insert, update, delete on public.tasks       to authenticated;
grant select, insert, update, delete on public.suggestions to authenticated;
grant select, insert, update, delete on public.reminders   to authenticated;