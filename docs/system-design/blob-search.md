# ২১. ফাইল আর খোঁজা: Object Storage ও Search

> **এই অধ্যায় শেষে পারবেন:** ছবি-ভিডিও কোথায় আর কীভাবে রাখবেন তা ঠিক করতে, আর একটি ছোট inverted index লিখে search engine-এর ভেতরটা বুঝতে।
>
> **আগে জানা দরকার:** [Database বাছা](./choosing-database)

## গল্প দিয়ে শুরু

মিতু রিভিউ-সহ চায়ের ছবি তুলে দিল। করিম ছবিটি database-এর কলামেই ঢুকিয়ে দিল, কাজও করল। তিন মাস পরে backup নিতে ছয় ঘণ্টা লাগে, আর মেনু খুলতেও সময় লাগে।

একই সপ্তাহে রিনা বললেন, "মানুষ 'আদা চা' লিখে খোঁজে, আর তোমার app বলে কিছু নেই!" দুটি সমস্যা, দুটি আলাদা ধরনের রাখার জায়গা।

## সহজ করে ভাবুন: গুদাম আর সূচি

বড় বস্তা থাকে **গুদামে**, খাতায় লেখা থাকে শুধু "বস্তা নম্বর ৪১, তাক খ"। Database হলো খাতা, object storage হলো গুদাম।

| | Database | Object storage (S3 ধরনের) | File system / block |
| --- | --- | --- | --- |
| রাখে | ছোট, সাজানো তথ্য | বড় ফাইল, চাবি ধরে | Machine-এর নিজের disk |
| বদলানো | এক কলাম | পুরো ফাইল আবার | যেকোনো অংশ |
| দাম | বেশি | কয়েক গুণ কম | মাঝামাঝি |
| আকার | TB-তে কষ্ট | কার্যত অসীম | এক disk |

## কোডে দেখি

### ১. Server-কে মাঝে রাখবেন না

Video আপনার app server হয়ে গেলে server-এর সময়, memory, bandwidth সব যায়। তার বদলে **presigned URL**: server একটি সই করা টিকিট দেয়, মানুষ সরাসরি গুদামে রাখেন।

```mermaid
sequenceDiagram
  participant U as ফোন
  participant A as App
  participant S as Object storage
  U->>A: ছবি রাখতে চাই
  A-->>U: সই করা URL, ১০ মিনিটের
  U->>S: PUT ছবি (সরাসরি)
  U->>A: হয়ে গেছে, চাবি photos/42.jpg
  A->>A: database-এ শুধু চাবি লেখা
```

```python
import hashlib, hmac

SECRET = b"storage-secret"

def presign(key, expires):
    signature = hmac.new(SECRET, f"PUT {key} {expires}".encode(), hashlib.sha256).hexdigest()[:16]
    return f"/{key}?expires={expires}&sig={signature}"

def storage_accepts(url, now):
    key, _, query = url[1:].partition("?")
    parts = dict(p.split("=") for p in query.split("&"))
    good = presign(key, parts["expires"]) == url
    return "stored" if good and now < int(parts["expires"]) else "refused"

url = presign("photos/42.jpg", expires=600)
print(storage_accepts(url, now=100))
print(storage_accepts(url, now=700), "(too late)")
print(storage_accepts(url.replace("42", "1"), now=100), "(someone changed the name)")
```

```text [আউটপুট]
stored
refused (too late)
refused (someone changed the name)
```

### ২. বড় ফাইল টুকরো করে

```python
def chunks(data, size=4):
    return [data[i:i + size] for i in range(0, len(data), size)]

def fingerprint(chunk):
    return hashlib.sha256(chunk).hexdigest()[:6]

stored = {}
def upload(data):
    sent = 0
    recipe = []
    for c in chunks(data):
        f = fingerprint(c)
        if f not in stored:
            stored[f] = c
            sent += 1
        recipe.append(f)
    return recipe, sent

v1, sent1 = upload(b"tea tea tea and samosa..")
v2, sent2 = upload(b"tea tea tea and cake!!!!")
print("version 1:", len(v1), "chunks,", sent1, "sent")
print("version 2:", len(v2), "chunks,", sent2, "sent")
print(b"".join(stored[f] for f in v2))
```

```text [আউটপুট]
version 1: 6 chunks, 4 sent
version 2: 6 chunks, 2 sent
b'tea tea tea and cake!!!!'
```

তিনটি লাভ একসাথে: net কাটলে শুধু বাকি টুকরো, একই টুকরো দুবার রাখা হয় না (**deduplication**), আর একটু বদলালে শুধু বদলানো অংশ যায়। Dropbox আর Google Drive-এর হৃদয় এটিই।

### ৩. হারায় না কেন: erasure coding

তিনটি copy রাখলে তিন গুণ জায়গা। চালাক উপায়: ডেটাকে ভাগ করে একটু **বাড়তি অঙ্ক** রাখা, যা থেকে হারানোটি আবার বের করা যায়।

```python
a, b = b"tea!", b"cake"
parity = bytes(x ^ y for x, y in zip(a, b))
recovered = bytes(x ^ y for x, y in zip(parity, b))
print("lost a, rebuilt:", recovered)
print("space: 3 copies = 3.0x, 10 data + 4 parity =", (10 + 4) / 10, "x, survives any 4 losses")
```

```text [আউটপুট]
lost a, rebuilt: b'tea!'
space: 3 copies = 3.0x, 10 data + 4 parity = 1.4 x, survives any 4 losses
```

### ৪. Search: উল্টো খাতা

