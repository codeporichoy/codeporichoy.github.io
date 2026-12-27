# ২২. JSONB: টেবিলের ভেতরে নমনীয় ঘর

> **এই অধ্যায় শেষে পারবেন:** `jsonb` ঘরে লিখতে, খুঁজতে, index দিতে, আর বলতে কোন তথ্য সেখানে মানায় আর কোনটি নয়।
>
> **আগে জানা দরকার:** [Normalization](./normalization)
>
> **শুরু:** `play`

## গল্প দিয়ে শুরু

রিনা এখন চায়ের কাপ আর T-shirt-ও বেচেন। কাপের আছে আয়তন আর রং, T-shirt-এর মাপ আর কাপড়, বইয়ের পৃষ্ঠা। প্রতিটির জন্য আলাদা ঘর কাটলে ৩০টি ঘর, যার ২৭টি সবসময় ফাঁকা।

তাই খাতার শেষে একটি ঘর: **"অন্যান্য"**। যার যা দরকার, নামসহ লিখে রাখো। নাম, দাম, গুদাম কিন্তু আগের মতো আলাদা ঘরেই।

## সহজ করে ভাবুন: ড্রয়ার আর খাম

টেবিলের ঘরগুলো ড্রয়ার: প্রতিটিতে একটি জিনিস, নাম লেখা, পাহারা আছে। `jsonb` একটি খাম: ভেতরে যা খুশি, পাহারা নেই।

**নিয়ম:** যা দিয়ে **খোঁজেন, জোড়েন বা যোগ করেন**, তা ড্রয়ারে। যা শুধু **দেখান**, আর সারিতে সারিতে আলাদা, তা খামে।

## কোডে দেখি

### ১. রাখা আর তোলা

```sql
CREATE TABLE goods (
  id    int GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name  text NOT NULL,
  price int NOT NULL,
  extra jsonb NOT NULL DEFAULT '{}'
);
INSERT INTO goods (name, price, extra) VALUES
  ('mug', 250, '{"color": "blue", "ml": 300}'),
  ('t-shirt', 450, '{"color": "red", "sizes": ["S", "M"], "care": {"wash": "cold"}}'),
  ('notebook', 120, '{"pages": 200}');

SELECT name, extra->'color' AS json, extra->>'color' AS text, extra #>> '{care,wash}' AS wash, extra->'sizes'->>0 AS first_size FROM goods;
```

```text [আউটপুট]
CREATE TABLE
INSERT 0 3
   name   |  json  | text | wash | first_size
----------+--------+------+------+------------
 mug      | "blue" | blue |      |
 t-shirt  | "red"  | red  | cold | S
 notebook |        |      |      |
(3 rows)
```

`->` দেয় json (উদ্ধৃতি চিহ্নসহ), `->>` দেয় লেখা। না থাকলে `NULL`, error নয়। তুলনা করবেন `->>` দিয়ে।

`json` নামেও একটি type আছে, সেটি লেখাটি হুবহু রাখে আর প্রতিবার পড়তে হয়। **সবসময় `jsonb`**।

### ২. খোঁজা

```sql
SELECT name FROM goods WHERE extra @> '{"color": "red"}';
SELECT name FROM goods WHERE extra ? 'pages';
SELECT name FROM goods WHERE (extra->>'ml')::int > 200;
SELECT name FROM goods WHERE extra @> '{"sizes": ["M"]}';
```

```text [আউটপুট]
  name
---------
 t-shirt
(1 row)

   name
----------
 notebook
(1 row)

 name
------
 mug
(1 row)

  name
---------
 t-shirt
(1 row)
```

`@>` মানে "এর ভেতরে কি এটি আছে?", `?` মানে "এই চাবিটি কি আছে?"।

### ৩. বদলানো

```sql
UPDATE goods SET extra = extra || '{"color": "green", "gift": true}' WHERE name = 'mug' RETURNING extra;
UPDATE goods SET extra = jsonb_set(extra, '{care,iron}', '"no"') WHERE name = 't-shirt' RETURNING extra->'care';
UPDATE goods SET extra = extra - 'gift' WHERE name = 'mug' RETURNING extra;
```

