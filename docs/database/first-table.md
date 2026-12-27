# ২. PostgreSQL বসানো ও প্রথম টেবিল

> **এই অধ্যায় শেষে পারবেন:** এক command-এ PostgreSQL চালু করে টেবিল বানাতে, সারি ঢোকাতে, আর বইয়ের নমুনা দোকানটি খুলতে।
>
> **আগে জানা দরকার:** [Database কী](./why-database)। Docker বসানো থাকলে ভালো ([Docker বই](/docker/installation))।
>
> **শুরু:** `play`

## গল্প দিয়ে শুরু

রিনা নতুন খাতা কিনলেন। প্রথম পাতায় কিছু লেখার আগে ঘর কাটলেন: নাম, দাম, ধরন। তুহিন বলল, "সোজা লিখে ফেললেই তো হয়!" রিনা বললেন, "ঘর কাটা থাকলে তুমি দামের জায়গায় নাম লিখতে পারবে না। পাঁচ মিনিট আজ, পাঁচ বছর শান্তি।"

টেবিল বানানো মানে সেই ঘর কাটা।

## সহজ করে ভাবুন: ঘর, সারি, খাতা, আলমারি

| Database-এর কথা | দোকানে |
| --- | --- |
| **Server** | আলমারি, যেটি সবসময় খোলা থাকে |
| **Database** | আলমারির একটি তাক |
| **Table** | একটি খাতা |
| **Column** | ওপর থেকে নিচে একটি ঘর: নাম, দাম |
| **Row** | পাশাপাশি একটি লাইন: একটি জিনিস |
| **Type** | ঘরে কী ধরনের জিনিস বসবে |

## বসানো

সবচেয়ে সহজ পথ Docker, কারণ মুছে ফেললে কোনো দাগ থাকে না:

```bash [চালাবেন না]
docker run -d --name db -p 5432:5432 -e POSTGRES_PASSWORD=secret postgres:19
```

- `--name db`: পুরো বইয়ে container-টির নাম `db`।
- `-p 5432:5432`: PostgreSQL-এর নিজের দরজা (port)। Python থেকে এটি দিয়ে ঢুকব। আপনার computer-এ আগে থেকেই PostgreSQL চললে বাঁ দিকেরটি বদলান, যেমন `5440:5432`।
- `secret` শুধু শেখার জন্য। আসল server-এ নয়।

