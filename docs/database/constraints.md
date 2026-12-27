# ১৮. Constraint: ভুল ঢুকতেই না দেওয়া

> **এই অধ্যায় শেষে পারবেন:** ব্যবসার নিয়ম টেবিলেই বসাতে: সীমা, অনন্যতা, শর্তসহ অনন্যতা, আর সময়ের ঠোকাঠুকি আটকানো।
>
> **আগে জানা দরকার:** [Type](./types), [সম্পর্ক](./relations)
>
> **শুরু:** `play`

## গল্প দিয়ে শুরু

রিনার দোকানের একটিই বড় টেবিল জন্মদিনের জন্য ভাড়া হয়। করিম ৪টা থেকে ৬টা নিলেন। তুহিন খাতা না দেখে মিতুকে দিল ৫টা থেকে ৭টা। ৫টায় দুই দল মুখোমুখি।

App-এ একটি `if` ছিল। কিন্তু দুজন **একই সেকেন্ডে** book করলে দুটি `if`-ই বলে "খালি আছে"। নিয়মটি রাখতে হবে সেখানে, যেখানে সবাইকে আসতেই হয়।

## সহজ করে ভাবুন: দরজায় পাহারা, ঘরে ঘরে নয়

App-এর যাচাই হলো ভদ্র অভ্যর্থনা: "এই ঘরটি ভুল হয়েছে, ঠিক করুন।" Constraint হলো দরজার তালা। **দুটিই** লাগে। প্রথমটি মানুষের জন্য, দ্বিতীয়টি সত্যের জন্য।

| নিয়ম | হাতিয়ার |
| --- | --- |
| থাকতেই হবে | `NOT NULL` |
| সীমার মধ্যে | `CHECK` |
| একটিই | `UNIQUE` |
| অন্য টেবিলে আছে | `REFERENCES` |
| শর্তসাপেক্ষে একটিই | `UNIQUE INDEX ... WHERE` |
| সময় বা এলাকা না ছোঁয়া | `EXCLUDE`, `WITHOUT OVERLAPS` |

## কোডে দেখি

### ১. CHECK, নামসহ

```sql
CREATE TABLE offers (
  id       int GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  code     text NOT NULL,
  percent  int  NOT NULL,
  starts   date NOT NULL,
  ends     date NOT NULL,
  CONSTRAINT percent_is_sane CHECK (percent BETWEEN 1 AND 50),
  CONSTRAINT ends_after_start CHECK (ends >= starts),
  CONSTRAINT code_looks_right CHECK (code ~ '^[A-Z0-9]{4,10}$')
);
INSERT INTO offers (code, percent, starts, ends) VALUES ('EID2026', 90, '2026-03-20', '2026-03-25');
INSERT INTO offers (code, percent, starts, ends) VALUES ('EID2026', 20, '2026-03-25', '2026-03-20');
INSERT INTO offers (code, percent, starts, ends) VALUES ('eid!', 20, '2026-03-20', '2026-03-25');
```

```text [আউটপুট]
CREATE TABLE
ERROR:  new row for relation "offers" violates check constraint "percent_is_sane"
DETAIL:  Failing row contains (1, EID2026, 90, 2026-03-20, 2026-03-25).
ERROR:  new row for relation "offers" violates check constraint "ends_after_start"
DETAIL:  Failing row contains (2, EID2026, 20, 2026-03-25, 2026-03-20).
ERROR:  new row for relation "offers" violates check constraint "code_looks_right"
DETAIL:  Failing row contains (3, eid!, 20, 2026-03-20, 2026-03-25).
```

নাম দিয়েছি বলে error পড়েই বোঝা যায়, আর app নাম ধরে মানুষের ভাষায় বার্তা দেখাতে পারে। একটি ফাঁদ: `CHECK`-এর ফল `NULL` হলে সারি **ঢুকে যায়**। তাই সঙ্গে `NOT NULL`।

### ২. শর্তসাপেক্ষে একটিই

"এক অতিথির একটিই **চালু** ঠিকানা, পুরোনো যত খুশি।"

```sql
CREATE TABLE addresses (guest_id int NOT NULL, place text NOT NULL, active boolean NOT NULL);
CREATE UNIQUE INDEX one_active_address ON addresses (guest_id) WHERE active;
INSERT INTO addresses VALUES (1, 'Mirpur 2', false), (1, 'Mirpur 10', false), (1, 'Banani', true);
INSERT INTO addresses VALUES (1, 'Uttara', true);
```

