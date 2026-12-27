# ১৬. Primary key: সংখ্যা, না UUID?

> **এই অধ্যায় শেষে পারবেন:** প্রতিটি টেবিলের জন্য ঠিক primary key বাছতে, আর `bigint` ও `uuidv7`-এর লাভ-ক্ষতি মেপে বলতে।
>
> **আগে জানা দরকার:** [Type](./types)
>
> **শুরু:** `play`

## গল্প দিয়ে শুরু

দোকানে তিনজন Salma। রিনা প্রথমে লিখলেন "Salma, লাল শাড়ি"। পরদিন তিনি নীল শাড়ি পরে এলেন। তারপর লিখলেন ফোন নম্বর। ছয় মাস পরে নম্বর বদলাল, আর পুরোনো নম্বরটি এখন **অন্য কারও**।

শেষে রিনা একটি কার্ড দিলেন: **নম্বর ৪৭**। এর কোনো মানে নেই, তাই বদলানোর কারণও নেই।

## সহজ করে ভাবুন: ভালো পরিচয়ের তিন গুণ

Primary key হলো একটি সারির পরিচয়। তিনটি গুণ চাই:

1. **একজনেরই**: দুজনের এক হবে না।
2. **সবসময় আছে**: `NULL` নয়।
3. **কখনো বদলায় না**।

নাম প্রথমটিতে ফেল। ফোন আর email তৃতীয়টিতে। তাই অর্থহীন একটি নম্বর (**surrogate key**) সাধারণত সেরা, আর ফোন বা email-এ আলাদা `UNIQUE`।

## কোডে দেখি

### ১. IDENTITY

```sql
CREATE TABLE guests (
  id    bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name  text NOT NULL,
  phone text NOT NULL UNIQUE
);
INSERT INTO guests (name, phone) VALUES ('Salma', '01711000001'), ('Salma', '01711000002') RETURNING id, name;
INSERT INTO guests (id, name, phone) VALUES (3, 'Salma', '01711000003');
INSERT INTO guests (name, phone) VALUES ('Salma', '01711000001');
```

```text [আউটপুট]
CREATE TABLE
 id | name
----+-------
  1 | Salma
  2 | Salma
(2 rows)

INSERT 0 2
ERROR:  cannot insert a non-DEFAULT value into column "id"
DETAIL:  Column "id" is an identity column defined as GENERATED ALWAYS.
HINT:  Use OVERRIDING SYSTEM VALUE to override.
ERROR:  duplicate key value violates unique constraint "guests_phone_key"
DETAIL:  Key (phone)=(01711000001) already exists.
```

`ALWAYS` মানে নিজে হাতে `id` বসানো যাবে না, তাই নম্বরের যন্ত্রটির সঙ্গে ঝগড়া হবে না। পুরোনো code-এ দেখবেন `serial`, একই কাজের আগের রূপ। নতুন টেবিলে `IDENTITY`।

### ২. UUID: যে নম্বর যে কেউ বানাতে পারে

ধরুন তিনটি শাখা, internet মাঝে মাঝে যায়। প্রতিটি নিজে নিজে অর্ডার নম্বর দেবে, পরে মিলবে, আর কোনো দুটি এক হবে না। এখানেই UUID, ১২৮ bit-এর একটি সংখ্যা:

```sql
SELECT uuidv4(), uuidv7();
SELECT uuid_extract_version(uuidv7()) AS version, uuid_extract_timestamp(uuidv7()) > now() - interval '1 minute' AS made_now;
```

```text [নমুনা আউটপুট]
                uuidv4                |                uuidv7
--------------------------------------+--------------------------------------
 9e9cbbfc-e365-4371-a055-454261aece60 | 01a2b659-6482-78e8-a97f-6e97500f4ddc
(1 row)

 version | made_now
---------+----------
       7 | t
(1 row)
```

`v4` পুরোটা এলোমেলো। `v7`-এর শুরুতে **সময়**, বাকিটা এলোমেলো। তাই পরে বানানোটি বড়।

### ৩. ক্রম কেন জরুরি: মেপে দেখি

