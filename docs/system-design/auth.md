# ৪৫. পরিচয় আর অনুমতি: Session, JWT, OAuth

> **এই অধ্যায় শেষে পারবেন:** কে এসেছেন আর কী পারবেন আলাদা করতে, session ও JWT-র মধ্যে বাছতে, আর "Google দিয়ে login"-এর ধাপগুলো আঁকতে।
>
> **আগে জানা দরকার:** [Scaling](./scaling), [Gateway](./proxy-gateway)

## গল্প দিয়ে শুরু

রিনার দরজায় দুটি প্রশ্ন। প্রথমে: **"আপনি কে?"** কার্ড দেখে চেনা। তারপর: **"আপনি কি ক্যাশবাক্স খুলতে পারেন?"** চিনলেও না, যদি তিনি মালিক না হন।

বড় বড় তথ্য ফাঁসের একটি বিরাট অংশ প্রথম প্রশ্নে নয়, দ্বিতীয়টিতে: ঠিকমতো login করা একজন মানুষ URL-এ `42`-এর জায়গায় `43` লিখে অন্যের চালান দেখে ফেলেন।

## সহজ করে ভাবুন: দুই A

| | Authentication (AuthN) | Authorization (AuthZ) |
| --- | --- | --- |
| প্রশ্ন | আপনি কে? | কী পারবেন? |
| ব্যর্থ হলে | 401 | 403 |
| কোথায় | একবার, দরজায় (gateway) | প্রতিটি কাজে, service-এর ভেতরে |

## কোডে দেখি

### ১. Session: টোকেন আমার, তথ্য আপনার

```python
import secrets

sessions = {}

def login(user):
    sid = secrets.token_urlsafe(32)
    sessions[sid] = user
    return sid

sid = login("mitu")
print("cookie is just a number:", len(sid), "characters")
print("who:", sessions.get(sid))
del sessions[sid]
print("after logout:", sessions.get(sid))
```

```text [আউটপুট]
cookie is just a number: 43 characters
who: mitu
after logout: None
```

কোট জমা রাখার টোকেনের মতো: টোকেনে কিছু লেখা নেই, তথ্য সব server-এ (Redis)। **মুছলেই শেষ**, এটিই তার সবচেয়ে বড় গুণ।

### ২. JWT: তথ্য টোকেনেই, সই সহ

```python
import base64, hashlib, hmac, json

KEY = b"only-the-server-knows"

def b64(data):
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode()
def unb64(text):
    return base64.urlsafe_b64decode(text + "=" * (-len(text) % 4))

def make(payload):
    body = b64(b'{"alg":"HS256"}') + "." + b64(json.dumps(payload).encode())
    return body + "." + b64(hmac.digest(KEY, body.encode(), "sha256"))

def read(token, now):
    body, _, signature = token.rpartition(".")
    if not hmac.compare_digest(b64(hmac.digest(KEY, body.encode(), "sha256")), signature):
        return "bad signature"
    payload = json.loads(unb64(body.split(".")[1]))
    return payload if now < payload["exp"] else "expired"

token = make({"user": "mitu", "role": "customer", "exp": 900})
print(read(token, now=100))
print(read(token, now=1000))

head, body, signature = token.split(".")
forged = head + "." + b64(json.dumps({"user": "mitu", "role": "admin", "exp": 900}).encode()) + "." + signature
print(read(forged, now=100))
print("anyone can read it:", unb64(body).decode())
```

```text [আউটপুট]
{'user': 'mitu', 'role': 'customer', 'exp': 900}
expired
bad signature
anyone can read it: {"user": "mitu", "role": "customer", "exp": 900}
```

ব্যাংক চেকের মতো: লেখা সবাই পড়তে পারে, কিন্তু সই নকল করা যায় না। Server কিছু মনে রাখে না, তাই দশটি service নিজেরাই যাচাই করতে পারে। **দাম: ফেরত নেওয়া যায় না।** কাউকে বরখাস্ত করলেন, তার token মেয়াদ পর্যন্ত চলবেই।

