# ১৯. Normalization: এক তথ্য এক জায়গায়

> **এই অধ্যায় শেষে পারবেন:** একটি চওড়া, এলোমেলো খাতা দেখে তিনটি অসুখ ধরতে, আর সেটিকে ধাপে ধাপে ঠিক টেবিলে ভাগ করতে।
>
> **আগে জানা দরকার:** [সম্পর্ক](./relations)
>
> **শুরু:** `play`

## গল্প দিয়ে শুরু

মামার একটি Excel আছে, দশ বছরের। প্রতি লাইনে: অতিথির নাম, ফোন, এলাকা, জিনিস, দাম, সরবরাহকারীর ফোন। করিম নম্বর বদলালেন। মামা একটি লাইনে ঠিক করলেন। বাকি **৪১টিতে** পুরোনোটাই রইল।

এখন করিমের ফোন কোনটি? Excel দুটি উত্তর দেয়। একটি প্রশ্নের দুটি উত্তর থাকলে আপনার কাছে তথ্য নেই, **তর্ক** আছে।

## সহজ করে ভাবুন: চাবি, পুরো চাবি, শুধু চাবি

পুরোনো একটি ছড়ার মতো নিয়ম। প্রতিটি ঘর কথা বলবে:

- **চাবির** সম্পর্কে (1NF: এক ঘরে এক মান, সারির পরিচয় আছে),
- **পুরো চাবির** সম্পর্কে (2NF: চাবির অর্ধেকের নয়),
- **আর শুধু চাবির** সম্পর্কে (3NF: অন্য কোনো ঘরের নয়)।

প্রশ্নটি একটিই, প্রতি ঘর ধরে: **"এই তথ্যটি আসলে কার?"**

## কোডে দেখি

### ১. মামার খাতা, আর তিন অসুখ

```sql
CREATE TABLE sheet (order_no int, day date, guest text, phone text, item text, qty int, price int, supplier text, supplier_phone text);
INSERT INTO sheet VALUES
  (1, '2026-04-01', 'Karim', '0171-1', 'cake', 1, 80, 'Sweet Bakery', '0191-9'),
  (1, '2026-04-01', 'Karim', '0171-1', 'tea',  2, 20, 'Tea House',    '0181-8'),
  (2, '2026-04-02', 'Karim', '0171-1', 'bun',  3, 15, 'Sweet Bakery', '0191-9'),
  (3, '2026-04-02', 'Mitu',  '0161-2', 'tea',  1, 20, 'Tea House',    '0181-8');

UPDATE sheet SET phone = '0155-5' WHERE order_no = 2;          -- Karim called about order 2
SELECT DISTINCT guest, phone FROM sheet WHERE guest = 'Karim';
DELETE FROM sheet WHERE order_no = 1 AND item = 'cake';
DELETE FROM sheet WHERE item = 'bun';
SELECT DISTINCT supplier, supplier_phone FROM sheet;
```

```text [আউটপুট]
CREATE TABLE
INSERT 0 4
UPDATE 1
 guest | phone
-------+--------
 Karim | 0155-5
 Karim | 0171-1
(2 rows)

DELETE 1
DELETE 1
 supplier  | supplier_phone
-----------+----------------
 Tea House | 0181-8
(1 row)
```

| অসুখ | কী হলো |
| --- | --- |
| **বদলের** অসুখ | এক জায়গায় বদলে, করিমের এখন দুই নম্বর |
| **মোছার** অসুখ | দুটি অর্ডার মুছতেই Sweet Bakery-র নম্বরও হারাল |
| **ঢোকানোর** অসুখ | নতুন সরবরাহকারীর নম্বর রাখার জায়গাই নেই, যতক্ষণ না কেউ কিছু কেনেন |

### ২. তথ্যটি কার?

| ঘর | আসলে কার | টেবিল |
| --- | --- | --- |
| `phone` | অতিথির | `guests` |
| `day` | অর্ডারের | `orders` |
| `qty` | এই অর্ডারে এই জিনিসের | `order_lines` |
| `price` | জিনিসের, **আর** সেদিনের বিক্রির! | দুই জায়গায়, পরে বলছি |
| `supplier_phone` | সরবরাহকারীর | `suppliers` |

