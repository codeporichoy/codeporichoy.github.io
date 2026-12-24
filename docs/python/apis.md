# ৩৮. API ও requests

> **এই অধ্যায় শেষে পারবেন:** ইন্টারনেটের অন্য সার্ভিস থেকে তথ্য আনতে ও পাঠাতে, আর নেটওয়ার্কের গোলমাল সামলাতে।
>
> **আগে জানা দরকার:** [ডিকশনারি](./dictionaries), [Exception](./exceptions), [venv ও pip](./venv)

## গল্প দিয়ে শুরু

আপনার অ্যাপে আবহাওয়া দেখাতে চান। নিজে আবহাওয়া মাপবেন? না। আবহাওয়া অফিসের কম্পিউটারকে জিজ্ঞেস করবেন, তারা নির্দিষ্ট নিয়মে উত্তর দেবে। সেই "নিয়ম মেনে জিজ্ঞেস করার জায়গা"-র নাম **API**।

## সহজ করে ভাবুন: রেস্টুরেন্ট

আপনি রান্নাঘরে ঢোকেন না। মেনু দেখে ওয়েটারকে বলেন, খাবার আসে। মেনু হলো API-র ডকুমেন্ট, ওয়েটার হলো HTTP।

```mermaid
sequenceDiagram
    participant P as আপনার প্রোগ্রাম
    participant S as সার্ভার
    P->>S: GET /users/1
    S-->>P: 200 OK + JSON
    P->>S: GET /users/999
    S-->>P: 404 Not Found
```

| কাজ | Method | উত্তর (status) | মানে |
| --- | --- | --- | --- |
| আনা | `GET` | 200, 201 | হয়েছে |
| নতুন বানানো | `POST` | 400, 404 | **আপনার** অনুরোধে ভুল |
| বদলানো | `PUT`, `PATCH` | 401, 403 | পরিচয় বা অনুমতি নেই |
| মোছা | `DELETE` | 429 | বেশি ঘন ঘন চাইছেন |
| | | 500, 503 | **তাদের** সমস্যা |

## কোডে দেখি

```bash
python -m pip install requests
```

### ১. তথ্য আনা

