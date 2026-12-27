# Part 3 রিভিশন

> ভালো নকশা মানে সুন্দর ছবি নয়। ভালো নকশায় ভুল ডেটা **ঢুকতেই পারে না**।
>
> **শুরু:** `play`

## এক পাতায় Part 3

| অধ্যায় | এক লাইনে |
| --- | --- |
| [১৬. Primary key](./keys) | অর্থহীন নম্বর, তাই বদলায় না |
| [১৭. সম্পর্ক](./relations) | সুতো "অনেকের" দিকে, ভূত নয় |
| [১৮. Constraint](./constraints) | App ভদ্রতা, database তালা |
| [১৯. Normalization](./normalization) | "এই তথ্যটি কার?" |
| [২০. Copy](./denormalization) | কোণার পেন্সিল, আর তার দায়িত্ব |
| [২১. View](./views) | চশমা, না ছবি |
| [২২. JSONB](./jsonb) | ড্রয়ার, না খাম |
| [২৩. Migration](./migrations) | বাড়াও, সরাও, কমাও |

## নকশার সাত প্রশ্ন

নতুন টেবিলের আগে প্রতিবার: **১.** এক সারি মানে **কী**? এক বাক্যে বলুন। **২.** চাবি কী? **৩.** প্রতিটি ঘর কি এই সারিরই কথা? **৪.** কোনটি না জানা সম্ভব? **৫.** কোনটি একবারই থাকতে পারে? **৬.** মূল সারি মুছলে এর কী হবে? **৭.** কোন তিনটি প্রশ্ন সবচেয়ে বেশি করা হবে?

প্রথমটির উত্তর এক বাক্যে না এলে টেবিলটি আসলে দুটি টেবিল।

## মিশ্র প্রশ্ন

**১. `users` টেবিলে `address1`, `address2`, `address3`। সমস্যা?**

::: details উত্তর
চতুর্থটি কোথায়? "Mirpur-এ কে থাকেন" খুঁজতে তিনটি ঘর দেখতে হয়। একজনের অনেক ঠিকানা মানে আলাদা `addresses` টেবিল।
:::

**২. সদস্য account মুছতে চান, কিন্তু তাঁর অর্ডার হিসাবের জন্য রাখতেই হবে। কী করবেন?**

::: details উত্তর
সারিটি রেখে নাম, ফোন, email মুছে দিন (`NULL` বা "মুছে ফেলা সদস্য"), আর `deleted_at` বসান। অর্ডারের সুতো অক্ষত, মানুষটির তথ্য নেই। `CASCADE` দিলে হিসাবও যেত।
:::

**৩. জিনিসের বিভাগ মাঝে মাঝে বাড়ে, আর প্রতিটির একটি ছবি আছে। `CHECK`, না টেবিল?**

::: details উত্তর
টেবিল। ছবি আছে মানে বিভাগের **নিজের তথ্য** আছে। আর বাড়াতে `INSERT` লাগে, migration নয়।
:::

## ছোট project: ডাক্তারের চেম্বার

নকশা করুন: ডাক্তার, রোগী, সিরিয়াল। নিয়ম: (১) এক ডাক্তারের দুটি সিরিয়াল সময়ে ছোঁবে না। (২) এক রোগীর এক ডাক্তারের কাছে এক দিনে একটিই চালু সিরিয়াল। (৩) বাতিল হলে জায়গা খালি হয়, ইতিহাস থাকে। (৪) ফি **সেদিনেরটি** থাকে। তারপর চারটি নিয়মই ভাঙার চেষ্টা করুন।

::: details সমাধান
```sql
CREATE EXTENSION btree_gist;
CREATE TABLE doctors  (id int GENERATED ALWAYS AS IDENTITY PRIMARY KEY, name text NOT NULL, fee int NOT NULL CHECK (fee >= 0));
CREATE TABLE patients (id int GENERATED ALWAYS AS IDENTITY PRIMARY KEY, name text NOT NULL, phone text NOT NULL UNIQUE);
CREATE TABLE visits (
  id         bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  doctor_id  int NOT NULL REFERENCES doctors,
  patient_id int NOT NULL REFERENCES patients,
  day        date NOT NULL,
  during     int4range NOT NULL CHECK (NOT isempty(during)),   -- minutes since midnight
  fee        int NOT NULL,
  status     text NOT NULL DEFAULT 'booked' CHECK (status IN ('booked', 'done', 'cancelled')),
  CONSTRAINT doctor_is_free EXCLUDE USING gist (doctor_id WITH =, day WITH =, during WITH &&) WHERE (status <> 'cancelled')
);
CREATE UNIQUE INDEX one_visit_a_day ON visits (doctor_id, patient_id, day) WHERE status <> 'cancelled';
CREATE INDEX ON visits (patient_id);

INSERT INTO doctors (name, fee) VALUES ('Dr Nadia', 800);
INSERT INTO patients (name, phone) VALUES ('Karim', '0171-1'), ('Mitu', '0161-2');
PREPARE book AS INSERT INTO visits (doctor_id, patient_id, day, during, fee)
  SELECT $1, $2, $3, int4range($4, $4 + 15), fee FROM doctors WHERE id = $1 RETURNING id, during, fee;

EXECUTE book(1, 1, '2026-05-02', 600);
EXECUTE book(1, 2, '2026-05-02', 610);
EXECUTE book(1, 1, '2026-05-02', 700);
UPDATE visits SET status = 'cancelled' WHERE id = 1;
UPDATE doctors SET fee = 1000 WHERE id = 1;
EXECUTE book(1, 2, '2026-05-02', 610);
SELECT id, patient_id, during, fee, status FROM visits ORDER BY id;
```

```text [আউটপুট]
CREATE EXTENSION
CREATE TABLE
CREATE TABLE
CREATE TABLE
CREATE INDEX
CREATE INDEX
INSERT 0 1
INSERT 0 2
PREPARE
 id |  during   | fee
----+-----------+-----
  1 | [600,615) | 800
(1 row)

INSERT 0 1
ERROR:  conflicting key value violates exclusion constraint "doctor_is_free"
DETAIL:  Key (doctor_id, day, during)=(1, 2026-05-02, [610,625)) conflicts with existing key (doctor_id, day, during)=(1, 2026-05-02, [600,615)).
ERROR:  duplicate key value violates unique constraint "one_visit_a_day"
DETAIL:  Key (doctor_id, patient_id, day)=(1, 1, 2026-05-02) already exists.
UPDATE 1
UPDATE 1
 id |  during   | fee
----+-----------+------
  4 | [610,625) | 1000
(1 row)

INSERT 0 1
 id | patient_id |  during   | fee  |  status
----+------------+-----------+------+-----------
  1 |          1 | [600,615) |  800 | cancelled
  4 |          2 | [610,625) | 1000 | booked
(2 rows)
```

চারটি নিয়মই টেবিলের ভেতরে, app-এর একটি `if`-ও লাগেনি। `id`-তে ফাঁক দুটি ব্যর্থ চেষ্টার চিহ্ন।
:::

## সামনে যাওয়ার আগে

- [ ] যেকোনো খাতা দেখে "এই তথ্যটি কার?" দিয়ে ভাগ করতে পারি
- [ ] প্রতিটি foreign key-তে মোছার নিয়ম ভেবে লিখি, index দিই
- [ ] সময়ের ঠোকাঠুকি app ছাড়াই আটকাতে পারি
- [ ] নাম বদলানোর পাঁচ ধাপ বলতে পারি

নকশা ঠিক। এবার একে **দ্রুত** করা, আর তার জন্য ভেতরে ঢোকা: [Part 4](./storage)।
