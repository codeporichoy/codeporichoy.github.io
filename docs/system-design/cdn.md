# ২৬. CDN: কাছের দোকান থেকে

> **এই অধ্যায় শেষে পারবেন:** CDN কখন লাগে তা হিসাব করে বলতে, `Cache-Control` ঠিক লিখতে, আর ফাইল বদলালে পুরোনোটি না দেখানোর উপায় বের করতে।
>
> **আগে জানা দরকার:** [Cache](./caching), [HTTP](./http-https)

## গল্প দিয়ে শুরু

রিনার চা এখন বিদেশেও বিখ্যাত। London-এর একজন মেনু খোলেন, ছবি আসে ঢাকা থেকে: এক এক করে, ধীরে। Code ঠিক, server ফাঁকা, দোষ পৃথিবীর আকারের। আলো নিজেও London-ঢাকা ঘুরতে সময় নেয়।

পৃথিবী ছোট করা যায় না। কিন্তু চা-পাতার প্যাকেট London-এর দোকানে **আগেই রেখে আসা** যায়।

## সহজ করে ভাবুন: শাখা দোকান

CDN মানে পৃথিবীর শত শত শহরে ছোট ছোট গুদাম (**edge** বা PoP)। মানুষ যান সবচেয়ে কাছেরটিতে। সেখানে না থাকলে গুদাম নিজে আপনার server (**origin**) থেকে একবার এনে রেখে দেয়।

```mermaid
flowchart LR
  L1[London ১] --> E1[Edge London]
  L2[London ২] --> E1
  D[Delhi] --> E2[Edge Delhi]
  E1 -- শুধু প্রথমবার --> O[(Origin: ঢাকা)]
  E2 -- শুধু প্রথমবার --> O
```

## কোডে দেখি

### ১. কত বাঁচে

```python
class Edge:
    def __init__(self, near_ms, origin_ms):
        self.near, self.origin, self.files, self.misses = near_ms, origin_ms, {}, 0
    def get(self, path, now, max_age):
        saved = self.files.get(path)
        if saved is not None and now - saved < max_age:
            return self.near, "HIT"
        self.misses += 1
        self.files[path] = now
        return self.near + self.origin, "MISS"

london = Edge(near_ms=10, origin_ms=180)
times = [london.get("/tea.jpg", now, max_age=3600) for now in range(5)]
print(times)

edge = Edge(10, 180)
total = sum(edge.get("/tea.jpg", n // 100, 3600)[0] for n in range(100_000))
print(f"average {total / 100_000:.1f} ms, origin was asked {edge.misses} time")
```

```text [আউটপুট]
[(190, 'MISS'), (10, 'HIT'), (10, 'HIT'), (10, 'HIT'), (10, 'HIT')]
average 10.0 ms, origin was asked 1 time
```

দ্বিতীয় লাভটি হয়তো আরও বড়: এক লাখ ছবির মাত্র একটি এসেছে আপনার server-এ।

### ২. Cache-Control: নিজের কথা নিজে লিখুন

| Header | মানে | কোথায় |
| --- | --- | --- |
| `public, max-age=31536000, immutable` | এক বছর, কখনো জিজ্ঞেসও কোরো না | নামে fingerprint-সহ ফাইল |
| `public, max-age=60, s-maxage=600` | Browser ১ মিনিট, CDN ১০ মিনিট | হোমপেজ |
| `public, max-age=60, stale-while-revalidate=300` | মেয়াদের পরেও দেখাও, পেছনে তাজা করো | মেনু |
| `private, no-cache` | শুধু এই browser, প্রতিবার জিজ্ঞেস | নিজের profile |
| `no-store` | কোথাও রেখো না | ব্যাংকের page |

```python
def header(kind):
    return {
        "app.3f9a.js": "public, max-age=31536000, immutable",
        "home": "public, max-age=60, s-maxage=600",
        "my account": "private, no-cache",
    }[kind]

for kind in ("app.3f9a.js", "home", "my account"):
    print(f"{kind:12} {header(kind)}")
```

```text [আউটপুট]
app.3f9a.js  public, max-age=31536000, immutable
home         public, max-age=60, s-maxage=600
my account   private, no-cache
```

নামটি ধোঁকা দেয়: `no-cache` মানে "রেখো না" নয়, মানে "রাখো, কিন্তু ব্যবহারের আগে জিজ্ঞেস করো"। না রাখতে `no-store`।

### ৩. ফাইল বদলেছে, মানুষ পুরোনোটি দেখছেন

Browser-এ রাখা copy আপনি মুছতে পারেন না। তাই **নাম বদলান**:

```python
import hashlib

def fingerprint(name, content):
    stem, dot, ext = name.rpartition(".")
    return f"{stem}.{hashlib.sha256(content.encode()).hexdigest()[:6]}{dot}{ext}"

print(fingerprint("app.js", "price = 10"))
print(fingerprint("app.js", "price = 12"))
print(fingerprint("app.js", "price = 10"), "<- same content, same name")
```

```text [আউটপুট]
app.005a28.js
app.0d8123.js
app.005a28.js <- same content, same name
```

HTML-এর মেয়াদ ছোট, তার ভেতরের ফাইলের নামে আঙুলের ছাপ, মেয়াদ এক বছর। Vite, Next.js এটি নিজেই করে। CDN-এ আটকে থাকা জিনিস সরাতে **purge**-ও আছে, তবে সেটি জরুরি ব্যবস্থা।