| | Session | JWT |
| --- | --- | --- |
| প্রতি request-এ খোঁজা | হ্যাঁ, Redis-এ ১ ms | না |
| সাথে সাথে বাতিল | এক `delete` | কঠিন |
| মানায় | সাধারণ web app | অনেক service, স্বল্প মেয়াদে |

সাধারণ সমাধান: **access token ১৫ মিনিট** + **refresh token** কয়েক সপ্তাহ, দ্বিতীয়টি server-এ লেখা থাকে, তাই বাতিল করা যায়।

### ৩. OAuth আর "Google দিয়ে login"

আপনার Google password রিনার app-কে কখনো দেবেন না। বরং Google নিজে জিজ্ঞেস করে, "রিনার app আপনার নাম আর email চায়, দেব?"

```mermaid
sequenceDiagram
  participant U as মিতু
  participant A as রিনার app
  participant G as Google
  U->>A: Google দিয়ে login
  A-->>U: Google-এ যান (state, PKCE challenge সহ)
  U->>G: login, "হ্যাঁ, দিন"
  G-->>U: app-এ ফিরুন, সাথে একবারের code
  U->>A: code
  A->>G: code + PKCE verifier (server থেকে server)
  G-->>A: access token + ID token
```

- **OAuth 2** অনুমতির নিয়ম: "এই app আমার ছবি দেখতে পারে।"
- **OpenID Connect** তার ওপরে পরিচয়: ID token বলে "ইনি মিতু"।

ফেরার পথে token নয়, **code** আসে কেন? Browser-এর ঠিকানায় যা থাকে তা ইতিহাসে, log-এ জমে। Code একবারই চলে, আর PKCE ছাড়া চুরি করেও লাভ নেই:

```python
verifier = secrets.token_urlsafe(32)
challenge = hashlib.sha256(verifier.encode()).hexdigest()

def exchange(code, given_verifier):
    ok = hashlib.sha256(given_verifier.encode()).hexdigest() == challenge
    return "token" if ok else "refused"

print("the app  :", exchange("c0de", verifier))
print("the thief:", exchange("c0de", "guess"))
```

```text [আউটপুট]
the app  : token
the thief: refused
```

**SSO** (এক login-এ অফিসের সব app) একই ভাবনা: সবাই একজন পরিচয়দাতাকে বিশ্বাস করে। বড় কোম্পানিতে OIDC বা পুরোনো SAML।

### ৪. অনুমতি: RBAC আর তার পরে

```python
ROLES = {"customer": {"order:create", "order:read"}, "cook": {"order:read", "order:finish"}, "owner": {"*"}}
orders = {42: {"owner": "mitu"}, 43: {"owner": "bhola"}}

def can(user, role, action, order_id=None):
    allowed = ROLES[role]
    if "*" not in allowed and action not in allowed:
        return False
    if role == "customer" and order_id is not None:
        return orders[order_id]["owner"] == user
    return True

print("mitu reads 42   :", can("mitu", "customer", "order:read", 42))
print("mitu reads 43   :", can("mitu", "customer", "order:read", 43))
print("cook finishes 43:", can("karim", "cook", "order:finish", 43))
print("cook creates    :", can("karim", "cook", "order:create"))
```

```text [আউটপুট]
mitu reads 42   : True
mitu reads 43   : False
cook finishes 43: True
cook creates    : False
```

- **RBAC:** ভূমিকা ধরে (রাঁধুনি, মালিক)। বেশির ভাগের জন্য যথেষ্ট।
- **ABAC:** গুণ ধরে ("নিজের শাখা, অফিসের সময়ে")।
- **ReBAC:** সম্পর্ক ধরে ("এই folder যার, ভেতরের ফাইলও তার")। Google Docs-এর মতো share-এ।

দ্বিতীয় `if`-টিই `43` লেখার ফুটো বন্ধ করে। সেটি **প্রতিটি** endpoint-এ লাগে, তাই database-এর query-তেই মালিক বসানো ভালো: `WHERE id = ? AND owner = ?`।

