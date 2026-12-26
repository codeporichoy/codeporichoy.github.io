# ২৫. Index তাজা রাখা ও অনুমতি

> **এই অধ্যায় শেষে পারবেন:** document বদলালে বা মুছলে index-ও মিলিয়ে রাখতে, শুধু যেটুকু বদলেছে সেটুকু embed করে, আর অনুমতি বদলালে সঙ্গে সঙ্গে মানতে।
>
> **আগে জানা দরকার:** [pgvector](./pgvector), [Chunking](./chunking)

## গল্প দিয়ে শুরু

ঈদের আগে রিনা delivery fee ৬০ থেকে ৮০ করলেন। খাতায় বদলালেন, poster-এ বদলালেন। Bot বলে গেল ৬০। ১১২ জন গ্রাহক, প্রত্যেকের সঙ্গে ২০ টাকা নিয়ে তর্ক।

Index হলো খাতার **ছবি**। খাতা বদলালে ছবি নিজে বদলায় না।

## সহজ করে ভাবুন: মামার সময়সূচির কপি

মামার আসল সময়সূচি counter-এ। কপি আছে দশ জায়গায়। বদলালে দুটি প্রশ্ন: কোন কপিগুলো পুরোনো, আর **কে** সেগুলো বদলাবে? প্রতি কপির কোণে তারিখ থাকলে প্রথমটি সহজ। দ্বিতীয়টির জন্য কাউকে দায়িত্ব দিতে হয়।

## কোডে দেখি

### ১. শুধু যা বদলেছে

৫০ হাজার টুকরো প্রতি রাতে নতুন করে embed করা অপচয়। প্রতিটি টুকরোর একটি আঙুলের ছাপ (hash) রাখুন:

```python
import hashlib

def mark(chunk, version="embeddinggemma/1"):
    return hashlib.sha256(f"{version}|{chunk}".encode()).hexdigest()[:8]

def plan(index, fresh):
    """index: {id: mark} now stored. fresh: {id: text} from the real documents."""
    marks = {id: mark(text) for id, text in fresh.items()}
    return {"add": sorted(marks.keys() - index.keys()),
            "change": sorted(id for id in marks.keys() & index.keys() if marks[id] != index[id]),
            "delete": sorted(index.keys() - marks.keys()),
            "same": sum(marks[id] == index.get(id) for id in marks)}

old = {"delivery-0": "Fee is 60 taka.", "hours-0": "7 to 9.", "winter-0": "Winter offer: free samosa."}
index = {id: mark(text) for id, text in old.items()}
new = {"delivery-0": "Fee is 80 taka.", "hours-0": "7 to 9.", "eid-0": "Closed on Eid day."}
print(plan(index, new))
```

```text [আউটপুট]
{'add': ['eid-0'], 'change': ['delivery-0'], 'delete': ['winter-0'], 'same': 1}
```

তিনটি জিনিস লক্ষ্য করুন। **delete**-এর ঘরটি সবাই ভোলেন, তাই শীতের offer গরমেও চলে। `version`-এ embedding model আর chunking-এর নাম আছে, তাই model বদলালে সব ছাপ বদলে যায় আর সবকিছু নিজে থেকেই নতুন হয়। আর বদলায়নি এমনগুলোয় **এক পয়সাও** খরচ নেই।

### ২. একটি document, একসাথে

একটি document-এর পুরোনো টুকরো মুছে নতুনগুলো বসানোর মাঝখানে কেউ প্রশ্ন করলে অর্ধেক দেখবেন। তাই সব এক transaction-এ। SQLite দিয়ে দেখি, PostgreSQL-এ হুবহু একই ভাবনা:

```python
import sqlite3

db = sqlite3.connect(":memory:")
db.execute("CREATE TABLE chunks (id TEXT PRIMARY KEY, doc TEXT, body TEXT, mark TEXT)")

def save_document(doc, pieces, embed):
    stored = dict(db.execute("SELECT id, mark FROM chunks WHERE doc = ?", (doc,)))
    todo = plan(stored, {f"{doc}-{n}": text for n, text in enumerate(pieces)})
    texts = {f"{doc}-{n}": text for n, text in enumerate(pieces)}
    changed = todo["add"] + todo["change"]
    embed([texts[id] for id in changed])                 # slow part, before the transaction
    with db:
        db.executemany("DELETE FROM chunks WHERE id = ?", [(id,) for id in todo["delete"]])
        db.executemany("REPLACE INTO chunks VALUES (?, ?, ?, ?)", [(id, doc, texts[id], mark(texts[id])) for id in changed])
    return todo

def fake_embed(texts):
    print("  embedded:", texts)

save_document("rules", ["Fee 60.", "Open 7 to 9.", "Winter offer."], fake_embed)
print(save_document("rules", ["Fee 80.", "Open 7 to 9."], fake_embed))
print(db.execute("SELECT id, body FROM chunks").fetchall())
```

```text [আউটপুট]
  embedded: ['Fee 60.', 'Open 7 to 9.', 'Winter offer.']
  embedded: ['Fee 80.']
{'add': [], 'change': ['rules-0'], 'delete': ['rules-2'], 'same': 1}
[('rules-1', 'Open 7 to 9.'), ('rules-0', 'Fee 80.')]
```

ধীর কাজটি (embed) transaction-এর **বাইরে**, নাহলে সেই কয়েক সেকেন্ড table আটকে থাকত।

### ৩. কে জানাবে যে বদলেছে

