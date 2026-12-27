# ১৭. সম্পর্ক ও foreign key

> **এই অধ্যায় শেষে পারবেন:** এক-এক, এক-অনেক আর অনেক-অনেক সম্পর্ক টেবিলে বসাতে, আর মুছলে কী হবে তা আগে থেকে ঠিক করতে।
>
> **আগে জানা দরকার:** [Primary key](./keys), [JOIN](./joins)
>
> **শুরু:** `play`

## গল্প দিয়ে শুরু

তুহিন পুরোনো অতিথির তালিকা থেকে "Karim, নম্বর ৩" মুছে দিল। সন্ধ্যায় রিনা দেখলেন অর্ডারের খাতায় লেখা "অতিথি ৩, বাকি ২০০ টাকা"। কে এই ৩? কেউ জানে না। দুইশো টাকা এখন একটি **ভূতের** কাছে পাওনা।

Foreign key ভূত হতে দেয় না।

## সহজ করে ভাবুন: সুতোটা কোন দিকে বাঁধা

সম্পর্ক তিন রকম। চেনার প্রশ্ন দুটি: "একজনের কয়টি?" আর উল্টো দিকে "একটির কয়জন?"

| সম্পর্ক | উদাহরণ | সুতো কোথায় |
| --- | --- | --- |
| এক-অনেক | অতিথি → অর্ডার | **অনেকের** দিকে: `orders.guest_id` |
| অনেক-অনেক | অর্ডার ↔ জিনিস | **মাঝখানে** একটি টেবিল |
| এক-এক | অতিথি → সদস্য কার্ড | যেটি না-ও থাকতে পারে তার দিকে, `UNIQUE`-সহ |

"অনেকের" দিকে কেন? অতিথির সারিতে "আমার অর্ডার: ১, ৪, ৭..." লিখতে গেলে একটি ঘরে তালিকা লাগত। অর্ডারের সারিতে "আমার অতিথি: ১" লিখতে একটি সংখ্যাই যথেষ্ট।

## কোডে দেখি

### ১. এক-অনেক

```sql
CREATE TABLE guests (id int PRIMARY KEY, name text NOT NULL);
CREATE TABLE orders (id int PRIMARY KEY, guest_id int NOT NULL REFERENCES guests, taka int NOT NULL);
INSERT INTO guests VALUES (1, 'Mitu'), (3, 'Karim');
INSERT INTO orders VALUES (10, 3, 200);

INSERT INTO orders VALUES (11, 99, 50);
DELETE FROM guests WHERE id = 3;
```

```text [আউটপুট]
CREATE TABLE
CREATE TABLE
INSERT 0 2
INSERT 0 1
ERROR:  insert or update on table "orders" violates foreign key constraint "orders_guest_id_fkey"
DETAIL:  Key (guest_id)=(99) is not present in table "guests".
ERROR:  update or delete on table "guests" violates foreign key constraint "orders_guest_id_fkey" on table "orders"
DETAIL:  Key (id)=(3) is still referenced from table "orders".
```

ভূতের নামে অর্ডার নয়, আর অর্ডার থাকতে মানুষ উধাও নয়। দুই দিকেই পাহারা।

### ২. মুছলে কী হবে, তিনটি পথ

```sql
CREATE TABLE cards    (guest_id int PRIMARY KEY REFERENCES guests ON DELETE CASCADE, points int NOT NULL);
CREATE TABLE feedback (id int PRIMARY KEY, guest_id int REFERENCES guests ON DELETE SET NULL, words text NOT NULL);
INSERT INTO cards VALUES (1, 50);
INSERT INTO feedback VALUES (1, 1, 'Great tea!');

DELETE FROM guests WHERE id = 1;
SELECT count(*) AS cards_left FROM cards;
SELECT * FROM feedback;
```

```text [আউটপুট]
CREATE TABLE
CREATE TABLE
INSERT 0 1
INSERT 0 1
DELETE 1
 cards_left
------------
          0
(1 row)

 id | guest_id |   words
----+----------+------------
  1 |          | Great tea!
(1 row)
```

| লিখলে | মূলটি মুছলে | কখন |
| --- | --- | --- |
| কিছু না (`NO ACTION`) | আটকায় | টাকা, অর্ডার, ইতিহাস |
| `ON DELETE CASCADE` | সঙ্গে সঙ্গে মোছে | যা **একা অর্থহীন**: কার্ড, অর্ডারের লাইন |
| `ON DELETE SET NULL` | সুতো খুলে রাখে | যা একাই মূল্যবান: মতামত |

