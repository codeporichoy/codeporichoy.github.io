# 🛠 Part 7: Project ও Revision

আপনার প্রোগ্রাম এখন বাইরের জগতের সাথে কথা বলে: API, ওয়েবপাতা, ডেটাবেস, অন্য প্রোগ্রাম।

## প্রজেক্ট: দামের পাহারাদার

প্রতিদিন কয়েকটি বইয়ের দাম দেখে ইতিহাস রাখে, আর দাম কমলে জানায়।

```mermaid
flowchart LR
    A["আনা<br/>requests"] --> B["কাটা<br/>BeautifulSoup"] --> C["রাখা<br/>SQLite"] --> D["তুলনা<br/>দাম কমল?"] --> E["জানানো"]
    C --> F["বিশ্লেষণ<br/>Pandas"]
```

**ধাপ:** প্রতিটি বাক্স একটি আলাদা ফাংশন। শুধু প্রথমটি ইন্টারনেটে যায়, তাই বাকিগুলো নেট ছাড়াই test করা যায়।

::: details রাখা ও তুলনার অংশের সমাধান
```python
import sqlite3

def open_db(path=":memory:"):
    db = sqlite3.connect(path)
    db.execute("""CREATE TABLE IF NOT EXISTS prices (
        title TEXT NOT NULL, day TEXT NOT NULL, price INTEGER NOT NULL,
        PRIMARY KEY (title, day))""")
    return db

def save(db, day, books):
    with db:
        db.executemany(
            "INSERT OR REPLACE INTO prices VALUES (?, ?, ?)",
            [(title, day, price) for title, price in books.items()],
        )

def drops(db, day):
    query = """
        SELECT now.title, before.price, now.price
        FROM prices now JOIN prices before ON before.title = now.title
        WHERE now.day = ? AND now.price < before.price
          AND before.day = (SELECT MAX(day) FROM prices WHERE title = now.title AND day < now.day)
    """
    return db.execute(query, (day,)).fetchall()

db = open_db()
save(db, "2026-12-24", {"লালসালু": 200, "চাঁদের পাহাড়": 150})
save(db, "2026-12-25", {"লালসালু": 170, "চাঁদের পাহাড়": 150})
save(db, "2026-12-25", {"লালসালু": 170, "চাঁদের পাহাড়": 150})

for title, old, new in drops(db, "2026-12-25"):
    print(f"{title}: {old} → {new}")
```

```text [আউটপুট]
লালসালু: 200 → 170
```

একই দিনে দুবার চালালেও ইতিহাস নষ্ট হয় না: `PRIMARY KEY (title, day)` আর `INSERT OR REPLACE`। বারবার চালানো নিরাপদ হওয়ার এই গুণের নাম **idempotent**, রাতের স্বয়ংক্রিয় কাজে খুব জরুরি।
:::

**আরও এগোতে:** `argparse` দিয়ে `watch.py check` ও `watch.py history "লালসালু"`। Pandas দিয়ে সাপ্তাহিক গড়। cron-এ প্রতিদিন।

### আরও অনুশীলন

- **আবহাওয়ার টুল:** কোনো উন্মুক্ত API থেকে আপনার শহরের তাপমাত্রা, নেট না থাকলে শেষ জমা রাখা মান।
- **বিক্রির রিপোর্ট:** CSV → পরিষ্কার → SQLite → শহরভিত্তিক সারাংশ।
- **Backup টুল:** ফোল্ডার zip করে, শেষ ৫টি রেখে পুরনো মোছে, আগে dry run।

## মিশ্র প্রশ্ন

**১. API থেকে 503। আবার চেষ্টা করবেন? 400 হলে?**

::: details উত্তর
503: হ্যাঁ, বাড়তি অপেক্ষায়। 400: না, অনুরোধটিই ভুল। ([API](./apis))
:::

**২. Scraper আজ ০টি ফল দিল, কোনো error নেই। ঠিক আছে?**

::: details উত্তর
সম্ভবত সাইটের নকশা বদলেছে। ০ ফলকে সন্দেহজনক ধরে জানান। ([Scraping](./scraping))
:::

**৩. স্টক কমানো আর অর্ডার লেখা, দুটি query। কী নিশ্চিত করবেন?**

::: details উত্তর
এক transaction-এ, যাতে একটি ব্যর্থ হলে দুটিই ফিরে যায়। ([Database](./databases))
:::

**৪. `df.iterrows()` দিয়ে ৩ লাখ সারি, ৪০ সেকেন্ড লাগছে।**

::: details উত্তর
কলাম ধরে হিসাব করুন। ([NumPy ও Pandas](./data-processing))
:::

**৫. "Address already in use"?**

::: details উত্তর
ওই port-এ আরেকটি প্রোগ্রাম চলছে। বন্ধ করুন, বা অন্য port নিন। ([Socket](./networking))
:::

**৬. ১২ মাসের বিক্রি আর ৮টি শহরের তুলনা। কোনটিতে কোন chart?**

::: details উত্তর
মাসের জন্য রেখা, শহরের জন্য সাজানো bar, শূন্য থেকে শুরু। ([Matplotlib](./matplotlib))
:::

**৭. চালু অ্যাপের টেবিলে নতুন কলাম লাগবে।**

::: details উত্তর
Migration, যেমন Alembic। টেবিল মুছে বানালে ডেটা যায়। ([Database](./databases))
:::

**৮. Model চেনা ডেটায় ৯৯%, নতুন ডেটায় ৬০%। কী হয়েছে?**

::: details উত্তর
মুখস্থ করেছে, অর্থাৎ overfitting। সরল model, বেশি ডেটা, আর নম্বর দেখুন লুকানো অংশে। ([Machine Learning](./machine-learning))
:::
