# ৪০. Security: কোড নিরাপদ রাখা

> **এই অধ্যায় শেষে পারবেন:** Python অ্যাপের সবচেয়ে সাধারণ নিরাপত্তার ভুলগুলো চিনতে ও এড়াতে।
>
> **আগে জানা দরকার:** [ফাইল](./file-handling), [venv ও pip](./venv)

## গল্প দিয়ে শুরু

একটি ছোট অ্যাপ, পাসওয়ার্ড রাখা হুবহু লেখা হিসেবে। ডেটাবেসের একটি backup ফাঁস হলো। ক্ষতি শুধু সেই অ্যাপে নয়: মানুষ একই পাসওয়ার্ড ইমেইলে ও ব্যাংকেও দেয়।

## সহজ করে ভাবুন: বাড়ির নিরাপত্তা

কেউ একটি তালায় ভরসা করে না: গেট, দরজা, আলমারি। আর সবচেয়ে বড় নিয়ম: **বাইরে থেকে যা আসে, তাকে যাচাই না করে ভেতরে ঢোকাবেন না।**

## কোডে দেখি

### ১. গোপন তথ্য কোডে নয়

```python [চালাবেন না]
API_KEY = "sk-live-83hf..."          # ❌ Git-এ চিরকাল থেকে যাবে
```

```python
import os

os.environ["API_KEY"] = "demo"   # বাস্তবে এটি বাইরে থেকে আসে, কোডে নয়

api_key = os.environ["API_KEY"]
print(len(api_key) > 0)
```

```text [আউটপুট]
True
```

নিজের কম্পিউটারে `.env` ফাইলে রাখুন (`python-dotenv` পড়ে দেয়), আর **`.gitignore`-এ `.env` লিখুন**। ভুলে commit হয়ে গেলে মুছলেই হয় না, history-তে থাকে। সাথে সাথে key-টি **বাতিল করে নতুন নিন**।

### ২. পাসওয়ার্ড: hash, encryption নয়

```python
import hashlib
import hmac
import os

def hash_password(password: str) -> tuple[bytes, bytes]:
    salt = os.urandom(16)
    digest = hashlib.scrypt(password.encode(), salt=salt, n=2**14, r=8, p=1)
    return salt, digest

def verify(password: str, salt: bytes, digest: bytes) -> bool:
    attempt = hashlib.scrypt(password.encode(), salt=salt, n=2**14, r=8, p=1)
    return hmac.compare_digest(attempt, digest)

salt, digest = hash_password("amar-gopon")
print(verify("amar-gopon", salt, digest), verify("vul", salt, digest))
print(hash_password("same")[1] == hash_password("same")[1])
```

```text [আউটপুট]
True False
False
```

- **Hash** একমুখী: মাংস থেকে কিমা হয়, কিমা থেকে মাংস নয়।
- **Salt** এলোমেলো বাড়তি অংশ। তাই একই পাসওয়ার্ডের hash-ও আলাদা (শেষ লাইন)।
- ইচ্ছে করেই **ধীর**, যাতে কোটি কোটি অনুমান করা না যায়। তাই `md5` বা `sha256` একা চলবে না।

বাস্তবে নিজে না বানিয়ে `argon2-cffi` বা framework-এর তৈরি ব্যবস্থা (যেমন Django) নিন।

### ৩. SQL injection

```python
import sqlite3

db = sqlite3.connect(":memory:")
db.execute("CREATE TABLE users (name TEXT, role TEXT)")
db.executemany("INSERT INTO users VALUES (?, ?)", [("rina", "admin"), ("karim", "user")])

evil = "x' OR '1'='1"

print(len(db.execute(f"SELECT * FROM users WHERE name = '{evil}'").fetchall()))
print(len(db.execute("SELECT * FROM users WHERE name = ?", (evil,)).fetchall()))
```

```text [আউটপুট]
2
0
```

প্রথমটিতে ইনপুট প্রশ্নেরই অংশ হয়ে গেছে, আর **সবাইকে** বের করে এনেছে! দ্বিতীয়টিতে `?` থাকায় ইনপুট শুধুই একটি মান। SQL-এ কখনো f-string নয়।

### ৪. বাইরের ইনপুটে যা কখনো নয়

| বিপজ্জনক | কেন | বদলে |
| --- | --- | --- |
| `eval(text)`, `exec(text)` | যেকোনো কোড চালায় | `json.loads`, `ast.literal_eval` |
| `pickle.loads(data)` | পড়লেই কোড চলতে পারে | JSON |
| `yaml.load(text)` অনিরাপদ loader-এ | একই | `yaml.safe_load` |
| `subprocess.run(f"... {name}", shell=True)` | বাড়তি কমান্ড ঢুকে যায় | `run(["cmd", name])` |