সন্দেহ হলে আটকানোটাই রাখুন। `CASCADE` শিকলের মতো: এক অতিথি → অর্ডার → লাইন → payment, এক `DELETE`-এ সব।

`cards`-এর `guest_id` একই সঙ্গে primary key আর foreign key। এটিই পরিষ্কার এক-এক: একজনের দুটি কার্ড অসম্ভব।

### ৩. অনেক-অনেক

একটি জিনিসে অনেক উপকরণ, একটি উপকরণ অনেক জিনিসে:

```sql
CREATE TABLE items (id int PRIMARY KEY, name text NOT NULL);
CREATE TABLE ingredients (id int PRIMARY KEY, name text NOT NULL);
CREATE TABLE recipes (
  item_id       int REFERENCES items ON DELETE CASCADE,
  ingredient_id int REFERENCES ingredients,
  grams         int NOT NULL CHECK (grams > 0),
  PRIMARY KEY (item_id, ingredient_id)
);
INSERT INTO items VALUES (1, 'milk tea'), (2, 'cake');
INSERT INTO ingredients VALUES (1, 'milk'), (2, 'sugar'), (3, 'tea leaf');
INSERT INTO recipes VALUES (1, 1, 100), (1, 2, 10), (1, 3, 5), (2, 1, 40), (2, 2, 60);

SELECT g.name, string_agg(i.name || ' ' || r.grams || 'g', ', ' ORDER BY i.name) AS used_in
FROM ingredients g JOIN recipes r ON r.ingredient_id = g.id JOIN items i ON i.id = r.item_id
GROUP BY g.id ORDER BY g.id;
```

```text [আউটপুট]
CREATE TABLE
CREATE TABLE
CREATE TABLE
INSERT 0 2
INSERT 0 3
INSERT 0 5
   name   |         used_in
----------+-------------------------
 milk     | cake 40g, milk tea 100g
 sugar    | cake 60g, milk tea 10g
 tea leaf | milk tea 5g
(3 rows)
```

মাঝের টেবিলটি শুধু সুতো নয়। `grams` কার? দুধেরও নয়, চায়েরও নয়, **দুজনের সম্পর্কের**। তাই সেটি মাঝখানে।

### ৪. যে index নিজে থেকে আসে না

`guests` থেকে একজন মুছতে গেলে database-কে দেখতে হয় `orders`-এ তাঁর কিছু আছে কি না। PostgreSQL foreign key ঘরে **নিজে থেকে index বানায় না**:

```sql
SELECT tablename, indexname FROM pg_indexes WHERE schemaname = 'public' AND tablename IN ('orders', 'recipes') ORDER BY 1, 2;
CREATE INDEX ON orders (guest_id);
```

```text [আউটপুট]
 tablename |  indexname
-----------+--------------
 orders    | orders_pkey
 recipes   | recipes_pkey
(2 rows)

CREATE INDEX
```

`orders.guest_id`-তে কিছু ছিল না। বড় টেবিলে এর মানে প্রতিটি `DELETE FROM guests` পুরো `orders` পড়ে, আর "এই অতিথির অর্ডার" খোঁজাও ধীর। **প্রায় প্রতিটি foreign key ঘরে একটি index দিন।** (MySQL নিজে দেয়।)

## বলুন তো, কোন সম্পর্ক?

(ক) ছাত্র আর ক্লাস। (খ) মানুষ আর তাঁর পাসপোর্ট। (গ) কর্মচারী আর তাঁর বস।

::: details উত্তর দেখুন
**ক: অনেক-অনেক।** মাঝে `enrollments`, সেখানে নম্বর আর তারিখ।
**খ: এক-এক মনে হয়, আসলে এক-অনেক।** মেয়াদ ফুরোলে নতুন পাসপোর্ট আসে, পুরোনোটির ইতিহাস লাগে। "এখন এক" আর "সবসময় এক" এক কথা নয়।
**গ: নিজের সঙ্গে এক-অনেক।** `manager_id int REFERENCES staff`। সবার ওপরের জনের `NULL`।
:::

## সাধারণ ভুল

**১. "App তো যাচাই করছেই, foreign key লাগবে না।"** দ্বিতীয় app, একটি script, হাতে চালানো একটি query, বা একসাথে দুটি request। এক বছর পরে ভূত গুনে দেখুন।