| পথ | কত তাজা | কখন |
| --- | --- | --- |
| প্রতি রাতে সব মেলানো | একদিন পুরোনো | শুরুতে, আর **সব সময় পাশে** |
| Save-এর সঙ্গে queue-তে কাজ | কয়েক সেকেন্ড | নিজের app-এ লেখা document |
| Webhook (Drive, Notion) | কয়েক মিনিট | বাইরের document |

Webhook মাঝে মাঝে হারায়। তাই রাতের মেলানোটি রেখে দিন, ভুলে যাওয়াগুলো ধরবে।

দাম, stock, অর্ডারের অবস্থা? এগুলো index-এ **নয়**। প্রতি মিনিটে বদলায় এমন তথ্য সরাসরি database থেকে, [tool](./tool-calling) দিয়ে।

### ৪. অনুমতি: কপি নয়, এখনকারটি

করিমকে "suppliers" দেখার অনুমতি থেকে সরানো হলো। Index-এ যদি অনুমতির কপি থাকে, রাত পর্যন্ত তিনি দেখতে থাকবেন। তাই টুকরোর সঙ্গে রাখুন শুধু কোন document, আর অনুমতি দেখুন **প্রশ্নের মুহূর্তে**:

```python
CAN_READ = {"karim": {"rules", "suppliers"}, "mitu": {"rules"}}
CHUNKS = [("suppliers", "Milk 90 taka from Rahim"), ("rules", "Fee 80"), ("rules", "Open 7 to 9")]

def visible(user):
    return [body for doc, body in CHUNKS if doc in CAN_READ.get(user, set())]

print("before:", visible("karim"))
CAN_READ["karim"].discard("suppliers")
print("after: ", visible("karim"))
print("nobody:", visible("stranger"))
```

```text [আউটপুট]
before: ['Milk 90 taka from Rahim', 'Fee 80', 'Open 7 to 9']
after:  ['Fee 80', 'Open 7 to 9']
nobody: []
```

অচেনা মানুষ পান **খালি**, সব নয়। Default সব সময় "না"।

::: warning Cache-ও একটি কপি
উত্তর cache করলে key-তে document-এর version আর মানুষের দল রাখুন। নাহলে নিয়ম বদলেছে, index-ও বদলেছে, তবু cache থেকে পুরোনো ৬০ টাকা।
:::

## বলুন তো, কী মুছতে হবে?

গ্রাহক বললেন, "আমার সব তথ্য মুছে দিন।" মূল table থেকে মুছলেন। আর কোথায়?

::: details উত্তর দেখুন
Index-এর টুকরো আর vector (vector থেকেও লেখার অনেকটা আন্দাজ করা যায়), উত্তরের cache, trace আর log, eval-এর উদাহরণ, আর provider-এর কাছে রাখা কপি। আগে থেকে তালিকা না থাকলে সেদিন খুঁজে পাবেন না।
:::

## সাধারণ ভুল

**১. শুধু যোগ, কখনো মোছা নয়।** কয়েক মাসে index-এর অর্ধেক মৃত নিয়ম।

**২. Model বদলে শুধু নতুনগুলো নতুন model-এ।** দুই মানচিত্র এক table-এ, ফল এলোমেলো।

**৩. তাজা কি না না মাপা।** একটি সংখ্যা রাখুন: "সবচেয়ে পুরোনো অমীমাংসিত বদলটি কত মিনিটের?"

## পাঁচ লাইনে সারাংশ

1. Index কপি, আসল নয়।
2. Hash দিয়ে শুধু বদলানোটুকু, আর মোছাটাও।
3. এক document-এর বদল একসাথে।
4. প্রতি মিনিটে বদলানো তথ্য index-এ নয়।
5. অনুমতি প্রশ্নের মুহূর্তে, default "না"।

## নিজেকে যাচাই করুন

**১. একটি লম্বা document-এর শুরুতে এক লাইন যোগ হলো। আমাদের id-তে (`rules-0`, `rules-1`) কী হবে?**

::: details উত্তর
সব নম্বর এক ঘর সরে যায়, তাই সব টুকরো "বদলেছে" দেখায়, সব আবার embed হয়। শিরোনাম ধরে id দিলে শুধু ওই অংশটি বদলাবে।
:::

**২. নতুন নিয়ম ১ জানুয়ারি থেকে। আজ ২৮ ডিসেম্বর। কী করবেন?**

::: details উত্তর
টুকরোয় `valid_from` আর `valid_to` রাখুন, খোঁজার সময় আজকের তারিখে ছাঁকুন। দুটোই index-এ থাকুক, ঠিক দিনে নিজে নিজে বদলাবে।
:::

## হাতে-কলমে

`valid_from`/`valid_to`-সহ ছাঁকনিটি লিখুন।

::: details সমাধান
```python
from datetime import date

RULES = [{"text": "Fee is 60 taka.", "from": date(2026, 1, 1), "to": date(2026, 12, 31)},
         {"text": "Fee is 80 taka.", "from": date(2027, 1, 1), "to": None}]

def valid(rules, day):
    return [r["text"] for r in rules if r["from"] <= day and (r["to"] is None or day <= r["to"])]

print(valid(RULES, date(2026, 12, 28)), valid(RULES, date(2027, 1, 1)))
```

```text [আউটপুট]
['Fee is 60 taka.'] ['Fee is 80 taka.']
```
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- Hash-এর ভেতরে কী কী থাকবে, কেন?
- রাতের মেলানো কেন সব সময় লাগে?
- অনুমতি কখন দেখবেন?