Docker নেই? [postgresql.org/download](https://www.postgresql.org/download/) থেকে বসান। `psql` সঙ্গেই আসে।

### বইয়ের চাবি: `play`

প্রতিটি অধ্যায় শুরু হয় একটি **খালি** database দিয়ে, যেন আগের অধ্যায়ের কিছু পরেরটিতে না মেশে। এই ছোট function-টি আপনার `~/.bashrc` বা `~/.zshrc`-তে রাখুন (Windows-এ WSL বা Git Bash):

```bash
play() {
  docker exec db dropdb -U postgres --if-exists --force play
  docker exec db createdb -U postgres play
  if [ "$1" ]; then
    curl -s "https://codeporichoy.github.io/database/$1.sql" | docker exec -i db psql -qU postgres play
  fi
  docker exec -it db psql -U postgres play
}
```

- `play`: খালি database।
- `play shop`: রিনার ছোট দোকান, হাতে মিলিয়ে দেখা যায় এমন।
- `play big`: ১০ লাখ অর্ডার, গতির অধ্যায়গুলোর জন্য।

প্রতি অধ্যায়ের ওপরে লেখা থাকবে কোনটি লাগবে। এখন terminal-এ `play` লিখুন। দেখবেন `play=#`। এটিই **psql**, PostgreSQL-এর সঙ্গে কথা বলার জানালা।

## কোডে দেখি

### ১. ঘর কাটা

```sql
CREATE TABLE items (
  name  text NOT NULL,
  price int  NOT NULL
);
```

`text` মানে লেখা, `int` মানে পূর্ণ সংখ্যা, `NOT NULL` মানে ফাঁকা রাখা যাবে না। শেষের **`;`** ভুলবেন না। না দিলে psql ভাবে কথা শেষ হয়নি, আর `play-#` দেখিয়ে অপেক্ষা করে।

### ২. সারি ঢোকানো আর দেখা

```sql
INSERT INTO items (name, price) VALUES
  ('milk tea', 20),
  ('samosa', 10),
  ('cake', 80);

SELECT * FROM items;
```

```text [আউটপুট]
INSERT 0 3
   name   | price
----------+-------
 milk tea |    20
 samosa   |    10
 cake     |    80
(3 rows)
```

`INSERT 0 3`-এর শেষ সংখ্যাটি: তিন সারি ঢুকেছে (প্রথম ০-টি পুরোনো দিনের, উপেক্ষা করুন)। `*` মানে সব ঘর।

লেখা থাকে **এক** উদ্ধৃতি চিহ্নে: `'milk tea'`। দুই চিহ্ন `"..."` মানে টেবিল বা ঘরের **নাম**। এই ভুলটি সবাই একবার করেন:

```sql
SELECT * FROM items WHERE name = "cake";
```

```text [আউটপুট]
ERROR:  column "cake" does not exist
LINE 1: SELECT * FROM items WHERE name = "cake";
                                         ^
HINT:  Perhaps you meant to reference the column "items.name".
```

"cake নামে কোনো **ঘর** নেই।" Error-টি পড়ুন, `^` চিহ্নটি ঠিক জায়গা দেখিয়ে দেয়।

### ৩. পাহারাদার কাজ করছেন তো?

```sql
INSERT INTO items VALUES ('coffee', 'sixty');
INSERT INTO items (name) VALUES ('coffee');
```

```text [আউটপুট]
ERROR:  invalid input syntax for type integer: "sixty"
LINE 1: INSERT INTO items VALUES ('coffee', 'sixty');
                                            ^
ERROR:  null value in column "price" of relation "items" violates not-null constraint
DETAIL:  Failing row contains (coffee, null).
```

দুটিই ফিরিয়ে দিয়েছেন, কারণসহ। খাতা এটি কোনোদিন করত না।

### ৪. psql-এর পাঁচটি ছোট command

SQL নয়, psql-এর নিজের। শুরু হয় `\` দিয়ে, `;` লাগে না:

| লিখুন | দেখায় |
| --- | --- |
| `\dt` | কী কী টেবিল আছে |
| `\d items` | একটি টেবিলের ঘর, type, নিয়ম |
| `\x` | চওড়া ফল লম্বা করে দেখানো (আবার দিলে বন্ধ) |
| `\e` | লম্বা query editor-এ লেখা |
| `\q` | বেরোনো |

```sql
\d items
```

```text [আউটপুট]
               Table "public.items"
 Column |  Type   | Collation | Nullable | Default
--------+---------+-----------+----------+---------
 name   | text    |           | not null |
 price  | integer |           | not null |
```

### ৫. নমুনা দোকান

এবার বেরিয়ে `play shop` লিখুন। চারটি টেবিল পাবেন, আর এগুলোই Part 1 থেকে Part 3 জুড়ে সঙ্গী:

```mermaid
erDiagram
  guests ||--o{ orders : "দেন"
  orders ||--|{ order_lines : "আছে"
  items ||--o{ order_lines : "বিক্রি হয়"
  guests {
    int id
    text name
    text area
    date joined
  }
  items {
    int id
    text name
    text kind
    int price
  }
  orders {
    int id
    int guest_id
    date day
    text status
  }
  order_lines {
    int order_id
    int item_id
    int qty
    int price
  }
```

- **guests**: ৬ জন অতিথি। Nadia-র এলাকা জানা নেই।
- **items**: ৭টি জিনিস।
- **orders**: ১০টি অর্ডার, কে আর কবে। তিন নম্বরটি অচেনা একজনের।
- **order_lines**: কোন অর্ডারে কোন জিনিস, কয়টি, আর **সেদিনের** দাম।

পুরো ফাইলটি [shop.sql](https://codeporichoy.github.io/database/shop.sql), ৭০ লাইনের মতো। একবার পড়ে নিন, পরে সব উত্তর নিজে মিলিয়ে দেখতে পারবেন।

## বলুন তো, কী হবে?

```sql
SELECT 'items';
```

::: details উত্তর দেখুন
`items` লেখাটিই, এক সারিতে। টেবিল নয়! এক উদ্ধৃতি চিহ্ন মানে লেখা, আর `FROM` নেই, তাই কোনো টেবিলে তাকানোই হয়নি। SQL-এ `SELECT 2 + 3;` লিখলেও `5` পাবেন।
:::

## সাধারণ ভুল

**১. `;` ভুলে গিয়ে ভাবা psql আটকে গেছে।** `play-#` দেখলে `;` দিন। `play'#` দেখলে একটি `'` বন্ধ হয়নি। সব ফেলে দিতে `\r`।

**২. বড় হাতের নাম।** `CREATE TABLE Items` লিখলে নাম হয় `items`। `"Items"` লিখলে নাম হয় `Items`, আর সারাজীবন উদ্ধৃতি চিহ্ন দিতে হবে। সব নাম ছোট হাতে, `order_lines`-এর মতো।

**৩. Docker-এ ডেটা রাখার জায়গা না দেওয়া।** শেখার জন্য ঠিক আছে, container মুছলে ডেটাও যায়। রাখতে চাইলে `-v pgdata:/var/lib/postgresql`। (PostgreSQL 18-এর আগে পথটি ছিল `/var/lib/postgresql/data`।)

## পাঁচ লাইনে সারাংশ

1. Server-এ database, database-এ table, table-এ row আর column।
2. `CREATE TABLE` ঘর কাটে, `INSERT` ভরে, `SELECT` দেখায়।
3. লেখা `'এমন'`, নাম `"এমন"` (বা চিহ্ন ছাড়া)।
4. প্রতিটি কথা `;`-তে শেষ।
5. `play shop` দিলে নতুন দোকান, যত খুশি ভাঙুন।

## নিজেকে যাচাই করুন

**১. একই `CREATE TABLE items` আবার চালালে?**

::: details উত্তর
Error: `relation "items" already exists`। "Relation" হলো টেবিলের পুরোনো, গাণিতিক নাম, relational database-এর নামও সেখান থেকে। `CREATE TABLE IF NOT EXISTS` লিখলে চুপ থাকে, কিন্তু পুরোনো টেবিলটির ঘর আলাদা হলেও কিছু বলে না।
:::

**২. SQL আর psql কি এক?**

::: details উত্তর
না। SQL একটি ভাষা, প্রায় সব relational database বোঝে। psql একটি program, শুধু PostgreSQL-এর সঙ্গে কথা বলে। `\dt` তাই MySQL-এ চলবে না।
:::

## হাতে-কলমে

`play` দিয়ে শুরু করে `suppliers` (কারা মাল দেন) টেবিল বানান: নাম, ফোন, কতদিনে মাল আসে। তিনজন ঢোকান। ফোনের type কী হবে, `int` না `text`?

::: details সমাধান
```sql
CREATE TABLE suppliers (
  name  text NOT NULL,
  phone text NOT NULL,
  days  int  NOT NULL
);
INSERT INTO suppliers VALUES ('Rahim Dairy', '01711-000001', 1), ('Tea House', '01811-000002', 3), ('Sweet Bakery', '+880 1911 000003', 1);
SELECT * FROM suppliers;
```

```text [আউটপুট]
CREATE TABLE
INSERT 0 3
     name     |      phone       | days
--------------+------------------+------
 Rahim Dairy  | 01711-000001     |    1
 Tea House    | 01811-000002     |    3
 Sweet Bakery | +880 1911 000003 |    1
(3 rows)
```

`text`। ফোন নম্বর দেখতে সংখ্যা, কিন্তু যোগ-বিয়োগ করি না, আর `int` হলে সামনের **শূন্যটি হারাত**, `+880` তো বসতই না।
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- `'cake'` আর `"cake"`-এর তফাত?
- `play-#` দেখলে কী বুঝবেন?
- নমুনা দোকানের চার টেবিল আর তাদের সম্পর্ক আঁকুন।