### ৪. Push আর pull

- **Pull CDN:** কেউ চাইলে আনে। প্রায় সবাই এটি।
- **Push CDN:** আপনি আগেই পাঠিয়ে রাখেন। বড় ফাইল, জানা সময়ের ভিড় (নতুন সিনেমা, game-এর update)।

### ৫. হাজার edge, একটি origin

মেয়াদ শেষ হলে ৩০০ শহরের edge একসাথে origin-এ আসে, অর্থাৎ [stampede](./cache-problems)। মাঝে একটি বড় গুদাম (**origin shield**) রাখলে ৩০০-র বদলে একটি।

```python
edges = [Edge(10, 0) for _ in range(300)]
shield = Edge(0, 180)
direct = through = 0
for e in edges:
    if e.get("/live.json", 0, 5)[1] == "MISS":
        direct += 1
        through += shield.get("/live.json", 0, 5)[1] == "MISS"
print("origin requests:", direct, "without a shield,", through, "with one")
```

```text [আউটপুট]
origin requests: 300 without a shield, 1 with one
```

## শুধু ছবি নয়

আজকের CDN আরও পারে: TLS কাছে খোলা (হাত মেলানো দ্রুত), আক্রমণের ভিড় (DDoS) মুখে নেওয়া, ছবি ছোট করা, আর edge-এ ছোট code চালানো। **API-ও** লাভ পায়: সবার জন্য এক এমন `GET /menu` ১০ সেকেন্ড রাখলেও ভিড়ের দিনে জীবন বাঁচে।

ভিডিওর জন্য CDN ছাড়া উপায়ই নেই, [অধ্যায় ৬৭](./video-streaming)-এ দেখবেন।

## বলুন তো, কোন header?

(ক) `logo.png`, কখনো কখনো বদলায়, নাম একই। (খ) Live score JSON। (গ) চালানের PDF, শুধু মালিকের। (ঘ) `main.8c1f.css`।

::: details উত্তর দেখুন
ক: `public, max-age=3600` সাথে ETag, আর সবচেয়ে ভালো নামে fingerprint বসানো। খ: `public, max-age=0, s-maxage=2`: CDN দুই সেকেন্ড, browser প্রতিবার জিজ্ঞেস। গ: `private, no-store`, সই করা URL দিয়ে। ঘ: এক বছর + `immutable`।
:::

## সাধারণ ভুল

**১. `Set-Cookie`-সহ page `public` করা।** একজনের login cookie edge-এ জমে, তারপর হাজারজন তাঁর নামে ঢোকেন। ব্যক্তিগত কিছু থাকলে `private`।

**২. HTML-এর মেয়াদ এক বছর।** নতুন version বের করলেন, কেউ দেখলেন না, আর ডাকার উপায়ও নেই। HTML সব সময় ছোট।

**৩. প্রতি URL-এ `?utm=...` আলাদা চাবি।** একই page হাজার নামে জমে, hit প্রায় শূন্য। CDN-এ অদরকারি query বাদ দিতে বলুন।

## পাঁচ লাইনে সারাংশ

1. CDN দূরত্ব কমায়, origin-ও বাঁচায়।
2. Browser-এর copy মোছা যায় না, তাই নামে fingerprint।
3. HTML-এর মেয়াদ ছোট, fingerprint-সহ ফাইলের এক বছর।
4. ব্যক্তিগত জিনিস `private`, গোপন জিনিস `no-store`।
5. Origin shield হাজার edge-কে এক দরজায় আনে।

## নিজেকে যাচাই করুন

**১. সব মানুষ এক শহরে হলে CDN লাগে?**

::: details উত্তর
দূরত্বে লাভ কম, তবু origin-এর ভার, TLS আর DDoS থেকে বাঁচার লাভ থাকে।
:::

**২. মানুষ কাছের edge-এ যায় কীভাবে?**

::: details উত্তর
Anycast (একই IP, network নিজে কাছেরটিতে নেয়) বা DNS (আপনার জায়গা বুঝে ঠিকানা দেয়)।
:::

**৩. ব্যক্তিগত page কি দ্রুত করা যায় না?**

::: details উত্তর
যায়: কাঠামোটুকু CDN থেকে, নিজের অংশটুকু পরে ছোট API ডাকে। আর TLS edge-এ খোলে বলে হাত মেলানোও দ্রুত।
:::

## হাতে-কলমে

নিজের পছন্দের একটি site-এর একটি ছবি বা script-এর header দেখুন। CDN hit হলো কি না কীভাবে বুঝবেন?

::: details সমাধান
```bash
curl -sI https://codeporichoy.github.io/ | grep -iE "cache-control|age|x-cache|etag"
```

`age: 120` মানে edge-এ ১২০ সেকেন্ড ধরে আছে। `x-cache: HIT` মানে origin-এ যায়নি। নামগুলো CDN ভেদে একটু আলাদা (`cf-cache-status` ইত্যাদি)।
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- CDN-এর দুটি আলাদা লাভ?
- `no-cache` আর `no-store`-এর তফাত?
- ফাইল বদলালে মানুষ নতুনটি পাবেন কীভাবে?