Index হলো সাজানো বই ([অধ্যায় ২৫](./btree))। ক্রমে আসা চাবি বসে শেষ পাতায়। এলোমেলো চাবি বসে যেকোনো পাতায়, পাতা ছিঁড়ে জায়গা করতে হয়:

```sql
CREATE TABLE by_number (id bigint PRIMARY KEY);
CREATE TABLE by_v7 (id uuid PRIMARY KEY);
CREATE TABLE by_v4 (id uuid PRIMARY KEY);
\timing on
INSERT INTO by_number SELECT n FROM generate_series(1, 1000000) n;
INSERT INTO by_v7 SELECT uuidv7() FROM generate_series(1, 1000000);
INSERT INTO by_v4 SELECT uuidv4() FROM generate_series(1, 1000000);
\timing off
SELECT relname AS index, pg_size_pretty(pg_relation_size(oid)) AS size FROM pg_class WHERE relname LIKE 'by_%_pkey' ORDER BY pg_relation_size(oid);
```

```text [নমুনা আউটপুট]
CREATE TABLE
CREATE TABLE
CREATE TABLE
Timing is on.
INSERT 0 1000000
Time: 1483.522 ms (00:01.484)
INSERT 0 1000000
Time: 3057.508 ms (00:03.058)
INSERT 0 1000000
Time: 4405.504 ms (00:04.406)
Timing is off.
     index      | size
----------------+-------
 by_number_pkey | 21 MB
 by_v7_pkey     | 30 MB
 by_v4_pkey     | 39 MB
(3 rows)
```

দশ লাখ সারিতে `v4`-এর index `v7`-এর চেয়ে প্রায় ৩০% বড়, কারণ ছেঁড়া পাতাগুলো আধখালি থাকে। ঢোকাতেও বেশি সময়। আপনার computer-এ সংখ্যা আলাদা হবে, ক্রমটি একই থাকবে।

এখানে পুরো index memory-তে এঁটে যায়, তাই তফাত এটুকুই। টেবিল memory ছাড়ালে `v4` প্রতিটি `INSERT`-এ disk-এর আলাদা পাতা চায়, আর তখন তফাত অনেক বাড়ে।

### ৪. দুই ঘর মিলিয়ে চাবি

`order_lines`-এ একটি অর্ডারে একটি জিনিস একবারই। তার পরিচয় দুটি ঘর **মিলে**:

```sql
CREATE TABLE order_lines (order_id bigint, item_id bigint, qty int NOT NULL, PRIMARY KEY (order_id, item_id));
INSERT INTO order_lines VALUES (1, 4, 2), (1, 5, 1), (2, 4, 1);
INSERT INTO order_lines VALUES (1, 4, 9);
```

```text [আউটপুট]
CREATE TABLE
INSERT 0 3
ERROR:  duplicate key value violates unique constraint "order_lines_pkey"
DETAIL:  Key (order_id, item_id)=(1, 4) already exists.
```

দুই অনেকের মাঝের টেবিলে এটিই স্বাভাবিক, আলাদা `id` লাগে না। আর এই চাবি "একই জিনিস দুবার" ভুলটিও ঠেকায়।

## কোনটি বাছবেন

| অবস্থা | চাবি |
| --- | --- |
| এক database, সাধারণ app | `bigint IDENTITY` |
| Offline, অনেক শাখা, বা app নিজে id বানাবে | `uuidv7()` |
| বাইরের মানুষ URL-এ দেখবে | ভেতরে `bigint`, বাইরে আলাদা একটি এলোমেলো `public_id` |
| দুই টেবিলের মাঝের টেবিল | দুই চাবি মিলে |

তৃতীয় সারিটি কেন? `/orders/1041` দেখে প্রতিযোগী বোঝে মোট কত অর্ডার, আর কেউ ১০৪২ লিখে চেষ্টা করে। তবে id লুকানো **নিরাপত্তা নয়**, আসল পাহারা "এই অর্ডারটি কি আপনার?" যাচাই। আর `uuidv7`-এ বানানোর সময়টি পড়া যায়, সেটি গোপন হলে `v4`।

