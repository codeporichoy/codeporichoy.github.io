# ৪৪. লেখার ভেতরে খোঁজা

> **এই অধ্যায় শেষে পারবেন:** PostgreSQL-এ full text search বানাতে, ফল ভালো থেকে খারাপে সাজাতে, বানান ভুল সামলাতে, আর বাংলার সীমাগুলো জেনে পথ বাছতে।
>
> **আগে জানা দরকার:** [অন্য index](./other-indexes)
>
> **শুরু:** `play`

## গল্প দিয়ে শুরু

মিতুর ৫০০ রেসিপির খাতা। "আদা চা" কোথায়? একটি একটি করে পাতা উল্টালে আধা ঘণ্টা।

রেসিপি বইয়ের পেছনে যেমন **নির্ঘণ্ট** থাকে: "আদা: ১২, ৪৭, ৮৮", "চা: ৩, ৪৭, ৯০"। দুই তালিকায় মিল **৪৭**। দুই সেকেন্ড।

## সহজ করে ভাবুন

Full text search তিন ধাপে:

1. লেখাকে **শব্দে** ভাঙা, আর শব্দকে মূল রূপে আনা (`boiling`, `boiled` → `boil`), ফেলনা শব্দ (`the`) বাদ। ফল: `tsvector`।
2. প্রশ্নকেও তা-ই: `tsquery`।
3. নির্ঘণ্ট (GIN index) থেকে মিল, তারপর **কতটা ভালো মিল** তা দিয়ে সাজানো।

## কোডে দেখি

```sql
CREATE TABLE recipes (id int GENERATED ALWAYS AS IDENTITY PRIMARY KEY, title text NOT NULL, body text NOT NULL);
INSERT INTO recipes (title, body) VALUES
  ('Ginger tea', 'Boil water with crushed ginger, add tea leaves and milk.'),
  ('Lemon tea', 'Boiling water, tea, a slice of lemon. No milk!'),
  ('Milk cake', 'Mix milk, flour and eggs. Bake for forty minutes.'),
  ('Ginger biscuits', 'Flour, butter, ginger. Good with a cup of tea.'),
  ('Cold coffee', 'Blend coffee, ice and milk.');
```

### ১. শব্দ ভাঙা

```sql
SELECT to_tsvector('english', 'Boiling the leaves, then boiled again');
SELECT websearch_to_tsquery('english', 'ginger tea -milk "forty minutes" or cake');
```

```text [আউটপুট]
     to_tsvector
---------------------
 'boil':1,5 'leav':3
(1 row)

                   websearch_to_tsquery
-----------------------------------------------------------
 'ginger' & 'tea' & !'milk' & 'forti' <-> 'minut' | 'cake'
(1 row)
```

`boil` একবার, দুই জায়গার নম্বরসহ। `the` আর `then` নেই। আর `websearch_to_tsquery` মানুষের লেখা খোঁজার ভাষা বোঝে: `-` মানে বাদ, `"..."` মানে পাশাপাশি, `or`। ভুল লেখাতেও error দেয় না, তাই user-এর লেখা সোজা এখানে।

### ২. জমা রাখা, index, সাজানো

```sql
ALTER TABLE recipes ADD COLUMN words tsvector
  GENERATED ALWAYS AS (setweight(to_tsvector('english', title), 'A') || setweight(to_tsvector('english', body), 'B')) STORED;
CREATE INDEX recipes_words ON recipes USING gin (words);

SELECT title, round(ts_rank(words, query)::numeric, 3) AS score,
       ts_headline('english', body, query, 'StartSel=[, StopSel=], MaxWords=8, MinWords=4') AS piece
FROM recipes, websearch_to_tsquery('english', 'ginger tea') query
WHERE words @@ query
ORDER BY score DESC;
```

```text [আউটপুট]
ALTER TABLE
CREATE INDEX
      title      | score |               piece
-----------------+-------+------------------------------------
 Ginger tea      | 0.999 | [ginger], add [tea] leaves
 Ginger biscuits | 0.507 | [ginger]. Good with a cup of [tea]
(2 rows)
```

