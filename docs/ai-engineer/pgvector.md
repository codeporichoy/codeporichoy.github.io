# ১৭. PostgreSQL ও pgvector

> **এই অধ্যায় শেষে পারবেন:** সাধারণ PostgreSQL-এই vector রেখে, SQL দিয়ে ছেঁকে, অর্থ ধরে খুঁজতে।
>
> **আগে জানা দরকার:** [Vector search](./vector-search), [Python ও database](/python/databases), [Docker](/docker/)

## গল্প দিয়ে শুরু

মিতুর document ছিল PostgreSQL-এ, vector আলাদা এক vector database-এ। একদিন একটি নিয়ম মুছলেন। PostgreSQL থেকে গেল, vector database থেকে গেল না। Bot এক সপ্তাহ ধরে মুছে ফেলা নিয়ম শোনাল।

করিম জিজ্ঞেস করলেন, "দুটো ঘরে কেন? চাবি একটাই রাখো।"

## সহজ করে ভাবুন

`pgvector` PostgreSQL-এ একটি নতুন ধরনের ঘর যোগ করে: `vector`। বাকি সব আগের মতো: transaction, join, `WHERE`, backup। বেশিরভাগ দলের জন্য এটিই ঠিক শুরু।

## কোডে দেখি

### ১. চালু করা

```bash
docker run --name ai-pg -e POSTGRES_PASSWORD=secret -p 5433:5432 -d pgvector/pgvector:pg18
pip install "psycopg[binary]" pgvector
```

৫৪৩৩ দিলাম, যাতে আপনার আগের PostgreSQL-এর সঙ্গে ধাক্কা না লাগে।

```python
import numpy as np
import psycopg
from pgvector.psycopg import register_vector
from docs import DOCS
from llm import embed

db = psycopg.connect("postgresql://postgres:secret@localhost:5433/postgres", autocommit=True)
db.execute("CREATE EXTENSION IF NOT EXISTS vector")
register_vector(db)
db.execute("DROP TABLE IF EXISTS pages")
db.execute("""
    CREATE TABLE pages (
        id        text PRIMARY KEY,
        who       text NOT NULL,
        title     text NOT NULL,
        body      text NOT NULL,
        embedding vector(768) NOT NULL
    )""")

vectors = embed([f"{d['title']}. {d['text']}" for d in DOCS])
with db.cursor() as cur:
    cur.executemany("INSERT INTO pages VALUES (%s, %s, %s, %s, %s)",
                    [(d["id"], d["who"], d["title"], d["text"], np.array(v)) for d, v in zip(DOCS, vectors)])
print(db.execute("SELECT count(*) FROM pages").fetchone()[0], "pages saved")
```

```text [আউটপুট]
10 pages saved
```

`vector(768)` মানে ঠিক ৭৬৮টি সংখ্যা। অন্য model-এর vector দিতে গেলে সঙ্গে সঙ্গে error, চুপচাপ ভুল নয়।

### ২. খোঁজা

`<=>` মানে cosine **দূরত্ব**, ছোট মানে কাছে। তাই মিল = ১ - দূরত্ব:

```python
def search(question, who=("public",), count=3):
    q = np.array(embed([question], query=True)[0])
    return db.execute("""
        SELECT id, round((1 - (embedding <=> %(q)s))::numeric, 2)::float
        FROM pages
        WHERE who = ANY(%(who)s)
        ORDER BY embedding <=> %(q)s
        LIMIT %(count)s""", {"q": q, "who": list(who), "count": count}).fetchall()

print(search("When is salary paid?"))
print(search("When is salary paid?", who=("public", "staff")))
```

```text [নমুনা আউটপুট]
[('birthday', 0.2), ('hours', 0.2), ('refund', 0.17)]
[('salary', 0.57), ('birthday', 0.2), ('hours', 0.2)]
```

`WHERE who = ...` এক লাইন, আর গ্রাহক বেতনের পাতা **কোনোভাবেই** পান না। অনুমতি, তারিখ, বিভাগ, সব সাধারণ SQL।

### ৩. একসাথে বদলানো

```python
def replace_page(id, title, body):
    vector = np.array(embed([f"{title}. {body}"])[0])
    with db.transaction():
        db.execute("UPDATE pages SET title = %s, body = %s, embedding = %s WHERE id = %s", (title, body, vector, id))

replace_page("hours", "Opening hours", "The stall is open 24 hours, every day.")
print(db.execute("SELECT body FROM pages WHERE id = 'hours'").fetchone()[0])
db.execute("DELETE FROM pages WHERE id = 'points'")
print([row[0] for row in search("How do points work?")])
```

```text [নমুনা আউটপুট]
The stall is open 24 hours, every day.
['refund', 'birthday', 'allergy']
```

লেখা আর vector একই transaction-এ। হয় দুটোই নতুন, নয় দুটোই পুরোনো। মিতুর সমস্যাটি এখানে **হতেই পারে না**।

### ৪. বড় হলে: HNSW index