## বলুন তো, ভালো চাবি?

(ক) দেশের জন্য `'BD'`। (খ) জাতীয় পরিচয়পত্রের নম্বর। (গ) `(guest_name, day)`।

::: details উত্তর দেখুন
**ক: চলে।** ছোট, আন্তর্জাতিক নিয়মে বাঁধা, প্রায় কখনো বদলায় না। এমন **natural key** ভালো, join ছাড়াই পড়া যায়।
**খ: না।** ভুল লেখা হয়, সবার থাকে না, আর গোপন তথ্য সব টেবিলে ছড়িয়ে পড়ে।
**গ: না।** এক দিনে দুজন Salma।
:::

## সাধারণ ভুল

**১. Primary key ছাড়া টেবিল।** হুবহু এক দুটি সারির একটি মুছতে পারবেন না, আর [logical replication](./upgrades)-ও আটকাবে।

**২. UUID-কে `text` ঘরে রাখা।** `uuid` type ১৬ byte, `text`-এ ৩৭। প্রতিটি index আর foreign key-তে সেই দাম।

**৩. চাবিতে অর্থ ভরা।** `MIR-2026-0047`-এ শাখা আর বছর। শাখা বদলালে? এমন নম্বর মানুষের জন্য আলাদা ঘরে রাখুন।

## পাঁচ লাইনে সারাংশ

1. চাবি: অনন্য, সবসময় আছে, বদলায় না।
2. ডিফল্ট `bigint GENERATED ALWAYS AS IDENTITY`।
3. অনেক জায়গায় id বানাতে হলে `uuidv7`, `v4` নয়।
4. ফোন, email: `UNIQUE`, চাবি নয়।
5. মাঝের টেবিলে দুই চাবি মিলে।

## নিজেকে যাচাই করুন

**১. ২১৪ কোটির ভয়ে সবখানে `bigint` নিলে জায়গা নষ্ট হয় না?**

::: details উত্তর
সারি প্রতি ৪ byte, দশ লাখে ৪ MB। প্রায়ই পাশের ঘরের সাজানোর ফাঁকে সেটুকুও লাগে না। আর চালু টেবিলে `int` থেকে `bigint` বদলানো মানে পুরো টেবিল নতুন করে লেখা। সস্তা বীমা।
:::

**২. `id`-তে ফাঁক দেখে হিসাবরক্ষক চিন্তিত: "১০৪২ কোথায় গেল?"**

::: details উত্তর
কেউ মোছেনি, একটি `INSERT` ব্যর্থ বা `ROLLBACK` হয়েছিল ([অধ্যায় ৫](./changing-data))। চালানের নম্বরে আইন যদি ফাঁক নিষেধ করে, তাহলে আলাদা একটি গণনার সারি lock করে নম্বর দিন, আর জানুন সেখানে সবাই লাইনে দাঁড়াবে।
:::

## হাতে-কলমে

`cards` টেবিল বানান: ভেতরের `id`, বাইরের জন্য এলোমেলো `public_id` (নিজে বসবে), আর অতিথির ফোন, একজনের একটিই কার্ড। একটি ঢুকিয়ে দেখান `public_id` দিয়ে খোঁজা যায়।

::: details সমাধান
```sql
CREATE TABLE cards (
  id        bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  public_id uuid NOT NULL DEFAULT uuidv4() UNIQUE,
  phone     text NOT NULL UNIQUE
);
INSERT INTO cards (phone) VALUES ('01711000001');
SELECT c.id, c.phone FROM cards c WHERE c.public_id = (SELECT public_id FROM cards LIMIT 1);
```

```text [আউটপুট]
CREATE TABLE
INSERT 0 1
 id |    phone
----+-------------
  1 | 01711000001
(1 row)
```

বাইরেরটি `v4`, কারণ কার্ড কবে বানানো তা অচেনা কারও জানার দরকার নেই।
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- ভালো চাবির তিন গুণ?
- `v7` কেন `v4`-এর চেয়ে index-এর জন্য ভালো?
- মাঝের টেবিলের চাবি কেমন হয়?
