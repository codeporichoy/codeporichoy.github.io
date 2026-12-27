# ৪৫. অর্থ ধরে খোঁজা: pgvector

> **এই অধ্যায় শেষে পারবেন:** লেখার অর্থকে সংখ্যার তালিকা হিসেবে রাখতে, কাছাকাছি অর্থ খুঁজতে, HNSW index-এর গতি আর ভুলের দরাদরি মাপতে।
>
> **আগে জানা দরকার:** [লেখার ভেতরে খোঁজা](./search)
>
> **শুরু:** `play`

## গল্প দিয়ে শুরু

একজন অতিথি বললেন, "গলা ব্যথা, গরম কিছু দিন।" মেনুতে "গলা" নেই, "ব্যথা" নেই। শব্দ ধরে খুঁজলে ফল শূন্য। কিন্তু রিনা এক মুহূর্ত না ভেবে **আদা চা** দিলেন।

তিনি শব্দ মেলাননি, **অর্থ** মিলিয়েছেন।

## সহজ করে ভাবুন: অর্থের মানচিত্র

একটি মানচিত্র ভাবুন, যেখানে জায়গা ঠিক হয় অর্থ দিয়ে। আদা চা, লেবু চা পাশাপাশি। কেক দূরে, অন্য পাড়ায়। "গলা ব্যথায় গরম কিছু" কথাটিও একটি বিন্দু, আর সেটি পড়ে চায়ের পাড়ায়।

বিন্দুর ঠিকানাটিই **embedding** (vector)। মানচিত্র দুই দিকের নয়, কয়েকশো থেকে কয়েক হাজার দিকের। ঠিকানা বানায় একটি AI model, আর database-এর কাজ: **সবচেয়ে কাছের** বিন্দুগুলো দ্রুত খোঁজা।

## কোডে দেখি

pgvector সাধারণ `postgres` image-এ নেই। এই অধ্যায়ের জন্য:

```bash [চালাবেন না]
docker rm -f db
docker run -d --name db -e POSTGRES_PASSWORD=secret -p 5432:5432 pgvector/pgvector:pg19
```

### ১. হাতে বানানো ছোট মানচিত্র

বোঝার জন্য মাত্র তিন দিক: `[গরম, মিষ্টি, আদা-আদা]`, নিজে বসানো:

```sql
CREATE EXTENSION vector;
CREATE TABLE menu (name text PRIMARY KEY, price int, meaning vector(3) NOT NULL);
INSERT INTO menu VALUES
  ('ginger tea', 30, '[0.9, 0.2, 0.9]'), ('milk tea', 20, '[0.9, 0.5, 0.1]'),
  ('cake', 80, '[0.1, 0.9, 0.0]'), ('ginger biscuit', 15, '[0.1, 0.6, 0.8]'), ('cold coffee', 70, '[0.0, 0.4, 0.0]');

-- "my throat hurts, something hot"
SELECT name, round((meaning <=> '[1.0, 0.1, 0.7]')::numeric, 3) AS distance FROM menu ORDER BY meaning <=> '[1.0, 0.1, 0.7]' LIMIT 3;
```

```text [আউটপুট]
CREATE EXTENSION
CREATE TABLE
INSERT 0 5
      name      | distance
----------------+----------
 ginger tea     |    0.018
 milk tea       |    0.195
 ginger biscuit |    0.415
(3 rows)
```

তিনটি মাপ: `<=>` cosine (শুধু **দিক** দেখে, লেখার জন্য সবচেয়ে চলতি), `<->` সোজা দূরত্ব, `<#>` ঋণাত্মক inner product। কোনটি, তা model-এর কাগজে লেখা থাকে।

### ২. সত্যিকারের embedding

আসল app-এ সংখ্যাগুলো আসে model থেকে। যেমন নিজের যন্ত্রে Ollama দিয়ে:

```python [চালাবেন না]
import json, urllib.request

def embed(text):
    ask = urllib.request.Request("http://localhost:11434/api/embed", json.dumps({"model": "bge-m3", "input": text}).encode())
    return json.load(urllib.request.urlopen(ask))["embeddings"][0]        # bge-m3 gives 1024 numbers, and it reads Bangla

db.execute("INSERT INTO docs (body, meaning) VALUES (%s, %s)", [text, str(embed(text))])
```

মনে রাখুন: প্রশ্ন আর লেখা **একই model** দিয়ে। Model বদলালে পুরো মানচিত্র বদলায়, সব নতুন করে।

### ৩. হাজার হাজার বিন্দু: সব মাপা বনাম index

```sql
SELECT setseed(0.5);
CREATE TABLE docs AS
SELECT n AS id, (random() * 100)::int AS shop_id,
       (SELECT array_agg(sin(center * d) + random() * 3) FROM generate_series(1, 64) d)::vector(64) AS meaning
FROM (SELECT n, (n * 7919 % 200) AS center FROM generate_series(1, 50000) n) made;
ALTER TABLE docs ADD PRIMARY KEY (id);
VACUUM ANALYZE docs;
SET max_parallel_workers_per_gather = 0;
EXPLAIN (ANALYZE, COSTS OFF, TIMING OFF, BUFFERS OFF) SELECT id FROM docs ORDER BY meaning <=> (SELECT meaning FROM docs WHERE id = 777) LIMIT 10;
```

```text [নমুনা আউটপুট]
 setseed
---------

(1 row)

SELECT 50000
ALTER TABLE
VACUUM
SET
                                  QUERY PLAN
------------------------------------------------------------------------------
 Limit (actual rows=10.00 loops=1)
   InitPlan expr_1
     ->  Index Scan using docs_pkey on docs docs_1 (actual rows=1.00 loops=1)
           Index Cond: (id = 777)
           Index Searches: 1
   ->  Sort (actual rows=10.00 loops=1)
         Sort Key: ((docs.meaning <=> (InitPlan expr_1).col1))
         Sort Method: top-N heapsort  Memory: 25kB
         ->  Seq Scan on docs (actual rows=50000.00 loops=1)
 Planning Time: 0.177 ms
 Execution Time: 11.415 ms
(11 rows)
```

৫০ হাজার দূরত্ব মাপা, প্রতিবার। **HNSW** index হলো রাস্তার জাল: ওপরের তলায় দূর দূর শহরের মহাসড়ক, নিচে পাড়ার গলি। মহাসড়কে কাছে গিয়ে, গলিতে নেমে খোঁজা:

```sql
SET maintenance_work_mem = '256MB';
CREATE INDEX docs_meaning ON docs USING hnsw (meaning vector_cosine_ops);
EXPLAIN (ANALYZE, COSTS OFF, TIMING OFF, BUFFERS OFF) SELECT id FROM docs ORDER BY meaning <=> (SELECT meaning FROM docs WHERE id = 777) LIMIT 10;
```

```text [নমুনা আউটপুট]
SET
CREATE INDEX
                                  QUERY PLAN
------------------------------------------------------------------------------
 Limit (actual rows=10.00 loops=1)
   InitPlan expr_1
     ->  Index Scan using docs_pkey on docs docs_1 (actual rows=1.00 loops=1)
           Index Cond: (id = 777)
           Index Searches: 1
   ->  Index Scan using docs_meaning on docs (actual rows=10.00 loops=1)
         Order By: (meaning <=> (InitPlan expr_1).col1)
         Index Searches: 1
 Planning Time: 0.157 ms
 Execution Time: 0.645 ms
(10 rows)
```

### ৪. দাম: "প্রায়" ঠিক

HNSW সবাইকে মাপে না, তাই একজন কাছের বন্ধু **বাদ পড়তে পারে**। কতজন ঠিক পেল, তার নাম **recall**। `hnsw.ef_search` বাড়ালে বেশি গলি ঘোরে:

```python
import time
import psycopg

with psycopg.connect("postgresql://postgres:secret@localhost/play", autocommit=True, prepare_threshold=None) as db:
    questions = [row[0] for row in db.execute("SELECT meaning::text FROM docs WHERE id % 1000 = 1").fetchall()]
    ask = "SELECT id FROM docs ORDER BY meaning <=> %s::vector LIMIT 10"

    def answers():
        began = time.perf_counter()
        found = [{row[0] for row in db.execute(ask, [question])} for question in questions]
        return found, (time.perf_counter() - began) * 1000 / len(questions)

    db.execute("SET enable_indexscan = off")
    truth, slow = answers()
    print(f"measure everything: recall 100%, {slow:.1f} ms")
    db.execute("RESET enable_indexscan")
    for ef in (10, 40, 200):
        db.execute(f"SET hnsw.ef_search = {ef}")
        found, took = answers()
        recall = sum(len(a & b) for a, b in zip(truth, found)) / (10 * len(questions))
        print(f"ef_search {ef:3}: recall {recall:.0%}, {took:.1f} ms")
```

```text [নমুনা আউটপুট]
measure everything: recall 100%, 9.7 ms
ef_search  10: recall 94%, 0.4 ms
ef_search  40: recall 100%, 0.4 ms
ef_search 200: recall 100%, 1.0 ms
```

১০-এ দশজনের এক-দুজন বাদ পড়েন, ৪০-এ (ডিফল্ট) প্রায় সবাই ধরা পড়েন, আর সব মাপার চেয়ে অনেক দ্রুত। সংখ্যাগুলো **এই** বানানো ডেটার। আপনার ডেটায় অন্য হবে, তাই এই ২০ লাইনের মাপটি নিজে চালান।

(`prepare_threshold=None` কেন? psycopg বারবার আসা query prepare করে রাখে, আর তার plan-ও মনে রাখা হতে পারে। প্রথম দফার "index ছাড়া" plan পরের দফাগুলোতেও চলত, আর মাপ মিথ্যা হতো। আমারও প্রথমবার তা-ই হয়েছিল!)

### ৫. ছাঁকনির ফাঁদ

```sql
SET hnsw.iterative_scan = off;
SELECT count(*) AS got FROM (SELECT id FROM docs WHERE shop_id = 3 ORDER BY meaning <=> (SELECT meaning FROM docs WHERE id = 777) LIMIT 10) found;
RESET hnsw.iterative_scan;
SELECT count(*) AS got FROM (SELECT id FROM docs WHERE shop_id = 3 ORDER BY meaning <=> (SELECT meaning FROM docs WHERE id = 777) LIMIT 10) found;
```

```text [নমুনা আউটপুট]
SET
 got
-----
   1
(1 row)

RESET
 got
-----
  10
(1 row)
```

১০টি চেয়ে প্রথমবার প্রায় কিছুই এল না! Index আগে ৪০টি কাছের বিন্দু আনল, **তারপর** দোকান ৩ ছাঁকা হলো। একশো দোকানের একটির ভাগে পড়ে বড়জোর একটি।

`iterative_scan` চালু থাকলে ১০টি না মেলা পর্যন্ত সে আরও আনতে থাকে (একটি সীমা পর্যন্ত, `hnsw.max_scan_tuples`)। pgvector 1.0-এ এটি শুরু থেকেই চালু, 0.8-এ হাতে চালু করতে হয়, তারও আগে নেই। কোন version চালাচ্ছেন দেখে নিন: `SELECT extversion FROM pg_extension WHERE extname = 'vector'`।

## বলুন তো, vector, না শব্দ?

(ক) "INV-2026-00417" খোঁজা। (খ) "বৃষ্টির দিনে কী খাওয়া যায়"। (গ) দোকানের সব সাহায্যের পাতায় খোঁজা।

::: details উত্তর দেখুন
**ক: শব্দ।** Vector কাছাকাছি **অন্য** চালান এনে দেবে, বিপজ্জনক।
**খ: vector।** কোনো শব্দ মেলে না, অর্থ মেলে।
**গ: দুটিই (hybrid)।** দুই তালিকা মিলিয়ে, যেটি দুটিতেই ওপরে, সেটি আগে। নিচের কাজে।
:::

