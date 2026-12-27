# ৫৫. MongoDB: document ধরে রাখা

> **এই অধ্যায় শেষে পারবেন:** MongoDB-তে document রাখতে ও খুঁজতে, "ভেতরে রাখব, না আলাদা" ঠিক করতে, আর PostgreSQL-এর `jsonb`-র সঙ্গে তুলনা করতে।
>
> **আগে জানা দরকার:** [JSONB](./jsonb), [Denormalization](./denormalization)
>
> **শুরু:** `play`

## গল্প দিয়ে শুরু

মামা বাজার থেকে ফেরেন **একটি থলে** নিয়ে: সবজি, মাছ, রসিদ, ফেরতের টাকা, সব একসাথে। বাড়ি এসে একটানে সব পাওয়া যায়। রিনা হলে সবজি এক তাকে, মাছ ফ্রিজে, রসিদ খাতায়।

মামার থলে এক টানে পড়া যায়। কিন্তু "এ মাসে মোট কত টাকার মাছ?" জানতে **সব** থলে খুলতে হয়।

## সহজ করে ভাবুন

| PostgreSQL | MongoDB |
| --- | --- |
| টেবিল | collection |
| সারি | document (JSON-এর মতো, ভেতরে ভেতরে) |
| column আগে বলা | প্রতিটি document আলাদা হতে পারে |
| `JOIN` | সাধারণত ভেতরেই রাখা, দরকারে `$lookup` |

মূল ভাবনা: **যা একসাথে পড়েন, তা একসাথে রাখুন।**

## কোডে দেখি

```bash
docker run -d --name docs -p 27017:27017 -m 700m mongo:9 --replSet shop --wiredTigerCacheSizeGB 0.25 > /dev/null
until docker exec docs mongosh --quiet --eval "db.runCommand('ping').ok" 2> /dev/null | grep -q 1; do sleep 0.5; done
docker exec docs mongosh --quiet --eval "rs.initiate({_id: 'shop', members: [{_id: 0, host: 'localhost:27017'}]}).ok"
until docker exec docs mongosh --quiet --eval "db.hello().isWritablePrimary" | grep -q true; do sleep 0.3; done
```

```text [আউটপুট]
1
```

(`--replSet` একজনের দল, কারণ transaction শুধু replica set-এ চলে। Python-এ `pip install pymongo`।)

### ১. রাখা আর খোঁজা

```python
from pymongo import MongoClient

client = MongoClient("mongodb://localhost:27017/?directConnection=true")
shop = client.shop
shop.orders.insert_many([
    {"_id": 1, "guest": {"name": "Mitu", "area": "Mirpur"}, "lines": [{"item": "tea", "qty": 2, "price": 20}, {"item": "bun", "qty": 1, "price": 15}]},
    {"_id": 2, "guest": {"name": "Karim", "area": "Banani"}, "lines": [{"item": "cake", "qty": 1, "price": 80}], "gift_note": "Happy birthday!"},
    {"_id": 3, "guest": {"name": "Mitu", "area": "Mirpur"}, "lines": [{"item": "tea", "qty": 1, "price": 20}]},
])
print(shop.orders.find_one({"_id": 1}))
print([order["_id"] for order in shop.orders.find({"lines.item": "tea", "guest.area": "Mirpur"})])
print(shop.orders.count_documents({"gift_note": {"$exists": True}}))
```

```text [আউটপুট]
{'_id': 1, 'guest': {'name': 'Mitu', 'area': 'Mirpur'}, 'lines': [{'item': 'tea', 'qty': 2, 'price': 20}, {'item': 'bun', 'qty': 1, 'price': 15}]}
[1, 3]
1
```

কোনো `CREATE TABLE` নেই, `gift_note` শুধু একজনের। `"lines.item": "tea"` list-এর **ভেতরে** ঢুকে খোঁজে।

### ২. ভেতরে বদলানো

```python
shop.orders.update_one({"_id": 3}, {"$push": {"lines": {"item": "bun", "qty": 2, "price": 15}}, "$set": {"status": "paid"}})
shop.orders.update_one({"_id": 1, "lines.item": "tea"}, {"$inc": {"lines.$.qty": 1}})
print(shop.orders.find_one({"_id": 3}, {"lines.item": 1, "status": 1}))
print(shop.orders.find_one({"_id": 1})["lines"][0])
```