**২. তালিকা এক ঘরে:** `item_ids = '1,4,7'`। Join নেই, পাহারা নেই, ৪ নম্বর মুছলে কেউ জানে না।

**৩. একটি ঘর, দুই টেবিলের দিকে:** `parent_id` আর `parent_type = 'order' বা 'guest'`। Foreign key বসানো যায় না। বরং দুটি আলাদা ঘর, আর `CHECK (num_nonnulls(order_id, guest_id) = 1)`।

## পাঁচ লাইনে সারাংশ

1. সুতো বাঁধে "অনেকের" দিকে।
2. অনেক-অনেক মানে মাঝে টেবিল, সম্পর্কের তথ্যও সেখানে।
3. মুছলে: আটকাও, সঙ্গে মোছো, না সুতো খোলো, আগে ভাবুন।
4. Foreign key ঘরে নিজে index দিন।
5. "এখন এক" দেখে এক-এক ভাববেন না।

## নিজেকে যাচাই করুন

**১. Foreign key কি primary key-র দিকেই হতে হয়?**

::: details উত্তর
না, যেকোনো `UNIQUE` ঘরের দিকে হতে পারে। তবে primary key-ই ভালো, কারণ সেটি বদলায় না। বদলাতে পারে এমন ঘর হলে `ON UPDATE CASCADE` লাগবে।
:::

**২. দুই টেবিল একে অন্যকে দেখায় (দল ↔ দলনেতা)। প্রথম সারিটি ঢোকাবেন কীভাবে?**

::: details উত্তর
একটি foreign key `DEFERRABLE INITIALLY DEFERRED` করুন, তাহলে যাচাই হয় `COMMIT`-এ, প্রতি query-তে নয়। এক transaction-এ দুটিই ঢোকান। অথবা নেতার ঘরটি `NULL` হতে দিন, পরে বসান।
:::

## হাতে-কলমে

একটি পাঠাগার: বই, লেখক (এক বইয়ের কয়েকজন লেখক হতে পারেন), সদস্য, আর ধার। কে কবে কোন বই নিয়েছেন, কবে ফেরত। একটি বই এক সময়ে একজনের কাছেই। টেবিলগুলো লিখুন, আর শেষ নিয়মটি database দিয়েই মানান।

::: details সমাধান
```sql
CREATE TABLE books   (id int PRIMARY KEY, title text NOT NULL);
CREATE TABLE authors (id int PRIMARY KEY, name text NOT NULL);
CREATE TABLE book_authors (book_id int REFERENCES books ON DELETE CASCADE, author_id int REFERENCES authors, PRIMARY KEY (book_id, author_id));
CREATE TABLE members (id int PRIMARY KEY, name text NOT NULL);
CREATE TABLE loans (
  id        int GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  book_id   int NOT NULL REFERENCES books,
  member_id int NOT NULL REFERENCES members,
  taken     date NOT NULL,
  returned  date CHECK (returned >= taken)
);
CREATE UNIQUE INDEX one_reader ON loans (book_id) WHERE returned IS NULL;

INSERT INTO books VALUES (1, 'Pather Panchali');
INSERT INTO members VALUES (1, 'Mitu'), (2, 'Karim');
INSERT INTO loans (book_id, member_id, taken) VALUES (1, 1, '2026-04-01');
INSERT INTO loans (book_id, member_id, taken) VALUES (1, 2, '2026-04-02');
UPDATE loans SET returned = '2026-04-03' WHERE member_id = 1;
INSERT INTO loans (book_id, member_id, taken) VALUES (1, 2, '2026-04-03');
```

```text [আউটপুট]
CREATE TABLE
CREATE TABLE
CREATE TABLE
CREATE TABLE
CREATE TABLE
CREATE INDEX
INSERT 0 1
INSERT 0 2
INSERT 0 1
ERROR:  duplicate key value violates unique constraint "one_reader"
DETAIL:  Key (book_id)=(1) already exists.
UPDATE 1
INSERT 0 1
```

`UNIQUE` index-টি শুধু **ফেরত না আসা** ধারগুলো দেখে। ইতিহাসে একই বই যতবার খুশি, কিন্তু হাতে একজনেরই।
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- সম্পর্ক চেনার দুটি প্রশ্ন কী?
- `CASCADE` কখন ঠিক, কখন ভয়ের?
- মাঝের টেবিলে `grams` কেন বসে?
