# ৪৬. Encryption, Hash ও ডেটা বাঁচানো

> **এই অধ্যায় শেষে পারবেন:** Encrypt, hash, sign আর encode-এর মধ্যে ঠিকটি বাছতে, আর একটি system-এর সম্ভাব্য আক্রমণ তালিকা করে ওষুধ বসাতে।
>
> **আগে জানা দরকার:** [Auth](./auth)

## গল্প দিয়ে শুরু

করিম গর্ব করে বলল, "সব password encrypt করে রেখেছি!" রিনা জিজ্ঞেস করলেন, "চাবি কোথায়?" "একই server-এ, পাশের ফাইলে।" চোর এলে তো দুটোই নেবে।

আসল ভুলটা আরও গোড়ায়: password **encrypt** করারই কথা নয়। যা কখনো ফেরত পড়তে হবে না, তা এমনভাবে রাখুন যেন আপনি নিজেও পড়তে না পারেন।

## সহজ করে ভাবুন: চারটি শব্দ, চারটি কাজ

| | ফেরত পাওয়া যায়? | কার জন্য | দোকানে |
| --- | --- | --- | --- |
| **Encode** (base64) | হ্যাঁ, যে কেউ | পাঠানোর সুবিধা | অন্য হরফে লেখা, গোপন নয় |
| **Encrypt** (AES) | হ্যাঁ, চাবি থাকলে | গোপন রাখা | তালা দেওয়া বাক্স |
| **Hash** (SHA-256, argon2) | না | মেলানো | কাগজ-কলের গুঁড়া, আঙুলের ছাপ |
| **Sign** (HMAC, RSA) | (পড়াই যায়) | কে লিখেছে, বদলায়নি তো | সই আর মোহর |

## কোডে দেখি

### ১. Password: ধীর hash, আলাদা নুন

```python
import hashlib, hmac, os, time

def quick(password):
    return hashlib.sha256(password.encode()).hexdigest()[:12]

print("same password, same hash:", quick("tea123") == quick("tea123"))

def store(password):
    salt = os.urandom(16)
    return salt, hashlib.scrypt(password.encode(), salt=salt, n=2**14, r=8, p=1)

def check(password, record):
    salt, digest = record
    return hmac.compare_digest(hashlib.scrypt(password.encode(), salt=salt, n=2**14, r=8, p=1), digest)

mitu, bhola = store("tea123"), store("tea123")
print("same password, different records:", mitu[1] != bhola[1])
print("right:", check("tea123", mitu), "| wrong:", check("tea124", mitu))

start = time.perf_counter(); quick("x"); fast = time.perf_counter() - start
start = time.perf_counter(); check("x", mitu); slow = time.perf_counter() - start
print("scrypt is over 100 times slower:", slow > 100 * fast)
```

```text [আউটপুট]
same password, same hash: True
same password, different records: True
right: True | wrong: False
scrypt is over 100 times slower: True
```

- **নুন (salt)** প্রতিজনে আলাদা, তাই একজনেরটা ভাঙলে বাকিদের কিছু হয় না, আর আগে বানানো তালিকা (rainbow table) অচল।
- **ধীর** ইচ্ছা করে। আপনার ৫০ ms কিছু নয়, কিন্তু যে কোটি আন্দাজ করছে তার কয়েক বছর।

এখন নতুন কাজে **argon2id** প্রথম পছন্দ, bcrypt আর scrypt-ও ঠিক আছে। SHA-256 একা কখনো নয়, সে দ্রুত হওয়ার জন্যই বানানো।

### ২. Symmetric আর asymmetric

- **Symmetric** (AES-GCM): এক চাবিতে তালা আর খোলা। দ্রুত, তাই সব বড় ডেটায়। সমস্যা: চাবি অন্যজনকে দেবেন কীভাবে?
- **Asymmetric** (RSA, ECC): দুটি চাবি। Public দিয়ে তালা, private দিয়ে খোলা। ধীর, তাই শুধু শুরুতে, চাবি ঠিক করতে আর সই করতে।

HTTPS দুটোই মেলায় ([অধ্যায় ৯](./http-https)-এ Diffie-Hellman দেখেছেন)। নিজের cipher লিখবেন না। তবু ভাবনাটি দেখতে একটি **খেলনা**:

```python
def keystream(key, nonce, length):
    out, counter = b"", 0
    while len(out) < length:
        out += hashlib.sha256(key + nonce + counter.to_bytes(4)).digest()
        counter += 1
    return out[:length]

def toy_crypt(key, nonce, data):
    return bytes(a ^ b for a, b in zip(data, keystream(key, nonce, len(data))))

key = b"k" * 32
a = toy_crypt(key, b"nonce-1", b"bhola owes 500")
print("locked:", a.hex()[:20], "... opened:", toy_crypt(key, b"nonce-1", a))

b = toy_crypt(key, b"nonce-1", b"rina  owes 900")
leak = bytes(x ^ y for x, y in zip(a, b))
print("same nonce twice leaks where they match:", [i for i, x in enumerate(leak) if x == 0])
```

```text [আউটপুট]
locked: 366eb638466708908842 ... opened: b'bhola owes 500'
same nonce twice leaks where they match: [5, 6, 7, 8, 9, 10, 12, 13]
```

শেষ লাইনটি একটি বিখ্যাত ভুল: একই nonce দুবার ব্যবহার করলে চাবি না জেনেও দুটি লেখার মিল বেরিয়ে আসে। তাই তৈরি library (`cryptography`, libsodium) নিন, আর nonce প্রতিবার নতুন।

### ৩. চাবি রাখা: খামের ভেতরে খাম

ডেটা তালা দেওয়া সহজ। কঠিন হলো চাবি। **Envelope encryption:**

1. প্রতিটি গ্রাহকের জন্য আলাদা **data key** দিয়ে ডেটা তালা
2. সেই data key-কে একটি **master key** দিয়ে তালা দিয়ে ডেটার পাশেই রাখা
3. Master key থাকে **KMS**-এ (cloud-এর বিশেষ যন্ত্র), কখনো বেরোয় না, আর প্রতিটি ব্যবহার লেখা থাকে

```python
master = os.urandom(32)

def seal(text):
    data_key, nonce = os.urandom(32), os.urandom(12)
    return {"nonce": nonce, "text": toy_crypt(data_key, nonce, text), "key": toy_crypt(master, nonce, data_key)}

def open_sealed(box):
    return toy_crypt(toy_crypt(master, box["nonce"], box["key"]), box["nonce"], box["text"])

customers = {"mitu": seal(b"Mirpur 10"), "bhola": seal(b"Old Dhaka")}
print(open_sealed(customers["mitu"]))
customers["bhola"]["key"] = None
print("bhola asked to be forgotten; his data key is gone, so are all his backups")
```

```text [আউটপুট]
b'Mirpur 10'
bhola asked to be forgotten; his data key is gone, so are all his backups
```

দুটি বড় লাভ: master বদলাতে TB ডেটা আবার তালা দিতে হয় না, শুধু ছোট চাবিগুলো। আর কাউকে "মুছতে" চাইলে তাঁর চাবি ফেলে দিলেই সব backup-সহ অপাঠ্য (**crypto-shredding**)।

### ৪. না রাখাই সেরা তালা

```python
vault = {}

def tokenize(card):
    token = "tok_" + hashlib.sha256(os.urandom(16)).hexdigest()[:8]
    vault[token] = card
    return token, "**** " + card[-4:]

token, shown = tokenize("4111111111111111")
print("our database keeps:", token[:4] + "...", shown)
```

```text [আউটপুট]
our database keeps: tok_... **** 1111
```

Card নম্বর থাকে শুধু payment কোম্পানির ঘরে, আপনার কাছে একটি অর্থহীন token আর শেষ চার অঙ্ক। চোর এলে নেওয়ার কিছু নেই। **যা রাখেননি তা ফাঁসও হয় না।**

## কোথায় কোথায় তালা

| জায়গা | কীভাবে |
| --- | --- |
| পথে (in transit) | TLS সবখানে, ভেতরের service-এর মাঝেও |
| জমা (at rest) | Disk আর backup encryption, cloud-এ সাধারণত এক click |
| বিশেষ কলাম (জাতীয় পরিচয়পত্র) | App-এর স্তরে envelope encryption |
| Code-এর গোপন কথা | Secret manager, `git`-এ কখনো নয় |

