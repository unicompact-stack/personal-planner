import os, psycopg2
env = os.path.join(os.path.dirname(__file__), "..", "..", "BossYoki", ".env")
dsn = None
for line in open(env, encoding="utf-8"):
    if line.strip().startswith("SUPABASE_KEY="):
        dsn = line.strip().split("=", 1)[1]; break
conn = psycopg2.connect(dsn, connect_timeout=15)
cur = conn.cursor()

def info(schema, table):
    try:
        cur.execute(f"select count(*) from {schema}.{table}")
        cnt = cur.fetchone()[0]
    except Exception as e:
        print(f"{schema}.{table}: ERROR {str(e)[:80]}"); return
    # ищем колонки с датами
    cur.execute("select column_name from information_schema.columns where table_schema=%s and table_name=%s and data_type in ('timestamp without time zone','timestamp with time zone','date')", (schema, table))
    datecols = [r[0] for r in cur.fetchall()]
    parts = []
    for dc in datecols:
        try:
            cur.execute(f"select max({dc}) from {schema}.{table}")
            mx = cur.fetchone()[0]
            parts.append(f"{dc}={mx}")
        except Exception:
            pass
    print(f"{schema}.{table}: rows={cnt} | " + "; ".join(parts))

tables = [
    ("public","tasks"),("public","reminders"),("public","daily_tasks"),
    ("public","fsm_tasks"),("public","mimo_tasks"),("public","content_plan"),
    ("public","published_posts"),("public","chat_messages"),("public","conversations"),
    ("public","agent_conversations"),("public","user_presence"),
    ("public","task_photos"),("public","kenesh_orders"),("public","kenesh_products"),
]
for s,t in tables:
    info(s,t)

print("\n=== auth.users ===")
cur.execute("select count(*), max(created_at), max(last_sign_in_at) from auth.users")
r = cur.fetchone()
print(f"users={r[0]} created_max={r[1]} last_signin_max={r[2]}")

print("\n=== reminders recent ===")
cur.execute("select count(*), min(remind_at), max(remind_at), sum(case when sent=1 then 1 else 0 end) from public.reminders")
print(cur.fetchone())
cur.close(); conn.close()