```python
db.execute("DROP TABLE IF EXISTS big")
db.execute("CREATE TABLE big (id int, embedding vector(64))")
rng = np.random.default_rng(0)
with db.cursor().copy("COPY big (id, embedding) FROM STDIN WITH (FORMAT BINARY)") as copy:
    copy.set_types(["int4", "vector"])
    for n, row in enumerate(rng.normal(size=(20_000, 64))):
        copy.write_row((n, row))

def plan():
    q = np.ones(64)
    lines = db.execute("EXPLAIN SELECT id FROM big ORDER BY embedding <=> %s LIMIT 5", (q,)).fetchall()
    return next(line[0].strip().split("  (")[0] for line in lines if "Scan" in line[0])

print("before:", plan())
db.execute("CREATE INDEX big_hnsw ON big USING hnsw (embedding vector_cosine_ops)")
db.execute("ANALYZE big")
print("after: ", plan())
```

```text [আউটপুট]
before: ->  Seq Scan on big
after:  ->  Index Scan using big_hnsw on big
```

দুটি কথা মনে রাখুন। Index-এর `vector_cosine_ops` আর প্রশ্নের `<=>` **মিলতে হবে**, নাহলে index পড়েই থাকে। আর index মানে "প্রায় ঠিক"; বেশি নিখুঁত চাইলে `SET hnsw.ef_search = 100` (default ৪০), একটু ধীর।

::: warning Filter আর HNSW একসাথে
Index আগে কাছের কয়েকটি আনে, তারপর `WHERE` চলে। Filter খুব কড়া হলে ৫টি চেয়ে ২টি পেতে পারেন। নতুন pgvector-এ `SET hnsw.iterative_scan = strict_order` দিলে যথেষ্ট না পাওয়া পর্যন্ত খোঁজে।
:::

## কখন আলাদা vector database

| থাকুন pgvector-এ | ভাবুন Qdrant, Milvus, Weaviate... |
| --- | --- |
| PostgreSQL আগে থেকেই আছে | কোটি কোটি vector, প্রতি সেকেন্ডে হাজার প্রশ্ন |
| লেখা আর vector একসাথে বদলায় | খোঁজাই আপনার মূল পণ্য |
| ছোট দল, একটি জিনিস চালাতে চান | চালানোর মানুষ আছে |

## বলুন তো, কেন ধীর?

HNSW index আছে, তবু `ORDER BY 1 - (embedding <=> q) DESC` লেখা query ধীর। কেন?

::: details উত্তর দেখুন
Index চেনে শুধু `embedding <=> q`-কে, ছোট থেকে বড়। হিসাব করে উল্টে দিলে PostgreSQL index ব্যবহার করতে পারে না, সব সারি পড়ে। সাজান দূরত্বে, মিলের হিসাব শুধু `SELECT`-এ।
:::

## সাধারণ ভুল

**১. খালি table-এ IVFFlat index।** মহল্লা ভাগ করতে ডেটা লাগে। HNSW-তে এই সমস্যা নেই।

**২. String জুড়ে SQL।** `f"... {question}"` নয়, `%s`। SQL injection AI app-এও একই।

**৩. Embedding ঘরটি সব `SELECT *`-এ আনা।** প্রতি সারিতে ৩ KB, অকারণে।

## পাঁচ লাইনে সারাংশ

1. `vector` শুধু একটি নতুন ধরনের ঘর।
2. `<=>` দূরত্ব, ছোট মানে কাছে।
3. অনুমতি আর filter সাধারণ `WHERE`।
4. লেখা আর vector এক transaction-এ।
5. বড় হলে HNSW, operator মিলিয়ে।

## নিজেকে যাচাই করুন

**১. Embedding model বদলাবেন, নতুনটিতে ১০২৪ সংখ্যা। কীভাবে, app বন্ধ না করে?**

::: details উত্তর
নতুন একটি ঘর `embedding_v2 vector(1024)`, পেছনে পেছনে ভরা, eval-এ মেলানো, তারপর খোঁজা নতুনটিতে, শেষে পুরোনো ঘর মোছা।
:::

**২. ১০ হাজার সারিতে index লাগবে?**

::: details উত্তর
সম্ভবত না। সব মিলিয়ে দেখাই কয়েক millisecond, আর ফল ১০০% ঠিক।
:::

## হাতে-কলমে

`similar_to(id)` লিখুন: একটি পাতার সবচেয়ে কাছের অন্য পাতাগুলো, নিজেকে বাদ দিয়ে, নতুন করে embed না করে।

::: details সমাধান
```python
def similar_to(id, count=2):
    return [row[0] for row in db.execute("""
        SELECT other.id FROM pages AS me JOIN pages AS other ON other.id <> me.id
        WHERE me.id = %s
        ORDER BY other.embedding <=> me.embedding LIMIT %s""", (id, count))]

print("sugar:", similar_to("sugar"))
db.execute("DROP TABLE pages, big")
db.close()
```

```text [নমুনা আউটপুট]
sugar: ['allergy', 'prices']
```
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- এক database-এ রাখার লাভ?
- `<=>` আর মিলের সম্পর্ক?
- Index কাজ না করার দুটি কারণ?