শিরোনামের মিল (`A`) ভেতরের মিলের (`B`) চেয়ে ভারী। তাই "Ginger tea" ওপরে। `STORED` ঘর নিজে নিজে নতুন হয়, কেউ `body` বদলালেই।

`ts_headline` ধীর, পুরো লেখা আবার পড়ে। তাই আগে `LIMIT`, তারপর শুধু ওই কটিতে।

### ৩. বানান ভুল: trigram

"giner" লিখলে full text কিছু পায় না। **Trigram** শব্দকে তিন অক্ষরের টুকরোয় ভাঙে, আর টুকরোর মিল গোনে:

```sql
CREATE EXTENSION pg_trgm;
SELECT show_trgm('tea');
SELECT count(*) AS exact_hits FROM recipes WHERE words @@ websearch_to_tsquery('english', 'giner');
SET pg_trgm.word_similarity_threshold = 0.4;              -- 0.6 by default, strict for short words
SELECT title, round(word_similarity('giner', title)::numeric, 2) AS likeness
FROM recipes WHERE 'giner' <% title ORDER BY likeness DESC, title;
```

```text [আউটপুট]
CREATE EXTENSION
        show_trgm
-------------------------
 {"  t"," te","ea ",tea}
(1 row)

 exact_hits
------------
          0
(1 row)

SET
      title      | likeness
-----------------+----------
 Ginger biscuits |     0.50
 Ginger tea      |     0.50
(2 rows)
```

`%` পুরো লেখা মেলায়, `<%` লেখার ভেতরের **সবচেয়ে কাছের শব্দ**। বড় টেবিলে `USING gin (title gin_trgm_ops)`, একই index `ILIKE '%...%'`-ও দ্রুত করে। আর "সবচেয়ে কাছের ৫টি"-র জন্য GiST: `ORDER BY title <-> 'giner' LIMIT 5`।

### ৪. বাংলা

```sql
SELECT to_tsvector('simple', 'রিনার দোকানে আদা চা, চায়ের সাথে বিস্কুট');
SELECT to_tsvector('simple', 'রিনার দোকানে আদা চা, চায়ের সাথে বিস্কুট') @@ plainto_tsquery('simple', 'চা') AS cha,
       to_tsvector('simple', 'এক কাপ চায়ের গল্প') @@ plainto_tsquery('simple', 'চা') AS chayer;
SELECT round(word_similarity('বিসকুট', 'চায়ের সাথে বিস্কুট')::numeric, 2) AS likeness;
```

```text [নমুনা আউটপুট]
                           to_tsvector
------------------------------------------------------------------
 'আদা':3 'চা':4 'চায়ের':5 'দোকানে':2 'বিস্কুট':7 'রিনার':1 'সাথে':6
(1 row)

 cha | chayer
-----+--------
 t   | f
(1 row)

 likeness
----------
     0.50
(1 row)
```

বাংলা **ভাঙতে** পারে, কিন্তু **মূল রূপে** আনতে পারে না: "চা" খুঁজে "চায়ের" মিলল না। PostgreSQL-এ তৈরি বাংলা অভিধান নেই (হিন্দি, নেপালি আছে)। তিনটি পথ:

- **Trigram**: "বিসকুট" লিখলেও "বিস্কুট"-এর কাছাকাছি পায়। ছোট শব্দে (চা) দুর্বল।
- **শুরু মেলানো**: `to_tsquery('simple', 'চা:*')` "চা", "চায়ের" দুটিই ধরে, "চাবি"-ও!
- **অর্থ ধরে**: পরের অধ্যায়, embedding। বাংলায় প্রায়ই এটিই সবচেয়ে ভালো।

একটি লুকানো ফাঁদ: "য়" দুভাবে লেখা যায়, এক অক্ষরে বা `য` + `়`। চোখে এক, computer-এ আলাদা। রাখার আর খোঁজার **দুই দিকেই** `normalize(text, NFC)`।

## কখন আলাদা search server?