```text [আউটপুট]
CREATE TABLE
CREATE INDEX
INSERT 0 3
ERROR:  duplicate key value violates unique constraint "one_active_address"
DETAIL:  Key (guest_id)=(1) already exists.
```

### ৩. রিনার টেবিল: সময় ছুঁতে পারবে না

`tstzrange` একটি সময়ের টুকরো। `&&` মানে "ছুঁয়ে যায়"। নিয়ম: একই টেবিলের দুটি টুকরো যেন না ছোঁয়:

```sql
CREATE EXTENSION btree_gist;
CREATE TABLE bookings (
  table_no int NOT NULL,
  guest    text NOT NULL,
  during   tstzrange NOT NULL CHECK (NOT isempty(during)),
  CONSTRAINT table_is_free EXCLUDE USING gist (table_no WITH =, during WITH &&)
);
SET timezone = 'Asia/Dhaka';
INSERT INTO bookings VALUES (1, 'Karim', '[2026-04-10 16:00, 2026-04-10 18:00)');
INSERT INTO bookings VALUES (1, 'Mitu',  '[2026-04-10 17:00, 2026-04-10 19:00)');
INSERT INTO bookings VALUES (1, 'Mitu',  '[2026-04-10 18:00, 2026-04-10 20:00)');
```

```text [আউটপুট]
CREATE EXTENSION
CREATE TABLE
SET
INSERT 0 1
ERROR:  conflicting key value violates exclusion constraint "table_is_free"
DETAIL:  Key (table_no, during)=(1, ["2026-04-10 17:00:00+06","2026-04-10 19:00:00+06")) conflicts with existing key (table_no, during)=(1, ["2026-04-10 16:00:00+06","2026-04-10 18:00:00+06")).
INSERT 0 1
```

`[` মানে শুরুটি ধরা, `)` মানে শেষটি বাদ। তাই ৬টায় একজন উঠলে ৬টাতেই আরেকজন বসতে পারেন। একই সেকেন্ডে হাজার request এলেও দুজন পাবেন না।

PostgreSQL 18 থেকে একই কথা চাবি হিসেবেও বলা যায়: `PRIMARY KEY (table_no, during WITHOUT OVERLAPS)`।

### ৪. যে নিয়ম CHECK পারে না

`CHECK` শুধু **নিজের সারি** দেখে। "মোট ছাড় মাসে ৫০০০ টাকার বেশি নয়" বা "গুদামে যত আছে তার বেশি বিক্রি নয়" এক সারির কথা নয়। দুটি পথ: নিয়মটিকে এক সারিতে নামিয়ে আনা, বা transaction-এ lock নিয়ে যাচাই ([অধ্যায় ৩৫](./locks))।

প্রথমটি প্রায়ই সম্ভব। গুদামের সংখ্যাটিই এক সারিতে:

```sql
CREATE TABLE stock (item text PRIMARY KEY, qty int NOT NULL CHECK (qty >= 0));
INSERT INTO stock VALUES ('cake', 1);
UPDATE stock SET qty = qty - 1 WHERE item = 'cake';
UPDATE stock SET qty = qty - 1 WHERE item = 'cake';
```

```text [আউটপুট]
CREATE TABLE
INSERT 0 1
UPDATE 1
ERROR:  new row for relation "stock" violates check constraint "stock_qty_check"
DETAIL:  Failing row contains (cake, -1).
```

শেষ কেকটি দুবার বিক্রি হওয়া **অসম্ভব**, app-এর code যত ভুলই হোক।

## বলুন তো, কোথায় বসাবেন?

(ক) দাম ঋণাত্মক নয়। (খ) Password অন্তত ১২ অক্ষর। (গ) এক email-এ একটি account।

::: details উত্তর দেখুন
**ক: `CHECK`।** **গ: `UNIQUE`** (`lower(email)`-এ)।
**খ: app-এ।** Database password দেখেই না, শুধু hash দেখে, আর তার দৈর্ঘ্য সবসময় সমান। আসল password database-এ এলে সেটিই বড় সমস্যা।
:::

## সাধারণ ভুল

**১. "আগে `SELECT` করে দেখি আছে কি না, তারপর `INSERT`"।** দুটির মাঝে অন্য কেউ ঢুকে পড়ে। সোজা `INSERT` করুন, `UNIQUE` আটকালে সেটি সামলান।