```text [আউটপুট]
{'_id': 3, 'lines': [{'item': 'tea'}, {'item': 'bun'}], 'status': 'paid'}
{'item': 'tea', 'qty': 3, 'price': 20}
```

একটি document-এর বদল সবসময় এক শ্বাসে, transaction ছাড়াই। তাই ভালো নকশায় একসাথে বদলানো জিনিস এক document-এ থাকে।

### ৩. হিসাব: aggregation

`GROUP BY`-এর জায়গায় ধাপের পর ধাপ, এক ধাপের ফল পরেরটিতে:

```python
steps = [
    {"$unwind": "$lines"},                                                    # one document for every line
    {"$group": {"_id": "$lines.item", "taka": {"$sum": {"$multiply": ["$lines.qty", "$lines.price"]}}}},
    {"$sort": {"taka": -1, "_id": 1}},
]
print(list(shop.orders.aggregate(steps)))
```

```text [আউটপুট]
[{'_id': 'cake', 'taka': 80}, {'_id': 'tea', 'taka': 80}, {'_id': 'bun', 'taka': 45}]
```

SQL-এ তিন লাইনের কাজ। পারে, কিন্তু রিপোর্ট এর সবচেয়ে সুন্দর জায়গা নয়।

### ৪. Index, একই গল্প

```python
from random import Random

dice = Random(1)
shop.logs.insert_many({"guest": dice.randrange(5000), "what": "click"} for _ in range(100_000))

def looked_at(query):
    plan = shop.command("explain", {"find": "logs", "filter": query}, verbosity="executionStats")["executionStats"]
    return f"found {plan['nReturned']}, looked at {plan['totalDocsExamined']}"

print(looked_at({"guest": 42}))
shop.logs.create_index("guest")
print(looked_at({"guest": 42}))
```

```text [আউটপুট]
found 22, looked at 100000
found 22, looked at 22
```

ভেতরে সেই [B-tree](./btree)-ই, সেই "আগে `=`, পরে সীমা" নিয়মই।

### ৫. "যা খুশি" রাখার দাম

```python
shop.guests.insert_many([{"name": "Tuhin", "phone": "0171"}, {"name": "Nadia", "fone": "0172"}, {"name": "Salma", "phone": 173}])
print(shop.guests.count_documents({"phone": {"$type": "string"}}), "of", shop.guests.count_documents({}), "phones are usable")

shop.command("collMod", "guests", validator={"$jsonSchema": {"required": ["name", "phone"], "properties": {"phone": {"bsonType": "string"}}}})
try:
    shop.guests.insert_one({"name": "Rafi", "fone": "0173"})
except Exception as problem:
    print(type(problem).__name__, problem.details["errInfo"]["details"]["schemaRulesNotSatisfied"][0]["missingProperties"])
```

```text [আউটপুট]
1 of 3 phones are usable
WriteError ['phone']
```

Schema উধাও হয়নি, শুধু database থেকে **app-এর মাথায়** চলে গেছে। তাই production-এ validator দিন।

## ভেতরে, না আলাদা?

| ভেতরে (embed) | আলাদা (reference) |
| --- | --- |
| একসাথে পড়া হয় | আলাদা করেও লাগে |
| অল্প, আর বাড়ার সীমা আছে (অর্ডারের লাইন) | সীমাহীন (একটি ভিডিওর মন্তব্য) |
| ওই এক বাবারই | অনেকের (খাবারের দাম) |

একটি document-এর সীমা ১৬ MB। কিন্তু তার অনেক আগেই বড় document ধীর, কারণ একটি ঘর পড়তেও পুরোটা আনতে হয়।

## PostgreSQL + jsonb, না MongoDB?

MongoDB মানানসই যখন **প্রায় সব** তথ্য document-এর মতো, পড়া হয় id ধরে পুরোটা, আর শুরু থেকেই অনেক server-এ ভাগ (sharding ভেতরেই আছে)। PostgreSQL মানানসই যখন সম্পর্ক, রিপোর্ট, কড়া নিয়ম লাগে, আর **কিছু** অংশ ঢিলেঢালা, সেটুকু `jsonb`-তে।