```text [আউটপুট]
                    extra
---------------------------------------------
 {"ml": 300, "gift": true, "color": "green"}
(1 row)

UPDATE 1
            ?column?
--------------------------------
 {"iron": "no", "wash": "cold"}
(1 row)

UPDATE 1
             extra
-------------------------------
 {"ml": 300, "color": "green"}
(1 row)

UPDATE 1
```

`||` মেশায়, কিন্তু **শুধু ওপরের তলায়**। ভেতরের কিছু বদলাতে `jsonb_set`। আর একটি চাবি বদলালেও পুরো `jsonb`-টি নতুন করে লেখা হয়, তাই বিশাল খামে ঘন ঘন বদল দামি।

### ৪. Index

দশ লাখ জিনিসে `@>` প্রতিটি খাম খুলবে। GIN index খামের ভেতরের সূচিপত্র:

```sql
INSERT INTO goods (name, price, extra)
SELECT 'thing ' || n, 100, jsonb_build_object('color', (ARRAY['black', 'white', 'grey'])[1 + n % 3], 'code', n) FROM generate_series(1, 200000) n;
CREATE INDEX goods_extra ON goods USING gin (extra jsonb_path_ops);
CREATE INDEX goods_pages ON goods ((extra->>'pages'));
ANALYZE goods;
EXPLAIN (COSTS OFF) SELECT name FROM goods WHERE extra @> '{"code": 777}';
EXPLAIN (COSTS OFF) SELECT name FROM goods WHERE extra->>'pages' = '200';
```

```text [আউটপুট]
INSERT 0 200000
CREATE INDEX
CREATE INDEX
ANALYZE
                      QUERY PLAN
-------------------------------------------------------
 Bitmap Heap Scan on goods
   Recheck Cond: (extra @> '{"code": 777}'::jsonb)
   ->  Bitmap Index Scan on goods_extra
         Index Cond: (extra @> '{"code": 777}'::jsonb)
(4 rows)

                       QUERY PLAN
---------------------------------------------------------
 Index Scan using goods_pages on goods
   Index Cond: ((extra ->> 'pages'::text) = '200'::text)
(2 rows)
```

`jsonb_path_ops` ছোট আর দ্রুত, শুধু `@>` চেনে। একটি নির্দিষ্ট চাবি ধরেই খুঁজলে দ্বিতীয়টির মতো সাধারণ index আরও ছোট। ([GIN নিয়ে বিস্তারিত](./other-indexes))

### ৫. খামেও একটু পাহারা

```sql
ALTER TABLE goods ADD CONSTRAINT extra_is_sane CHECK (
  jsonb_typeof(extra) = 'object' AND (NOT extra ? 'ml' OR jsonb_typeof(extra->'ml') = 'number'));
INSERT INTO goods (name, price, extra) VALUES ('cup', 99, '{"ml": "300ml"}');
```

```text [আউটপুট]
ALTER TABLE
ERROR:  new row for relation "goods" violates check constraint "extra_is_sane"
DETAIL:  Failing row contains (200004, cup, 99, {"ml": "300ml"}).
```

### ৬. টেবিল থেকে JSON, আর উল্টো

এক query-তেই app-এর জন্য তৈরি উত্তর, আর বাইরের JSON থেকে সারি:

```sql
SELECT jsonb_agg(jsonb_build_object('name', name, 'price', price) ORDER BY price) AS menu FROM goods WHERE id <= 3;

SELECT * FROM JSON_TABLE('[{"item": "tea", "qty": 2}, {"item": "bun"}]', '$[*]'
  COLUMNS (line FOR ORDINALITY, item text PATH '$.item', qty int PATH '$.qty' DEFAULT 1 ON EMPTY)) AS lines;
```