**আক্রমণ ধরে ভাবা (threat modeling):** প্রতিটি বাক্স আর তীরের পাশে ছয়টি প্রশ্ন, নাম STRIDE: কেউ কি অন্যের **ছদ্মবেশ** নিতে পারে, ডেটা **বদলাতে**, কাজ করে **অস্বীকার** করতে, তথ্য **ফাঁস** করতে, সেবা **বন্ধ** করতে, নিজের **ক্ষমতা বাড়াতে**? আধা ঘণ্টার এই আঁকিবুকি অনেক সময় মাসের খাটুনি বাঁচায়।

আর সবচেয়ে চেনা দরজাগুলো: জোড়া দিয়ে লেখা SQL (parameter দিন), মানুষের লেখা সরাসরি HTML-এ (escape), বাইরের দেওয়া URL server থেকে খোলা (SSRF), আর **পুরোনো library**।

## বলুন তো, কোনটি?

(ক) Password। (খ) গ্রাহকের ঠিকানা, delivery-তে লাগবে। (গ) নামানো ফাইল মাঝপথে বদলায়নি তা দেখা। (ঘ) Webhook সত্যিই payment কোম্পানির কি না। (ঙ) ছবিকে JSON-এর ভেতরে পাঠানো।

::: details উত্তর দেখুন
ক: ধীর hash (argon2id)। খ: encrypt। গ: hash (SHA-256)। ঘ: sign (HMAC)। ঙ: encode (base64), কোনো নিরাপত্তা নেই তাতে।
:::

## সাধারণ ভুল

**১. "HTTPS আছে, তাই নিরাপদ।"** পথটুকু। Database খোলা থাকলে পথের তালায় কী হবে?

**২. চাবি আর ডেটা এক জায়গায়।** তালার গায়ে চাবি ঝোলানো। KMS বা secret manager।

**৩. একবার `git`-এ ওঠা key পরের commit-এ মুছে নিশ্চিন্ত।** ইতিহাসে আছে, আর robot মিনিটেই খুঁজে পায়। Key-টি **বদলে** ফেলুন।

## পাঁচ লাইনে সারাংশ

1. Encode, encrypt, hash, sign: চার আলাদা কাজ।
2. Password: নুন + ধীর hash।
3. নিজের cipher নয়, তৈরি library।
4. Envelope: ডেটার চাবি আলাদা, master KMS-এ।
5. যা লাগে না তা রাখবেন না।

## নিজেকে যাচাই করুন

**১. Hash-ও কি ভাঙা যায়?**

::: details উত্তর
উল্টানো যায় না, কিন্তু আন্দাজ করে মেলানো যায়। তাই ধীর hash, আর ফাঁস হওয়া password নিতে মানা করা।
:::

**২. Quantum computer এলে?**

::: details উত্তর
Symmetric আর hash মোটামুটি টিকে যায়। RSA আর ECC যায় না, তাই নতুন মান (ML-KEM) TLS-এ ইতিমধ্যে ঢুকছে। আপনার কাজ library আর server হালনাগাদ রাখা।
:::

**৩. End-to-end encryption আলাদা কী?**

::: details উত্তর
মাঝের server-ও পড়তে পারে না, চাবি শুধু দুই ফোনে। [অধ্যায় ৬৬](./chat)-এ দেখবেন।
:::

## হাতে-কলমে

"গ্রাহকের ফোন নম্বর দিয়ে খুঁজতে হবে, কিন্তু database ফাঁস হলেও যেন পড়া না যায়।" কীভাবে?

::: details সমাধান
```python
INDEX_KEY = b"kept in the KMS"

def blind_index(phone):
    return hmac.new(INDEX_KEY, phone.encode(), hashlib.sha256).hexdigest()[:16]

table = {blind_index("01711000000"): seal(b"01711000000")}
found = table[blind_index("01711000000")]
print("found by phone:", open_sealed(found))
```

```text [আউটপুট]
found by phone: b'01711000000'
```

সাধারণ hash হলে চোর সব সম্ভাব্য নম্বর (কয়েক কোটি) hash করে মিলিয়ে ফেলত। চাবিসহ hash (HMAC) সেটি আটকায়। সীমা: শুধু পুরো নম্বর মেলানো যায়, "০১৭ দিয়ে শুরু" নয়।
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- চার শব্দের তফাত দোকানের ভাষায়?
- Password-এ নুন আর ধীরতা কেন?
- Envelope encryption-এর দুই লাভ?