```sql
CREATE TABLE suppliers (id int GENERATED ALWAYS AS IDENTITY PRIMARY KEY, name text NOT NULL UNIQUE, phone text NOT NULL);
CREATE TABLE guests    (id int GENERATED ALWAYS AS IDENTITY PRIMARY KEY, name text NOT NULL, phone text NOT NULL UNIQUE);
CREATE TABLE items     (id int GENERATED ALWAYS AS IDENTITY PRIMARY KEY, name text NOT NULL UNIQUE, price int NOT NULL, supplier_id int NOT NULL REFERENCES suppliers);
CREATE TABLE orders    (id int PRIMARY KEY, guest_id int NOT NULL REFERENCES guests, day date NOT NULL);
CREATE TABLE order_lines (order_id int REFERENCES orders, item_id int REFERENCES items, qty int NOT NULL, price int NOT NULL, PRIMARY KEY (order_id, item_id));
```

### ৩. পুরোনো খাতা থেকে নতুনে

```sql
TRUNCATE sheet;
INSERT INTO sheet VALUES
  (1, '2026-04-01', 'Karim', '0171-1', 'cake', 1, 80, 'Sweet Bakery', '0191-9'), (1, '2026-04-01', 'Karim', '0171-1', 'tea',  2, 20, 'Tea House', '0181-8'),
  (2, '2026-04-02', 'Karim', '0171-1', 'bun',  3, 15, 'Sweet Bakery', '0191-9'), (3, '2026-04-02', 'Mitu',  '0161-2', 'tea',  1, 20, 'Tea House', '0181-8');

INSERT INTO suppliers (name, phone) SELECT DISTINCT supplier, supplier_phone FROM sheet ORDER BY 1;
INSERT INTO guests (name, phone) SELECT DISTINCT guest, phone FROM sheet ORDER BY 1;
INSERT INTO items (name, price, supplier_id) SELECT DISTINCT s.item, s.price, u.id FROM sheet s JOIN suppliers u ON u.name = s.supplier ORDER BY 1;
INSERT INTO orders SELECT DISTINCT s.order_no, g.id, s.day FROM sheet s JOIN guests g ON g.phone = s.phone;
INSERT INTO order_lines SELECT s.order_no, i.id, s.qty, s.price FROM sheet s JOIN items i ON i.name = s.item;

UPDATE guests SET phone = '0155-5' WHERE name = 'Karim';
SELECT o.id, g.name, g.phone, i.name AS item, l.qty FROM orders o JOIN guests g ON g.id = o.guest_id
JOIN order_lines l ON l.order_id = o.id JOIN items i ON i.id = l.item_id ORDER BY o.id, i.name;
```

```text [আউটপুট]
TRUNCATE TABLE
INSERT 0 4
INSERT 0 2
INSERT 0 2
INSERT 0 3
INSERT 0 3
INSERT 0 4
UPDATE 1
 id | name  | phone  | item | qty
----+-------+--------+------+-----
  1 | Karim | 0155-5 | cake |   1
  1 | Karim | 0155-5 | tea  |   2
  2 | Karim | 0155-5 | bun  |   3
  3 | Mitu  | 0161-2 | tea  |   1
(4 rows)
```

একটি `UPDATE 1`, আর সব অর্ডারে নতুন নম্বর। তর্ক শেষ।

বাস্তবে `SELECT DISTINCT guest, phone`-এ একই মানুষ দুবার আসে, নানা বানানে। পুরোনো খাতা থেকে সরানোর আসল পরিশ্রম সেখানেই ([অধ্যায় ১৪](./text-dates)), আর `UNIQUE` বলে দেয় কোথায় হাত দিতে হবে।

### ৪. price দুই জায়গায় কেন? এটি কি ভুল নয়?

না, কারণ দুটি **আলাদা তথ্য**: `items.price` হলো "আজ কত", `order_lines.price` হলো "সেদিন কত ছিল"। কাল কেকের দাম ৯০ হলে পুরোনো রসিদ বদলাবে না, বদলানো উচিতও নয়।

পরীক্ষা: **"একটি বদলালে অন্যটিও কি বদলানো উচিত?"** হ্যাঁ হলে একই তথ্যের দুই copy, ভুল। না হলে দুটি আলাদা তথ্য, ঠিক।

## বলুন তো, কোন নিয়ম ভাঙা?

(ক) `phones = '0171-1, 0155-5'`। (খ) `order_lines(order_id, item_id, qty, item_name)`। (গ) `guests(id, name, area, delivery_charge)`, যেখানে charge এলাকা ধরে ঠিক হয়।

::: details উত্তর দেখুন
**ক: 1NF।** এক ঘরে দুটি মান।
**খ: 2NF।** `item_name` শুধু `item_id`-র কথা, চাবির অর্ধেক।
**গ: 3NF।** Charge অতিথির নয়, **এলাকার**। `areas(name, delivery_charge)`।
:::

