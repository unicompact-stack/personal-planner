import os, psycopg2
env = os.path.join(os.path.dirname(__file__), "..", "..", "BossYoki", ".env")
dsn = None
for line in open(env, encoding="utf-8"):
    if line.strip().startswith("SUPABASE_KEY="):
        dsn = line.strip().split("=", 1)[1]; break
conn = psycopg2.connect(dsn, connect_timeout=15)
cur = conn.cursor()
for t in ("tasks", "reminders"):
    print(f"=== public.{t} columns ===")
    cur.execute("select column_name, data_type from information_schema.columns where table_schema='public' and table_name=%s order by ordinal_position", (t,))
    for name, typ in cur.fetchall():
        print(f"  {name}: {typ}")
    try:
        cur.execute(f"select count(*) from public.{t}")
        print(f"  rows: {cur.fetchone()[0]}")
    except Exception as e:
        print("  count error:", str(e)[:120])
    print()
cur.execute("select relrowsecurity from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relname='tasks'")
print("RLS public.tasks:", cur.fetchone()[0])
cur.close(); conn.close()