## সাধারণ ভুল

**১. "সবচেয়ে কাছের" মানেই "প্রাসঙ্গিক" ভাবা।** Vector **সবসময়** কিছু একটা দেয়, "জানি না" বলে না। দূরত্বের সীমা দিন।

**২. ছোট টেবিলে HNSW।** কয়েক হাজার সারিতে সব মাপাও কয়েক মিলিসেকেন্ড, আর **১০০%** ঠিক। Index তখনই, যখন মেপে লাগে।

**৩. Index আর query-র মাপ আলাদা।** Index `vector_cosine_ops`-এ, query `<->`-এ: index চুপচাপ বাদ।

## পাঁচ লাইনে সারাংশ

1. Embedding অর্থের মানচিত্রে ঠিকানা।
2. `ORDER BY meaning <=> প্রশ্ন LIMIT k`।
3. HNSW দ্রুত, কিন্তু "প্রায়" ঠিক। Recall মাপুন।
4. ছাঁকনি থাকলে `hnsw.iterative_scan` চালু আছে কি না দেখুন।
5. নাম, নম্বর, code: শব্দ ধরে। দুটি মিলিয়ে সবচেয়ে ভালো।

## নিজেকে যাচাই করুন

**১. ১০ লাখ লেখা, ১০২৪ সংখ্যা, প্রতিটি ৪ byte। কত জায়গা?**

::: details উত্তর
১০ লাখ × ৪ KB = প্রায় **৪ GB**, সঙ্গে প্রায় সমান index। দ্রুত থাকতে index memory-তে থাকা চাই। `halfvec` (২ byte) নিলে অর্ধেক, recall প্রায় একই।
:::

**২. আলাদা vector database কখন?**

::: details উত্তর
কোটি কোটি vector, বা সেকেন্ডে হাজার হাজার খোঁজা। তার আগে PostgreSQL-এ রাখলে `JOIN`, `WHERE`, transaction, backup সব এক জায়গায়, আর মোছা লেখা search-এ ভেসে থাকে না।
:::

## হাতে-কলমে

Hybrid খোঁজা লিখুন: `menu`-তে "ginger" শব্দে মেলা আর অর্থে কাছের, দুই তালিকা **RRF** দিয়ে মেলান (প্রতিটিতে নম্বর `1 / (60 + ক্রম)`, যোগ)।

::: details সমাধান
```sql
WITH by_word AS (
  SELECT name, row_number() OVER (ORDER BY ts_rank(to_tsvector('english', name), query) DESC, name) AS place
  FROM menu, websearch_to_tsquery('english', 'ginger') query WHERE to_tsvector('english', name) @@ query
), by_meaning AS (
  SELECT name, row_number() OVER (ORDER BY meaning <=> '[1.0, 0.1, 0.7]') AS place FROM menu
)
SELECT name, word.place AS word, near.place AS meaning, round(coalesce(1.0 / (60 + word.place), 0) + coalesce(1.0 / (60 + near.place), 0), 4) AS score
FROM by_word word FULL JOIN by_meaning near USING (name)
ORDER BY score DESC LIMIT 3;
```

```text [আউটপুট]
      name      | word | meaning | score
----------------+------+---------+--------
 ginger tea     |    2 |       1 | 0.0325
 ginger biscuit |    1 |       3 | 0.0323
 milk tea       |      |       2 | 0.0161
(3 rows)
```

RRF শুধু **ক্রম** দেখে, তাই দুই আলাদা ধরনের নম্বর এক মাপে আনার ঝামেলা নেই। পুরো RAG বানাতে [AI Engineer বই](/ai-engineer/)।
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- অর্থের মানচিত্রে "গলা ব্যথা" কোথায় পড়ে, কেন?
- Recall কী? কোন সেটিং বাড়ালে বাড়ে, দাম কী?
- চালানের নম্বর vector দিয়ে খুঁজবেন না কেন?