## সাধারণ ভুল

**১. প্রতিটি ছোট জিনিসে টেবিল।** `genders`, `yes_no` টেবিল। কয়েকটি স্থির মান হলে `CHECK`-ই যথেষ্ট।

**২. হিসাব করা যায় এমন কিছু রাখা।** `total = qty * price`। একদিন মিলবে না। দরকার হলে [generated column](./denormalization)।

**৩. "Join ধীর হবে" ভেবে শুরুতেই না ভাগ করা।** আগে ঠিক করুন, তারপর মাপুন, তারপর দরকার হলে জেনেশুনে ভাঙুন। পরের অধ্যায় সেটিই।

## পাঁচ লাইনে সারাংশ

1. এক তথ্য এক জায়গায়, নইলে তথ্য নয়, তর্ক।
2. তিন অসুখ: বদল, মোছা, ঢোকানো।
3. প্রশ্ন একটিই: "এই তথ্যটি কার?"
4. চাবি, পুরো চাবি, আর শুধু চাবি।
5. একসাথে বদলানো উচিত না হলে দুটি আলাদা তথ্য।

## নিজেকে যাচাই করুন

**১. 3NF-এর পরে BCNF, 4NF, 5NF আছে। শিখতে হবে?**

::: details উত্তর
নামগুলো জানুন, প্রশ্নটি একই। BCNF বলে "যা কিছু অন্য ঘর ঠিক করে দেয়, তা নিজেই একটি চাবি হোক", 3NF-এর একটি ফাঁক বন্ধ করে। 4NF বলে দুটি অসম্পর্কিত তালিকা (একজনের ভাষা আর শখ) এক টেবিলে মেশাবেন না। "তথ্যটি কার?" ঠিকমতো জিজ্ঞেস করলে সাধারণত সবগুলোই মেলে।
:::

**২. অতিথির বয়স আর জন্মতারিখ দুটিই রাখা কোন নিয়ম ভাঙে?**

::: details উত্তর
3NF: বয়স জন্মতারিখের (আর আজকের তারিখের) কথা, অতিথির চাবির নয়। তার ওপর প্রতিদিন কারও না কারও বয়স ভুল হয়ে যাবে।
:::

## হাতে-কলমে

স্কুলের খাতা: `(roll, student, class, class_teacher, subject, subject_teacher, mark)`। কোন ঘর কার? টেবিলগুলো বানান, আর প্রতিটির চাবি বলুন। (প্রতি ক্লাসে প্রতি বিষয়ের একজন শিক্ষক।)

::: details সমাধান
```sql
CREATE TABLE teachers (id int PRIMARY KEY, name text NOT NULL);
CREATE TABLE classes  (id int PRIMARY KEY, name text NOT NULL UNIQUE, teacher_id int NOT NULL REFERENCES teachers);
CREATE TABLE students (id int PRIMARY KEY, name text NOT NULL, class_id int NOT NULL REFERENCES classes, roll int NOT NULL, UNIQUE (class_id, roll));
CREATE TABLE subjects (id int PRIMARY KEY, name text NOT NULL UNIQUE);
CREATE TABLE lessons  (class_id int REFERENCES classes, subject_id int REFERENCES subjects, teacher_id int NOT NULL REFERENCES teachers, PRIMARY KEY (class_id, subject_id));
CREATE TABLE marks    (student_id int REFERENCES students, subject_id int REFERENCES subjects, mark int NOT NULL CHECK (mark BETWEEN 0 AND 100), PRIMARY KEY (student_id, subject_id));
SELECT count(*) AS tables FROM pg_tables WHERE tablename IN ('teachers', 'classes', 'students', 'subjects', 'lessons', 'marks');
```

```text [আউটপুট]
CREATE TABLE
CREATE TABLE
CREATE TABLE
CREATE TABLE
CREATE TABLE
CREATE TABLE
 tables
--------
      6
(1 row)
```

`subject_teacher` কার? বিষয়ের একার নয়, ক্লাসেরও নয়, **দুজনের**। তাই `lessons`। আর `roll` চাবি নয়, প্রতি বছর বদলায়, শুধু ক্লাসের ভেতরে অনন্য।
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- তিন অসুখের একটি করে উদাহরণ দিন।
- "চাবি, পুরো চাবি, শুধু চাবি" ব্যাখ্যা করুন।
- দাম দুই টেবিলে থাকা কেন ভুল নয়?
