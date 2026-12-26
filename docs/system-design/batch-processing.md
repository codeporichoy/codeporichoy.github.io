# ৩৭. Big Data: MapReduce, OLAP আর Warehouse

> **এই অধ্যায় শেষে পারবেন:** এক machine-এ না আঁটা হিসাব map, shuffle, reduce-এ ভাঙতে, আর OLTP ও OLAP কেন আলাদা রাখা হয় মেপে দেখাতে।
>
> **আগে জানা দরকার:** [Sharding](./sharding), [Event log](./event-log)

## গল্প দিয়ে শুরু

রিনা জানতে চান: "গত পাঁচ বছরে বৃষ্টির দিনে কোন চা সবচেয়ে বেশি চলেছে?" খাতা ৫০০টি। একজন পড়লে এক বছর।

তিনি ৫০ জন ছাত্র ডাকলেন, প্রত্যেককে ১০টি খাতা। প্রত্যেকে নিজের খাতার যোগফল ছোট কাগজে লিখল। তারপর "আদা চা"-র সব কাগজ একজনের কাছে, "দুধ চা"-র সব আরেকজনের কাছে। সন্ধ্যায় উত্তর হাতে।

Big data-র মূল বইটি এই অনুচ্ছেদেই শেষ।

## সহজ করে ভাবুন: তিন ধাপ

```mermaid
flowchart LR
  F1[খাতা ১] --> M1[Map] --> S{Shuffle: একই নাম এক জায়গায়}
  F2[খাতা ২] --> M2[Map] --> S
  F3[খাতা ৩] --> M3[Map] --> S
  S --> R1[Reduce: আদা]
  S --> R2[Reduce: দুধ]
```

- **Map:** নিজের টুকরো পড়ে ছোট ছোট `(নাম, সংখ্যা)`
- **Shuffle:** একই নামের সব এক জায়গায় (সবচেয়ে দামি ধাপ, তারে ডেটা যায়)
- **Reduce:** প্রতিটি নামের যোগফল

## কোডে দেখি

### ১. নিজে লিখি

```python
from collections import Counter, defaultdict
import random, zlib

rng = random.Random(5)
books = [[(rng.choice(["ginger", "milk", "lemon"]), rng.random() < 0.3) for _ in range(20_000)] for _ in range(10)]

def mapper(book):
    for tea, rainy in book:
        if rainy:
            yield tea, 1

def shuffle(mapped, reducers=2):
    boxes, moved = [defaultdict(list) for _ in range(reducers)], 0
    for pairs in mapped:
        for key, value in pairs:
            boxes[zlib.crc32(key.encode()) % reducers][key].append(value)
            moved += 1
    return boxes, moved

def reducer(box):
    return {key: sum(values) for key, values in box.items()}

boxes, moved = shuffle(mapper(b) for b in books)
result = {k: v for box in boxes for k, v in reducer(box).items()}
print(dict(sorted(result.items())), "|", f"{moved:,} pairs crossed the network")
```

```text [আউটপুট]
{'ginger': 20076, 'lemon': 20140, 'milk': 20018} | 60,234 pairs crossed the network
```

### ২. Combiner: পাঠানোর আগে যোগ

প্রতিটি ছাত্র আগে নিজের কাগজেই যোগ করে নিক:

```python
def combine(book):
    return Counter(tea for tea, rainy in book if rainy).items()

boxes, moved = shuffle(combine(b) for b in books)
again = {k: v for box in boxes for k, v in reducer(box).items()}
print("same answer:", again == result, "|", moved, "pairs crossed the network")
```

```text [আউটপুট]
same answer: True | 30 pairs crossed the network
```

ষাট হাজার থেকে ত্রিশ। **হিসাবকে ডেটার কাছে নিন, ডেটাকে হিসাবের কাছে নয়।** গড়ের বেলায় সাবধান: গড়ের গড় ভুল, তাই `(যোগফল, সংখ্যা)` পাঠাতে হয়।

### ৩. একজন ধীর ছাত্র

```python
def finish_time(minutes, backup=False):
    times = sorted(minutes)
    typical = times[len(times) // 2]
    return min(times[-1], typical * 2 + 1) if backup else times[-1]

work = [10, 11, 10, 12, 11, 10, 55]
print("one slow machine :", finish_time(work), "minutes")
print("with a backup run:", finish_time(work, backup=True), "minutes")
```

```text [আউটপুট]
one slow machine : 55 minutes
with a backup run: 23 minutes
```

সবাই শেষ, একজনের জন্য বসে আছে (**straggler**)। Framework তাই তার কাজটি আরেকজনকেও দেয়, যে আগে শেষ করে তারটি নেয়। আর কেউ মরলে শুধু তার টুকরো আবার, পুরোটা নয়।

আজকাল হাতে MapReduce কেউ লেখে না। **Spark** একই তিন ধাপ memory-তে রেখে অনেক দ্রুত করে, আর আপনি লেখেন সাধারণ SQL।

### ৪. OLTP আর OLAP: সারি, না কলাম

```python
rows = [(n, f"user{n}", "Dhaka", n % 100, "note " * 10) for n in range(5_000)]
row_bytes = sum(len(str(v)) for row in rows for v in row)
price_column = [row[3] for row in rows]
column_bytes = sum(len(str(v)) for v in price_column)
print(f"to add up one column: rows read {row_bytes:,} characters, columns read {column_bytes:,}")

def run_length(values):
    out = []
    for v in values:
        if out and out[-1][0] == v:
            out[-1][1] += 1
        else:
            out.append([v, 1])
    return out

print("the city column, compressed:", run_length([row[2] for row in rows]))
```

```text [আউটপুট]
to add up one column: rows read 342,280 characters, columns read 9,500
the city column, compressed: [['Dhaka', 5000]]
```