```python
import ast

print(ast.literal_eval("[1, 2, 3]"))
try:
    ast.literal_eval("__import__('os').getcwd()")
except ValueError:
    print("কোড চলেনি")
```

```text [আউটপুট]
[1, 2, 3]
কোড চলেনি
```

### ৫. ফাইলের নাম দিয়ে পালানো

```python
from pathlib import Path

UPLOADS = Path("uploads").resolve()

def safe_path(name: str) -> Path:
    path = (UPLOADS / name).resolve()
    if not path.is_relative_to(UPLOADS):
        raise PermissionError("ফোল্ডারের বাইরে")
    return path

print(safe_path("photo.png").name)
try:
    safe_path("../../etc/passwd")
except PermissionError as error:
    print(error)
```

```text [আউটপুট]
photo.png
ফোল্ডারের বাইরে
```

### ৬. Token বানানো

`random` অনুমান করা যায়। গোপন কিছুর জন্য `secrets`:

```python
import secrets

print(len(secrets.token_urlsafe(32)))
```

```text [আউটপুট]
43
```

## বলুন তো, সমস্যা কোথায়?

```python [চালাবেন না]
@app.get("/orders/<int:order_id>")
@login_required
def show_order(order_id):
    return Order.get(order_id)
```

::: details উত্তর দেখুন
Login আছে, কিন্তু অর্ডারটি **এই ব্যবহারকারীর কি না** দেখা হয়নি। URL-এ সংখ্যা বদলালেই অন্যের অর্ডার! "তুমি কে" (authentication) আর "তোমার অনুমতি আছে কি" (authorization) আলাদা প্রশ্ন, দুটোই করুন।
:::

## সাধারণ ভুল

**১. নিজে encryption বানানো।** `cryptography` লাইব্রেরি নিন (যেমন `Fernet`)। আর encryption-এর key ডেটার পাশে রাখবেন না।

**২. পুরনো dependency।** `pip-audit` চালান, জানা দুর্বলতা দেখায়।

**৩. অচেনা repo না দেখে চালানো।** `npm install`, `pip install`, এমনকি build-ও অন্যের কোড চালায়। আগে দেখুন কী চালাচ্ছেন।

**৪. ব্যবহারকারীকে পুরো error দেখানো।** ভেতরের path ও SQL ফাঁস হয়। বিবরণ log-এ, ব্যবহারকারীকে সহজ বার্তা।

`bandit -r .` আপনার কোডে এই ধরনের অনেক ভুল নিজে খুঁজে দেয়।

## পাঁচ লাইনে সারাংশ

1. গোপন তথ্য environment-এ; ফাঁস হলে বাতিল করুন।
2. পাসওয়ার্ড ধীর, salt-সহ hash।
3. SQL-এ সবসময় `?`, কখনো f-string নয়।
4. বাইরের ইনপুটে `eval`, `pickle`, `shell=True` নয়।
5. Login থাকলেও অনুমতি আলাদা করে দেখুন।

## নিজেকে যাচাই করুন

**১. "পাসওয়ার্ড ভুলে গেছি"-তে পুরনো পাসওয়ার্ড ইমেইলে এলো। কী বোঝা যায়?**

::: details উত্তর
তারা hash করেনি, পাসওয়ার্ড ফেরত আনা যায় এমনভাবে রেখেছে। সেখানে দেওয়া পাসওয়ার্ড অন্য কোথাও থাকলে বদলান।
:::

**২. `==`-এর বদলে `compare_digest` কেন?**

::: details উত্তর
`==` প্রথম অমিলেই থামে, তাই সময় মেপে ধাপে ধাপে অনুমান করা সম্ভব। `compare_digest` মোটামুটি একই সময় নেয়।
:::

## হাতে-কলমে

আপনার একটি প্রজেক্টে এই চারটি খুঁজুন: কোডে লেখা key, SQL-এ f-string, `eval` বা `shell=True`, `.gitignore`-এ `.env` না থাকা।

```bash
grep -rnE "eval\(|shell=True|api_key *= *['\"]" --include="*.py" .
```

## রিভিশন

- মাংস আর কিমার তুলনায় hash বোঝান।
- `?` কীভাবে SQL injection থামায়?
- Key commit হয়ে গেলে প্রথম কাজ কী?