```text [আউটপুট]
                                                  menu
--------------------------------------------------------------------------------------------------------
 [{"name": "notebook", "price": 120}, {"name": "mug", "price": 250}, {"name": "t-shirt", "price": 450}]
(1 row)

 line | item | qty
------+------+-----
    1 | tea  |   2
    2 | bun  |   1
(2 rows)
```

`JSON_TABLE` (PostgreSQL 17 থেকে) বাইরের JSON-কে সোজা টেবিল বানায়, আর `INSERT ... SELECT` দিয়ে ঢুকিয়ে ফেলা যায়।

## বলুন তো, ড্রয়ার, না খাম?

(ক) অর্ডারের মোট টাকা। (খ) Payment company-র পাঠানো পুরো উত্তর। (গ) মানুষের পছন্দ: রাতের রং, ভাষা, অক্ষরের মাপ।

::: details উত্তর দেখুন
**ক: ড্রয়ার।** যোগ করবেন, তুলনা করবেন।
**খ: খাম।** গড়ন অন্যের হাতে, লাগবে শুধু ঝামেলার দিন। তবে `transaction_id`-টি ড্রয়ারেও রাখুন।
**গ: খাম।** শুধু পড়ে দেখানো, চাবি বাড়তেই থাকে।
:::

## সাধারণ ভুল

**১. সবকিছু এক `jsonb`-তে, "schema-র ঝামেলা নেই"।** ছয় মাস পরে `price`, `Price` আর `"৮০"` তিনটিই পাবেন। Schema যায়নি, লুকিয়েছে।

**২. খামের ভেতরে অন্য টেবিলের `id`।** Foreign key বসে না, ভূত জন্মায়।

**৩. `extra->'color' = 'red'`।** Error, কারণ বাঁ দিকে json। `->>` লিখুন, বা `@>`।

## পাঁচ লাইনে সারাংশ

1. খোঁজা, জোড়া, যোগের জিনিস ড্রয়ারে, বাকি খামে।
2. `->` json, `->>` লেখা, `@>` ভেতরে আছে কি।
3. `||` শুধু ওপরের তলা মেশায়, গভীরে `jsonb_set`।
4. GIN index, বা এক চাবির সাধারণ index।
5. খামেও `CHECK` বসানো যায়।

## নিজেকে যাচাই করুন

**১. `{"a": 1, "a": 2}` রাখলে কী থাকে?**

::: details উত্তর
`jsonb`-তে শুধু শেষেরটি, `{"a": 2}`। চাবির ক্রম আর ফাঁকাও থাকে না। হুবহু লেখাটি দরকার হলে (যেমন সই যাচাই) `text`-এ রাখুন।
:::

**২. খামের একটি চাবি এখন রোজ খোঁজা হয়। কী করবেন?**

::: details উত্তর
ড্রয়ারে তুলুন। সহজ পথ generated column: `color text GENERATED ALWAYS AS (extra->>'color') STORED`, তার ওপর index। App একটুও বদলাতে হয় না, পরে ধীরে সরানো যায়।
:::

## হাতে-কলমে

প্রতি `color`-এ কয়টি জিনিস (রং না থাকলে `none`), আর সব `sizes` আলাদা আলাদা সারিতে।

::: details সমাধান
```sql
SELECT coalesce(extra->>'color', 'none') AS color, count(*) FROM goods GROUP BY 1 ORDER BY 2 DESC, 1;
SELECT name, size FROM goods, jsonb_array_elements_text(extra->'sizes') AS size;
```

```text [আউটপুট]
 color | count
-------+-------
 grey  | 66667
 white | 66667
 black | 66666
 green |     1
 none  |     1
 red   |     1
(6 rows)

  name   | size
---------+------
 t-shirt | S
 t-shirt | M
(2 rows)
```
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- ড্রয়ার আর খামের নিয়মটি কী?
- `->` আর `->>`-এর তফাত কোথায় ভোগায়?
- "Schema যায়নি, লুকিয়েছে" মানে কী?