| | OLTP | OLAP |
| --- | --- | --- |
| প্রশ্ন | "৪২ নম্বর অর্ডারটি দাও" | "পাঁচ বছরে শহর ধরে গড় বিক্রি" |
| ছোঁয় | কয়েকটি সারির সব কলাম | কোটি সারির দুটি কলাম |
| রাখে | সারি ধরে | কলাম ধরে, খুব চেপে |
| উদাহরণ | PostgreSQL, MySQL | BigQuery, Snowflake, ClickHouse, DuckDB |

Boss-এর রিপোর্ট আসল database-এ চালালে গ্রাহকের অর্ডার আটকে যায়। তাই ডেটা আলাদা জায়গায় নেওয়া হয়।

### ৫. ডেটার পথ

```mermaid
flowchart LR
  A[(অর্ডার DB)] & B[Click-এর log] & C[বাইরের API] --> L[Data lake: কাঁচা ফাইল] --> T[সাফ করা, মেলানো] --> W[(Warehouse)] --> D[Dashboard]
```

- **Data lake:** object storage-এ কাঁচা সব, সস্তা, পরে ভাবব কী করব। ফাইলের ধরন সাধারণত Parquet (কলাম ধরে)।
- **Warehouse:** সাফ, সাজানো, SQL-এ দ্রুত প্রশ্ন।
- **ETL** (আগে সাফ, পরে ঢোকাও) এখন বেশির ভাগ জায়গায় **ELT** (আগে ঢোকাও, ভেতরে SQL দিয়ে সাফ)।
- প্রতি রাতের ধাপগুলো ক্রমে চালায় Airflow বা Dagster।

## সত্যিই কি "big"?

একটি laptop-এ DuckDB কয়েকশো GB-র Parquet মিনিটে হিসাব করে। বেশির ভাগ কোম্পানির ডেটা এর চেয়ে ছোট। নিয়ম: **এক machine-এ আঁটলে এক machine-এই।** দশ machine-এর Spark ছোট ডেটায় একটির চেয়ে ধীর, কারণ সমন্বয়ের নিজের খরচ আছে।

## বলুন তো, কোথায় চালাবেন?

(ক) Login। (খ) "গত বছরের প্রতি মাসের বিক্রি, বিভাগ ধরে।" (গ) দিনে ৫০ TB log থেকে error-এর ধরন গোনা। (ঘ) অর্ডারের status বদল।

::: details উত্তর দেখুন
ক, ঘ: OLTP database। খ: warehouse (ছোট হলে read replica-তেও চলে)। গ: lake-এ রেখে Spark বা BigQuery ধরনের জিনিস, রাতে একবার।
:::

## সাধারণ ভুল

**১. Job মাঝপথে মরলে আধা ফল থেকে যাওয়া।** আলাদা জায়গায় লিখুন, পুরো শেষ হলে এক ধাপে বদলান। আর একই দিনের job আবার চালালে যেন দুবার যোগ না হয়, পুরো দিনটি **বদলে** দিন।

**২. এক চাবিতে অর্ধেক ডেটা।** একজন reducer সারারাত, বাকিরা বসে (skew)। চাবিতে নুন মেশান ([অধ্যায় ১৯](./sharding))।

**৩. গড়ের গড়।** `(১০ জনের গড় ৫) আর (১ জনের গড় ১০০)` মিলে ৫২.৫ নয়। যোগফল আর সংখ্যা আলাদা রাখুন।

## পাঁচ লাইনে সারাংশ

1. Map: নিজের টুকরো। Shuffle: একই নাম এক জায়গায়। Reduce: যোগ।
2. আগে নিজের কাছে যোগ (combine), তারপর পাঠান।
3. OLTP সারি ধরে, OLAP কলাম ধরে।
4. ভারী প্রশ্ন আসল database-এ নয়।
5. এক machine-এ আঁটলে এক machine-এই।

## নিজেকে যাচাই করুন

**১. Batch কত ঘন ঘন?**

::: details উত্তর
সাধারণত রাতে বা ঘণ্টায়। মিনিটের মধ্যে লাগলে [stream](./stream-processing)।
:::

**২. Lakehouse কী?**

::: details উত্তর
Lake-এর সস্তা ফাইলের ওপর warehouse-এর মতো টেবিল আর transaction (Iceberg, Delta)।
:::

**৩. কলাম ধরে রাখলে একটি সারি আনা কেমন?**

::: details উত্তর
ধীর, প্রতিটি কলামের ফাইল থেকে টুকরো কুড়াতে হয়। তাই login কখনো warehouse-এ নয়।
:::

## হাতে-কলমে

MapReduce দিয়ে প্রতিটি চায়ের **গড়** দাম বের করুন, combiner-সহ, ঠিক উত্তর যেন আসে।

::: details সমাধান
```python
sales = [[("ginger", 10), ("milk", 20)], [("ginger", 40), ("ginger", 40), ("milk", 20)]]

def combine_sum(book):
    totals = defaultdict(lambda: [0, 0])
    for tea, price in book:
        totals[tea][0] += price
        totals[tea][1] += 1
    return totals

final = defaultdict(lambda: [0, 0])
for part in map(combine_sum, sales):
    for tea, (total, count) in part.items():
        final[tea][0] += total
        final[tea][1] += count
print({tea: total / count for tea, (total, count) in final.items()})
print("average of averages would say:", (10 + 40) / 2, "for ginger")
```

```text [আউটপুট]
{'ginger': 30.0, 'milk': 20.0}
average of averages would say: 25.0 for ginger
```
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- ৫০ জন ছাত্রের গল্পে map, shuffle, reduce কোনটি?
- OLTP আর OLAP কেন আলাদা রাখে?
- Combiner কী বাঁচায়?