**২. বদলে যাবে এমন নিয়ম `CHECK`-এ।** "ছাড় সর্বোচ্চ ৫০%" কাল ৬০ হতে পারে, বদলানো সহজ, ঠিক আছে। কিন্তু "ঈদের সময় ছাড়া" ধরনের নিয়ম app-এ বা আলাদা টেবিলে রাখুন।

**৩. `CHECK`-এ `now()`।** `CHECK (ends > now())` ঢোকার সময় সত্যি, পরে মিথ্যা। Backup ফেরানোর দিন সেই সারি আর ঢুকবে না!

## পাঁচ লাইনে সারাংশ

1. App-এর যাচাই ভদ্রতা, constraint তালা, দুটিই লাগে।
2. Constraint-এর নাম দিন।
3. `UNIQUE INDEX ... WHERE`: শর্তসাপেক্ষে একটিই।
4. সময়ের ঠোকাঠুকি: `EXCLUDE`।
5. `CHECK` শুধু নিজের সারি দেখে, আর `NULL` হলে ছেড়ে দেয়।

## নিজেকে যাচাই করুন

**১. চালু টেবিলে নতুন `CHECK` বসালে পুরোনো ভুল সারিগুলোর কী হয়?**

::: details উত্তর
বসাতেই দেয় না, error আসে। আগে সারান, বা `NOT VALID` দিয়ে বসান (শুধু নতুন সারি দেখবে), তারপর পুরোনো ঠিক করে `VALIDATE` ([অধ্যায় ২৩](./migrations))।
:::

**২. App-এ constraint-এর error কীভাবে ধরবেন? বার্তার লেখা মিলিয়ে?**

::: details উত্তর
না, লেখা ভাষা আর version-এ বদলায়। ধরুন **code** (`23505` মানে unique, `23514` মানে check) আর constraint-এর **নাম**। Driver দুটিই দেয় ([অধ্যায় ৩৯](./from-app))।
:::

## হাতে-কলমে

`staff_shifts`: কে, কবে থেকে কখন (range), কোন কাজ (`cook`, `cashier`)। নিয়ম: একজন একসাথে দুই জায়গায় নয়, আর একসাথে দুজন `cashier` নয় (কিন্তু `cook` কয়েকজন হতে পারেন)।

::: details সমাধান
```sql
CREATE TABLE staff_shifts (
  person text NOT NULL,
  work   text NOT NULL CHECK (work IN ('cook', 'cashier')),
  during tstzrange NOT NULL,
  CONSTRAINT one_place_at_a_time EXCLUDE USING gist (person WITH =, during WITH &&),
  CONSTRAINT one_cashier EXCLUDE USING gist (during WITH &&) WHERE (work = 'cashier')
);
INSERT INTO staff_shifts VALUES ('Tuhin', 'cashier', '[2026-04-10 08:00, 2026-04-10 14:00)'), ('Rafi', 'cook', '[2026-04-10 08:00, 2026-04-10 14:00)');
INSERT INTO staff_shifts VALUES ('Rafi', 'cook', '[2026-04-10 13:00, 2026-04-10 15:00)');
INSERT INTO staff_shifts VALUES ('Salma', 'cashier', '[2026-04-10 13:00, 2026-04-10 20:00)');
INSERT INTO staff_shifts VALUES ('Salma', 'cook', '[2026-04-10 13:00, 2026-04-10 20:00)');
```

```text [আউটপুট]
CREATE TABLE
INSERT 0 2
ERROR:  conflicting key value violates exclusion constraint "one_place_at_a_time"
DETAIL:  Key (person, during)=(Rafi, ["2026-04-10 13:00:00+06","2026-04-10 15:00:00+06")) conflicts with existing key (person, during)=(Rafi, ["2026-04-10 08:00:00+06","2026-04-10 14:00:00+06")).
ERROR:  conflicting key value violates exclusion constraint "one_cashier"
DETAIL:  Key (during)=(["2026-04-10 13:00:00+06","2026-04-10 20:00:00+06")) conflicts with existing key (during)=(["2026-04-10 08:00:00+06","2026-04-10 14:00:00+06")).
INSERT 0 1
```
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- App-এ `if` থাকলেও constraint কেন?
- একই সেকেন্ডে দুই booking কীভাবে আটকায়?
- `CHECK` কোন দুই জিনিস পারে না?
