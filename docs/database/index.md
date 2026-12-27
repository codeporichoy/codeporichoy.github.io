# Database: গল্পে গল্পে শেখা 🗄️

রিনার চায়ের দোকানে একটি খাতা। ভিড় বাড়ল, খাতা ভিজল, দুজন একসাথে লিখতে গিয়ে একই কেক দুবার বিক্রি হলো। এই বই সেই খাতার গল্প: প্রথম টেবিল থেকে শুরু করে, শেষে আপনি নিজেই একটি ছোট database লিখবেন, আর জানবেন বিদ্যুৎ গেলেও আসলটি কেন কিছু হারায় না।

---

## 📖 আপনার অগ্রগতি

<BookProgress section="/database/" />

প্রতিটি অধ্যায়ের শেষে "অধ্যায়টি পড়া শেষ" বোতামে চাপ দিন। ১, ৭ ও ৩০ দিন পরে এখানেই রিভিশনের কথা মনে করিয়ে দেওয়া হবে। হিসাবটি শুধু আপনার এই ব্রাউজারে জমা থাকে।

## 🗺️ সূচিপত্র

৬৫টি অধ্যায়, ৯টি Part। প্রথম আটটি Part-এর শেষে একটি ছোট project ও মিশ্র প্রশ্ন।

| Part | কী শিখবেন | অধ্যায় |
| --- | --- | --- |
| [Part 1: প্রথম টেবিল](./why-database) | PostgreSQL বসানো, `SELECT`, `INSERT`, `NULL`, type | ১–৭ |
| [Part 2: প্রশ্ন করা](./group-by) | `GROUP BY`, join, subquery, CTE, window function, upsert | ৮–১৫ |
| [Part 3: নকশা](./keys) | Key, সম্পর্ক, constraint, normalization, view, `jsonb`, migration | ১৬–২৩ |
| [Part 4: গতি](./storage) | Page, B-tree, `EXPLAIN`, index নকশা, planner, ধীর query | ২৪–৩১ |
| [Part 5: একসাথে অনেকে](./transactions) | Transaction, MVCC, isolation, lock, deadlock, VACUUM, WAL | ৩২–৩৮ |
| [Part 6: App ও Database](./from-app) | SQL injection, pool, ORM ও N+1, trigger, RLS, search, pgvector | ৩৯–৪৫ |
| [Part 7: Production](./backup) | Backup, replica, failover, partition, shard, monitoring, upgrade | ৪৬–৫৩ |
| [Part 8: SQL-এর বাইরে](./redis) | Redis, MongoDB, Cassandra-র ভাবনা, DuckDB, MySQL, SQLite, বাছাই | ৫৪–৫৯ |
| [Part 9: নিজে বানানো ও Interview](./build-log) | নিজের database, দুটি বড় project, ১২টি SQL সমস্যা, ৪০টি প্রশ্ন | ৬০–৬৫ |

**কোথা থেকে শুরু করবেন?**

- **একদম নতুন:** [অধ্যায় ১](./why-database) থেকে ক্রমে, দিনে একটি। আগে কিছু জানা ধরে নেওয়া হয়নি।
- **`SELECT` আর `JOIN` পারেন:** [Window function](./windows), তারপর [Part 3](./keys)।
- **App ধীর, কারণ জানেন না:** [EXPLAIN](./explain), [Index নকশা](./index-design), [ধীর query](./slow-queries), [N+1](./orm)।
- **মাঝে মাঝে হিসাব মেলে না:** [Part 5](./transactions), তারপর [টাকার খাতা](./project-ledger)।
- **Production সামলান:** [Part 7](./backup), আজই [backup ফেরানোর মহড়া](./backup) দিয়ে।
- **সামনে interview:** [১২টি SQL সমস্যা](./sql-interview), তারপর [৪০টি প্রশ্ন](./interview)।

## 🧠 প্রতিটি অধ্যায় যেভাবে সাজানো

গল্প → সহজ উপমা → কোডে দেখি → "বলুন তো" → সাধারণ ভুল → পাঁচ লাইনে সারাংশ → যাচাই → হাতে-কলমে → রিভিশন।

উত্তরগুলো ভাঁজ করা। **আগে নিজে বলুন**, তারপর খুলুন। ভুল উত্তর দিয়ে ঠিকটি দেখলে সেটিই সবচেয়ে বেশি মনে থাকে।

## 💻 কোডগুলো যেভাবে চালাবেন

- লাগবে **Docker** ([Docker বইয়ের](/docker/installation) শুরুতে বসানো দেখানো)। [অধ্যায় ২](./first-table)-এ এক কমান্ডে **PostgreSQL 19** উঠবে, আপনার নিজের কোনো database-এ হাত পড়বে না।
- প্রতিটি অধ্যায়ের ওপরে লেখা **শুরু:** `play`, `play shop` বা `play big`। এটি অধ্যায় ২-এ বানানো একটি ছোট কমান্ড, যা **খালি** বা নমুনা তথ্যসহ নতুন `play` database বানায়। তাই যেকোনো অধ্যায় থেকে শুরু করা যায়।
- নমুনা দোকান: [shop.sql](https://codeporichoy.github.io/database/shop.sql) (হাতে গোনা যায় এমন), আর [big.sql](https://codeporichoy.github.io/database/big.sql) (১০ লাখ অর্ডার)।
- **`[জানালা ১]`, `[জানালা ২]`** লেখা থাকলে দুটি terminal খুলুন, আর ওপর থেকে নিচে ক্রমে চালান। **"অপেক্ষা"** মানে সেখানে আটকে থাকাটাই ঠিক।
- `[আউটপুট]` আপনারও হুবহু আসবে। `[নমুনা আউটপুট]`-এ সময়, আকার বা নম্বর একটু আলাদা হবে। `[চালাবেন না]` শুধু দেখার জন্য।
- Python লাগে [Part 6](./from-app) থেকে (আর Part 5-এর কয়েক জায়গায়): `pip install "psycopg[binary,pool]"`।

সব আউটপুট সত্যিই চালিয়ে নেওয়া। Part 7-এ আমরা ইচ্ছা করে server মারব, টেবিল মুছব, আর ফিরিয়ে আনব।

---

**প্রস্তুত?** [অধ্যায় ১](./why-database) দিয়ে শুরু করুন।
