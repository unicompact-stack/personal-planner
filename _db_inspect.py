import os, sys, psycopg2
env = os.path.join(os.path.dirname(__file__), "..", "..", "BossYoki", ".env")
dsn = None
for line in open(env, encoding="utf-8"):
    if line.strip().startswith("SUPABASE_KEY="):
        dsn = line.strip().split("=", 1)[1]; break
if not dsn:
    print("no dsn"); sys.exit(1)
try:
    conn = psycopg2.connect(dsn, connect_timeout=15)
except Exception as e:
    print("CONNECT ERROR:", type(e).__name__, str(e)[:200]); sys.exit(2)
cur = conn.cursor()
cur.execute("select table_schema, table_name from information_schema.tables where table_type in ('BASE TABLE','VIEW') and table_schema not in ('pg_catalog','information_schema') order by 1,2")
rows = cur.fetchall()
for s, n in rows:
    print(f"{s}.{n}")
print("total:", len(rows))
for t in ("tasks","suggestions","reminders"):
    cur.execute("select table_schema from information_schema.tables where table_name=%s and table_schema not in ('pg_catalog','information_schema')", (t,))
    print(t, "->", [r[0] for r in cur.fetchall()] or "not found")
print("schemas:", end=" ")
cur.execute("select nspname from pg_namespace where nspname not like 'pg_%' and nspname<>'information_schema' order by 1")
print([r[0] for r in cur.fetchall()])
cur.close(); conn.close()