| PostgreSQL যথেষ্ট | Elasticsearch, Meilisearch ইত্যাদি |
| --- | --- |
| কয়েক লাখ থেকে কোটি লেখা, সাধারণ খোঁজা | খোঁজাই যখন পণ্য: জটিল সাজানো, facet, নিজের ভাষার analyzer |
| সবসময় টাটকা, আলাদা কিছু চালানো নেই | আলাদা server, আলাদা কপি, কিছুটা দেরি |

শুরু PostgreSQL-এ। কপি রাখার ঝামেলা যেদিন লাভের চেয়ে ছোট হবে, সেদিন সরান।

## বলুন তো, কোন হাতিয়ার?

(ক) ফোন নম্বরের শেষ চার সংখ্যা দিয়ে খোঁজা। (খ) ব্লগে "docker volume permission"। (গ) শহরের নাম লিখতে লিখতে পরামর্শ, ভুল বানানেও।

::: details উত্তর দেখুন
**ক:** উল্টো করা লেখার B-tree (`reverse(phone) text_pattern_ops`), বা `right(phone, 4)`-এ index।
**খ:** full text, ranking-সহ।
**গ:** trigram।
:::

## সাধারণ ভুল

**১. Query-র ভাষা আর index-এর ভাষা আলাদা।** `to_tsvector('english', ...)` রেখে `'simple'` দিয়ে খুঁজলে `boiling` আর `boil` মেলে না।

**২. `to_tsquery(user_text)`।** দুটি শব্দের মাঝে `&` না থাকলে syntax error। `websearch_to_tsquery` নিন।

**৩. এক অক্ষর লিখতেই খোঁজা।** এক-দুই অক্ষরের trigram index-এ কাজে আসে না, পুরো টেবিল পড়ে। তিন অক্ষর থেকে শুরু, আর লেখা থামলে তবে query।

## পাঁচ লাইনে সারাংশ

1. `tsvector` লেখার নির্ঘণ্ট, `tsquery` প্রশ্ন।
2. জমা রাখুন `GENERATED` ঘরে, GIN index দিন।
3. `setweight` আর `ts_rank` দিয়ে সাজান।
4. বানান ভুলে trigram।
5. বাংলায় `simple` + trigram + `normalize`।

## নিজেকে যাচাই করুন

**১. `ts_rank` কি জানে কোন শব্দ দুর্লভ?**

::: details উত্তর
না। সে শুধু ওই লেখাটি দেখে, সব লেখার হিসাব রাখে না। BM25 (Elasticsearch-এর ডিফল্ট) দুর্লভ শব্দকে দাম দেয়, তাই "tea ginger"-এ `ginger`-কে বেশি গুরুত্ব দিত। PostgreSQL-এ BM25-এর জন্য আলাদা extension আছে।
:::

**২. "সস্তা নাশতা" লিখলে "samosa" আসবে?**

::: details উত্তর
না, কোনো শব্দ মেলে না। এখানে মেলে **অর্থ**। তার জন্য পরের অধ্যায়, [vector](./vectors)।
:::

## হাতে-কলমে

একটি query-তে দুটিই করুন: আগে full text, কিছু না পেলে trigram-এর পরামর্শ। "giner tea" আর "lemon" দিয়ে দেখান।

::: details সমাধান
```sql
PREPARE find(text) AS
WITH exact AS (
  SELECT title, 'exact' AS how, ts_rank(words, query) AS score
  FROM recipes, websearch_to_tsquery('english', $1) query WHERE words @@ query
), near AS (
  SELECT title, 'did you mean' AS how, similarity(title, $1) AS score
  FROM recipes WHERE title % $1 AND NOT EXISTS (SELECT 1 FROM exact)
)
SELECT title, how FROM (SELECT * FROM exact UNION ALL SELECT * FROM near) all_hits ORDER BY score DESC LIMIT 3;

EXECUTE find('lemon');
EXECUTE find('giner tea');
```

```text [আউটপুট]
PREPARE
   title   |  how
-----------+-------
 Lemon tea | exact
(1 row)

   title    |     how
------------+--------------
 Ginger tea | did you mean
(1 row)
```
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- রেসিপি বইয়ের নির্ঘণ্ট আর GIN index-এর মিল?
- Full text আর trigram: কোনটি কোন সমস্যার?
- "য়"-এর ফাঁদটি কী?