"কোন লেখায় কী শব্দ আছে" তো জানা। দরকার উল্টোটা: **"কোন শব্দ কোন কোন লেখায়?"** তাই নাম **inverted index**।

```python
import math, re
from collections import Counter, defaultdict

docs = {
    1: "Ginger tea",
    2: "Milk cake, soft milk cake",
    3: "Lemon tea",
    4: "Ginger biscuit with tea",
}

def words(text):
    return re.findall(r"[a-z]+", text.lower())

index = defaultdict(dict)
for doc, text in docs.items():
    for word, count in Counter(words(text)).items():
        index[word][doc] = count

print("tea   ->", index["tea"])
print("ginger->", index["ginger"])

def search(query):
    scores = Counter()
    for word in words(query):
        found = index.get(word, {})
        for doc, count in found.items():
            rare = math.log(1 + len(docs) / len(found))
            scores[doc] += rare * count / len(words(docs[doc]))
    return [(doc, round(score, 2)) for doc, score in scores.most_common()]

print(search("ginger tea"))
```

```text [আউটপুট]
tea   -> {1: 1, 3: 1, 4: 1}
ginger-> {1: 1, 4: 1}
[(1, 0.97), (4, 0.49), (3, 0.42)]
```

`rare` অংশটি বলে: বিরল শব্দ (ginger) মিললে দাম বেশি, সবখানে থাকা শব্দে (tea) কম। ছোট লেখায় মিললে আরও বেশি। এর নাম **TF-IDF**, আসল engine-এ তার উন্নত রূপ **BM25**।

### ৫. Search engine আসল copy নয়

```mermaid
flowchart LR
  A[App] --> P[(PostgreSQL: আসল)]
  P -- বদলের খবর --> Q[Queue] --> E[(Elasticsearch: খোঁজার copy)]
  S[খোঁজা] --> E
```

একটু দেরিতে মিললেও চলে। আর হারিয়ে গেলে আসল থেকে আবার বানানো যায়। দুই জায়গায় app নিজে লিখলে একদিন একটি ব্যর্থ হবে আর মিলবে না, তাই মাঝে queue বা **change data capture** ([অধ্যায় ৩২](./distributed-transactions))।

## বলুন তো, কোথায় রাখবেন?

(ক) গ্রাহকের profile ছবি। (খ) ছবিটির ক্যাপশন আর মালিক। (গ) এক কোটি পণ্যে "লাল জামা" খোঁজা। (ঘ) পাঁচ বছরের পুরোনো চালানের PDF, বছরে একবার লাগে।

::: details উত্তর দেখুন
ক: object storage, সামনে CDN। খ: database, সাথে ছবির চাবি। গ: search engine, database থেকে ভরা। ঘ: object storage-এর **ঠান্ডা** স্তর, দাম অনেক কম, বের করতে মিনিট থেকে ঘণ্টা।
:::

## সাধারণ ভুল

**১. `WHERE name LIKE '%tea%'` দিয়ে বড় search।** পুরো টেবিল পড়ে, বানান ভুল ধরে না, কোনটি বেশি মেলে তা-ও জানে না।

**২. ব্যবহারকারীর দেওয়া নামেই ফাইল রাখা।** দুজনের `photo.jpg` এক হয়ে যাবে, আর `../` দিয়ে দুষ্টুমিও। নিজে অনন্য চাবি বানান।

**৩. Bucket সবার জন্য খোলা রাখা।** সংবাদে আসা ডেটা ফাঁসের বড় অংশ এটি। ডিফল্টে বন্ধ, দেখাতে সই করা URL।

## পাঁচ লাইনে সারাংশ

1. বড় ফাইল object storage-এ, database-এ শুধু চাবি।
2. Presigned URL-এ ফাইল server ঘুরে যায় না।
3. টুকরো করলে আবার-শুরু, ভাগ-করে-রাখা, কম পাঠানো।
4. Inverted index: শব্দ → কোন কোন লেখা।
5. Search engine আসল copy নয়, আসল থেকে ভরা।

## নিজেকে যাচাই করুন

**১. Object storage-এ ফাইলের একটু অংশ বদলানো যায়?**

::: details উত্তর
না, পুরোটা নতুন করে। তাই log-এ লাইন যোগ করার কাজে নয়।
:::

**২. বাংলা search-এ বাড়তি কী লাগে?**

::: details উত্তর
একই অক্ষরের দুই রকম লেখা এক করা (normalization), আর "চায়ের", "চা" মেলানো (stemming)। Engine-এ বাংলা analyzer বাছুন।
:::

**৩. Autocomplete কি একই index?**

::: details উত্তর
আলাদা, শব্দের শুরু ধরে সাজানো, [অধ্যায় ৭২](./autocomplete)-এ।
:::

## হাতে-কলমে

`search`-এ বানান ভুল সামলান: শব্দটি index-এ না থাকলে সবচেয়ে কাছেরটি নিন (`difflib`)।

::: details সমাধান
```python
import difflib

def fix(query):
    out = []
    for word in words(query):
        close = difflib.get_close_matches(word, index, n=1)
        out.append(word if word in index else close[0] if close else word)
    return " ".join(out)

print(fix("gingr tee"), "->", search(fix("gingr tee"))[0])
```

```text [আউটপুট]
ginger tea -> (1, 0.97)
```
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- ছবি database-এ রাখলে কী হয়?
- Presigned URL-এর ধাপগুলো বলুন।
- Inverted index কী, আর বিরল শব্দের দাম বেশি কেন?