সন্দেহ হলে PostgreSQL। সম্পর্ক সাধারণত পরে এসে হাজির হয়।

## বলুন তো, ভেতরে, না আলাদা?

(ক) অতিথির ঠিকানা, ১-৩টি। (খ) একটি ঘরের chat বার্তা। (গ) অর্ডারে খাবারের নাম আর দাম।

::: details উত্তর দেখুন
**ক: ভেতরে। খ: আলাদা**, সীমাহীন। **গ: ভেতরে কপি**, কারণ অর্ডারের দাম তখনকার দাম, মেনু বদলালেও বদলাবে না।
:::

## সাধারণ ভুল

**১. MongoDB-তে টেবিলের মতো নকশা।** সব আলাদা, প্রতি পাতায় পাঁচটি `$lookup`। তাহলে SQL-ই ভালো ছিল।

**২. ভেতরের list অবিরাম বাড়তে দেওয়া।** `$push` চলতেই থাকে, একদিন document বিশাল। আলাদা collection, বা মাস ধরে ভাগ।

**৩. "MongoDB-তে transaction নেই।"** ২০১৮ থেকে আছে, replica set-এ। তবে ঘন ঘন লাগলে নকশাটি আবার ভাবুন।

## পাঁচ লাইনে সারাংশ

1. যা একসাথে পড়েন, একসাথে রাখুন।
2. এক document-এর বদল এক শ্বাসে।
3. সীমাহীন list ভেতরে নয়।
4. Schema নেই মানে schema app-এর মাথায়, validator দিন।
5. সম্পর্ক বেশি হলে SQL।

## নিজেকে যাচাই করুন

**১. `w: "majority"` কী?**

::: details উত্তর
লেখা "হয়েছে" বলার আগে বেশির ভাগ replica-র কাছে পৌঁছাতে হবে, PostgreSQL-এর sync replication-এর মতো। এখন এটিই ডিফল্ট। এর কম হলে failover-এ সদ্য লেখা হারাতে পারে।
:::

**২. অতিথির নাম ৫০০ অর্ডারে কপি করা। তিনি নাম বদলালেন।**

::: details উত্তর
আগে ভাবুন: পুরোনো রসিদে পুরোনো নাম থাকাই কি ঠিক নয়? প্রায়ই হ্যাঁ। যদি না হয়, ৫০০টি বদলাতে হবে (`update_many`)। কপি মানে এই দায়, [denormalization](./denormalization)-এর মতোই।
:::

## হাতে-কলমে

Transaction দিয়ে দুই document-এর মধ্যে টাকা পাঠান, টাকা কম হলে কিছুই বদলাবে না।

::: details সমাধান
```python
shop.accounts.insert_many([{"_id": "Mitu", "taka": 100}, {"_id": "Bhola", "taka": 50}])

def transfer(giver, taker, taka):
    def work(session):
        taken = shop.accounts.update_one({"_id": giver, "taka": {"$gte": taka}}, {"$inc": {"taka": -taka}}, session=session)
        if taken.modified_count == 0:
            raise ValueError("not enough")
        shop.accounts.update_one({"_id": taker}, {"$inc": {"taka": taka}}, session=session)
    with client.start_session() as session:
        session.with_transaction(work)

transfer("Mitu", "Bhola", 70)
try:
    transfer("Mitu", "Bhola", 70)
except ValueError as problem:
    print(problem)
print(list(shop.accounts.find()))
client.close()
```

```text [আউটপুট]
not enough
[{'_id': 'Mitu', 'taka': 30}, {'_id': 'Bhola', 'taka': 120}]
```

`with_transaction` ঠোকাঠুকি হলে নিজেই আবার চালায়। তাই `work`-এর ভেতরে SMS পাঠাবেন না, দুবার যেতে পারে।
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- মামার থলে কোন প্রশ্নে ভালো, কোনটিতে খারাপ?
- ভেতরে রাখার তিন শর্ত?
- "Schema নেই" কথাটি কেন পুরো সত্যি নয়?