[JSONPlaceholder](https://jsonplaceholder.typicode.com) অনুশীলনের জন্য বিনামূল্যের API।

```python [চালাবেন না]
import requests

response = requests.get("https://jsonplaceholder.typicode.com/users/1", timeout=10)
response.raise_for_status()

user = response.json()
print(response.status_code, user["name"], user["address"]["city"])
```

```text
200 Leanne Graham Gwenborough
```

- `timeout`: এত সেকেন্ড উত্তর না এলে হাল ছাড়ো। **সবসময় দিন**, না দিলে অনন্তকাল বসে থাকতে পারে।
- `raise_for_status()`: 4xx বা 5xx হলে exception। না দিলে 404-এর পাতাকেও সফল ভেবে এগোবেন।
- `.json()`: উত্তরের JSON-কে ডিকশনারি বা লিস্ট বানায়।

### ২. প্রশ্নের সাথে শর্ত

```python
import requests

prepared = requests.Request(
    "GET", "https://example.com/search", params={"q": "চা দোকান", "page": 2}
).prepare()
print(prepared.url)
```

```text [আউটপুট]
https://example.com/search?q=%E0%A6%9A%E0%A6%BE+%E0%A6%A6%E0%A7%8B%E0%A6%95%E0%A6%BE%E0%A6%A8&page=2
```

`params` দিলে বাংলা, ফাঁকা জায়গা, `&` নিজেই ঠিকমতো বদলে যায়। হাতে URL জোড়া দেবেন না। (এখানে শুধু URL-টি দেখালাম; কাজে `requests.get(url, params=..., timeout=10)`।)

### ৩. তথ্য পাঠানো ও পরিচয় দেওয়া

```python [চালাবেন না]
import os

response = requests.post(
    "https://jsonplaceholder.typicode.com/posts",
    json={"title": "প্রথম পোস্ট"},
    headers={"Authorization": f"Bearer {os.environ['API_TOKEN']}"},
    timeout=10,
)
print(response.status_code)
```

```text
201
```

`json=` নিজেই JSON বানায় ও ঠিক header বসায়। Token আসে environment থেকে, কোড থেকে নয় ([নিরাপত্তা](./security))।

### ৪. গোলমাল সামলানো

```python
import time

def fetch_with_retry(send, tries=3, wait=0.01):
    for attempt in range(1, tries + 1):
        try:
            return send()
        except (requests.ConnectionError, requests.Timeout) as error:
            if attempt == tries:
                raise
            print(f"চেষ্টা {attempt}: {type(error).__name__}")
            time.sleep(wait * 2 ** attempt)

answers = iter([requests.Timeout(), requests.ConnectionError(), "ডেটা"])

def fake_send():
    answer = next(answers)
    if isinstance(answer, Exception):
        raise answer
    return answer

print(fetch_with_retry(fake_send))
```

```text [আউটপুট]
চেষ্টা 1: Timeout
চেষ্টা 2: ConnectionError
ডেটা
```

প্রতিবার অপেক্ষা দ্বিগুণ (**exponential backoff**), যাতে হাঁপিয়ে ওঠা সার্ভারকে আরও চাপ না দেন। আবার চেষ্টা করুন শুধু নেটওয়ার্ক সমস্যা, 429 ও 5xx-এ। 400 বা 404 হাজারবার পাঠালেও একই থাকবে।

### ৫. অনেকবার চাইলে Session

```python [চালাবেন না]
with requests.Session() as session:
    session.headers["Authorization"] = f"Bearer {token}"
    for user_id in range(1, 6):
        user = session.get(f"{BASE_URL}/users/{user_id}", timeout=10).json()
```

একই সংযোগ বারবার ব্যবহার হয়, তাই দ্রুত। একসাথে শত শত অনুরোধে [async](./async)। নিজের API বানাতে [FastAPI](/fastapi/) দেখুন।

## বলুন তো, সমস্যা কোথায়?

```python [চালাবেন না]
def charge(card, amount):
    return fetch_with_retry(lambda: requests.post(PAY_URL, json={...}, timeout=5))
```

::: details উত্তর দেখুন
Timeout মানে "উত্তর পাইনি", **"কাজ হয়নি" নয়**। টাকা হয়তো কেটে গেছে, শুধু উত্তরটি পথে হারিয়েছে। আবার পাঠালে দুবার কাটবে! `GET` বারবার নিরাপদ, `POST` নয়। ভালো পেমেন্ট API এ জন্য **idempotency key** নেয়: একই key দ্বিতীয়বার এলে নতুন করে টাকা কাটে না।
:::

## সাধারণ ভুল

**১. `timeout` না দেওয়া।** `requests`-এ ডিফল্টে কোনো সীমা নেই।

**২. Status না দেখে `.json()`।** 500-এর উত্তর HTML হলে `JSONDecodeError`, আর আসল কারণ ঢাকা পড়ে।

**৩. উত্তরের গঠনে অন্ধ বিশ্বাস।** `data["result"][0]["price"]`, যেকোনো ধাপ না-ও থাকতে পারে। বাইরের ডেটা সীমানাতেই যাচাই করুন।

**৪. এক পাতা এনেই শেষ ভাবা।** বেশিরভাগ API ২০-১০০টি করে দেয়। ডকুমেন্টে `next` বা `page` খুঁজুন।

## পাঁচ লাইনে সারাংশ

1. API হলো নিয়ম মেনে অন্য প্রোগ্রামকে জিজ্ঞেস করা।
2. `timeout` আর `raise_for_status()`, প্রতিবার।
3. শর্ত `params=`, ডেটা `json=`, পরিচয় `headers=`।
4. 4xx আপনার ভুল, 5xx তাদের।
5. আবার চেষ্টা বাড়তি অপেক্ষায়; `POST`-এ সাবধান।

## নিজেকে যাচাই করুন

**১. 401 আর 403 এর পার্থক্য?**

::: details উত্তর
401: আপনি কে জানি না (token নেই বা ভুল)। 403: চিনেছি, কিন্তু অনুমতি নেই।
:::

**২. 429 পেলে কী করবেন?**

::: details উত্তর
থামুন। উত্তরের `Retry-After` header-এ কত সেকেন্ড তা প্রায়ই লেখা থাকে।
:::

## হাতে-কলমে

JSONPlaceholder-এর `/posts?userId=1` থেকে পোস্ট এনে সবচেয়ে লম্বা শিরোনামটি দেখান। তারপর ইচ্ছে করে URL ভুল করুন, দেখুন প্রোগ্রাম পরিষ্কার বার্তা দেয় কি না।

::: details সমাধান
```python [চালাবেন না]
import requests

try:
    response = requests.get(
        "https://jsonplaceholder.typicode.com/posts", params={"userId": 1}, timeout=10
    )
    response.raise_for_status()
except requests.RequestException as error:
    print("আনা গেল না:", error)
else:
    print(max((post["title"] for post in response.json()), key=len))
```

`RequestException` হলো requests-এর সব error-এর অভিভাবক।
:::

## রিভিশন

- রেস্টুরেন্টে মেনু, ওয়েটার, রান্নাঘর কোনগুলো?
- Timeout হলে `POST` আবার পাঠানো ঝুঁকির কেন?
- Exponential backoff কী?