## যা নিজে বানাবেন না

Password রাখতে bcrypt বা argon2 ([অধ্যায় ৪৬](./encryption)), আর পারলে password-ই নয়: **passkey** এখন ফোন-browser সবখানে চলে আর phishing-এ কাজ করে না। Auth-এর পুরো system লেখার আগে তৈরি সেবা বা library (Keycloak, Auth0, framework-এর নিজেরটি) দেখুন। এখানে ছোট ভুলের দাম সবচেয়ে বড়।

## বলুন তো, Session না JWT?

(ক) একটি সাধারণ দোকানের website। (খ) ব্যাংক: চুরি টের পেলে এক সেকেন্ডে সব device থেকে বের করতে হবে। (গ) ২০টি ভেতরের service, একটি request সবগুলো ছুঁয়ে যায়।

::: details উত্তর দেখুন
ক: **session**, `HttpOnly; Secure; SameSite=Lax` cookie-তে। খ: **session**। গ: দরজায় session, gateway সেটি বদলে ভেতরে ৫ মিনিটের **JWT** দেয়, যেন ২০টি service-কে Redis-এ না যেতে হয়।
:::

## সাধারণ ভুল

**১. JWT-তে গোপন কিছু রাখা।** সবাই পড়তে পারে। এটি সই করা, encrypt করা নয়।

**২. Token `localStorage`-এ।** পাতায় একটি XSS ঢুকলেই চুরি। `HttpOnly` cookie JavaScript পড়তে পারে না।

**৩. শুধু UI-তে বোতাম লুকিয়ে অনুমতি।** API সরাসরি ডাকা যায়। আসল পরীক্ষা server-এ।

## পাঁচ লাইনে সারাংশ

1. AuthN: কে। AuthZ: কী পারেন।
2. Session মোছা যায়, JWT যাচাই সস্তা।
3. JWT ছোট মেয়াদে, refresh token server-এ।
4. OAuth: password না দিয়ে অনুমতি।
5. প্রতিটি জিনিসে "এটি কি তাঁর?" জিজ্ঞেস করুন।

## নিজেকে যাচাই করুন

**১. `alg: none` আক্রমণ কী?**

::: details উত্তর
পুরোনো library token-এর নিজের কথাতেই algorithm বাছত, তাই "সই নেই" লিখলেই পাস। Server নিজে algorithm বেঁধে দেবে।
:::

**২. HS256 না RS256?**

::: details উত্তর
অনেক service যাচাই করলে RS256/ES256: একজন সই করে, বাকিরা শুধু public key জানে, নকল বানাতে পারে না।
:::

**৩. Refresh token চুরি হলে?**

::: details উত্তর
প্রতিবার ব্যবহারে নতুন দিন (rotation)। পুরোনোটি আবার এলে বুঝবেন চুরি, পুরো পরিবার বাতিল।
:::

## হাতে-কলমে

JWT-র জন্য একটি "বাতিল তালিকা" বানান, যেটি শুধু মেয়াদ না ফুরানো token-গুলোই মনে রাখে, তাই ছোট থাকে।

::: details সমাধান
```python
class Revoked:
    def __init__(self):
        self.until = {}
    def add(self, token_id, exp):
        self.until[token_id] = exp
    def check(self, token_id, now):
        self.until = {t: e for t, e in self.until.items() if e > now}
        return token_id in self.until

revoked = Revoked()
revoked.add("t1", exp=900)
print(revoked.check("t1", now=100), len(revoked.until))
print(revoked.check("t1", now=1000), len(revoked.until))
```

```text [আউটপুট]
True 1
False 0
```

মেয়াদ শেষ হলে token এমনিতেই অচল, তাই তালিকা থেকে নিশ্চিন্তে ফেলা যায়।
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- 401 আর 403 কখন কোনটি?
- JWT-র সবচেয়ে বড় গুণ আর দোষ?
- OAuth-এ code কেন, token সরাসরি কেন নয়?
