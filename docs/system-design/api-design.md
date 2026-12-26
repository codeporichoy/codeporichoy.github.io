# ১০. API Design: REST, GraphQL, gRPC

> **এই অধ্যায় শেষে পারবেন:** পরিষ্কার REST API-র নাম, pagination আর version ঠিক করতে, আর কখন GraphQL বা gRPC ভালো তা বলতে।
>
> **আগে জানা দরকার:** [HTTP](./http-https)

## গল্প দিয়ে শুরু

করিম অর্ডার দেওয়ার API বানাল: `/doOrder`, `/getOrder2`, `/orderListNew_final`। ছয় মাস পরে মিতু mobile app বানাতে এসে জিজ্ঞেস করল, "অর্ডার বাতিল কোনটায়?" করিম নিজেও মনে করতে পারল না।

API হলো দোকানের **মেনু কার্ড**। রান্নাঘর যত ভালোই হোক, মেনু পড়া না গেলে কেউ অর্ডার দিতে পারে না। আর ছাপানো মেনু একবার হাতে হাতে চলে গেলে বদলানোও কঠিন।

## সহজ করে ভাবুন: তিন রকম মেনু

| | REST | GraphQL | gRPC |
| --- | --- | --- | --- |
| দোকানে যেমন | সেট মেনু: "২ নম্বর প্লেট" | বুফে: যা চাই তুলে নিই | রান্নাঘরের ভেতরের সংকেত |
| ভালো | সবার জন্য খোলা API | অনেক রকম পর্দা, অনেক রকম ডেটা | Service থেকে service |
| ডেটা | JSON | JSON | Binary, ছোট |
| Cache | সহজ (URL ধরে) | কঠিন | কঠিন |
| Browser থেকে | সরাসরি | সরাসরি | আলাদা proxy লাগে |

সন্দেহ থাকলে **REST**। অন্য দুটি আনুন যখন কারণটি এক বাক্যে বলতে পারবেন।

## কোডে দেখি

### ১. REST: বিশেষ্য + ক্রিয়া

URL-এ থাকে **জিনিস**, HTTP method-এ **কাজ**:

| চাই | লিখুন | নয় |
| --- | --- | --- |
| সব অর্ডার | `GET /orders` | `/getAllOrders` |
| একটি | `GET /orders/42` | `/order?id=42&action=show` |
| নতুন | `POST /orders` | `/createOrder` |
| একটু বদল | `PATCH /orders/42` | `/updateOrderStatus` |
| মোছা | `DELETE /orders/42` | `/orders/42/delete` |
| মিতুর অর্ডার | `GET /users/7/orders` | `/ordersByUser` |

একটি নিয়ম শিখলেই বাকি সব আন্দাজ করা যায়। এটিই ভালো API-র পরীক্ষা।

### ২. Pagination: offset-এর ফাঁদ

```python
orders = [{"id": n} for n in range(100, 0, -1)]

def by_offset(offset, limit=3):
    return [o["id"] for o in orders[offset:offset + limit]]

page1 = by_offset(0)
orders.insert(0, {"id": 101})
page2 = by_offset(3)
print("page 1:", page1)
print("page 2:", page2, "<- 98 again!")
```

```text [আউটপুট]
page 1: [100, 99, 98]
page 2: [98, 97, 96] <- 98 again!
```

পাতা ওল্টানোর মাঝে নতুন অর্ডার এসেছে, সব এক ঘর সরে গেছে, তাই একটি দুবার। সমাধান **cursor**: "এই id-র পর থেকে দাও"।

```python
def by_cursor(after=None, limit=3):
    rows = [o for o in orders if after is None or o["id"] < after][:limit]
    return [o["id"] for o in rows], rows[-1]["id"] if rows else None

page1, cursor = by_cursor()
orders.insert(0, {"id": 102})
page2, _ = by_cursor(cursor)
print(page1, "->", page2)
```

```text [আউটপুট]
[101, 100, 99] -> [98, 97, 96]
```

আরও একটি লাভ: offset ১০ লাখ মানে database আগের ১০ লাখ সারি পড়ে ফেলে দেয়। Cursor index ধরে সোজা জায়গায় যায়।

### ৩. N+1 ডাক, আর GraphQL কেন জন্মাল

একটি পর্দায় ১০টি অর্ডার, প্রতিটির মানুষের নাম আর শেষ মন্তব্য:

```python
def rest_calls(orders):
    return 1 + orders + orders

print("REST, one by one :", rest_calls(10), "calls")
print("GraphQL          :", 1, "call")
print("REST with include:", 1, "call -> GET /orders?include=user,last_comment")
```

```text [আউটপুট]
REST, one by one : 21 calls
GraphQL          : 1 call
REST with include: 1 call -> GET /orders?include=user,last_comment
```

GraphQL-এ client নিজেই লিখে দেয় কী চাই:

```graphql
{
  orders(first: 10) {
    id
    user { name }
    lastComment { text }
  }
}
```

বুফের বিপদও আছে: কেউ দশ তলা গভীর query পাঠালে রান্নাঘর শেষ। তাই গভীরতা আর খরচের সীমা দিতে হয়, আর ভেতরের N+1 database query আলাদা করে সামলাতে হয়।

### ৪. gRPC: ভেতরের দ্রুত ভাষা

```python
import json, struct

order = {"id": 42, "cups": 3, "price": 30}
as_json = json.dumps(order).encode()
as_binary = struct.pack("<iii", order["id"], order["cups"], order["price"])
print(len(as_json), "bytes as JSON,", len(as_binary), "as fixed binary")
```

```text [আউটপুট]
34 bytes as JSON, 12 as fixed binary
```

gRPC-র Protobuf এই ধরনের ছোট binary পাঠায়, HTTP/2-তে, আর একটি `.proto` ফাইল থেকে দুই পক্ষের code বানিয়ে দেয়। নিজেদের service-এর মধ্যে চমৎকার। বাইরের মানুষের জন্য কম, কারণ `curl` দিয়ে পড়া যায় না।

### ৫. পুরোনো client না ভেঙে বদলানো

```python
def old_app_reads(response):
    return response["price"] * 2

print(old_app_reads({"price": 10}))
print(old_app_reads({"price": 10, "currency": "BDT"}), "a new field is safe")
try:
    old_app_reads({"amount": 10})
except KeyError as error:
    print("renaming breaks the old app:", error)
```

```text [আউটপুট]
20
20 a new field is safe
renaming breaks the old app: 'price'
```

- **যোগ করা নিরাপদ।** নাম বদলানো, মোছা, বা ধরন বদলানো ভাঙে।
- ভাঙতেই হলে নতুন version (`/v2/orders`), আর পুরোনোটি ঘোষণা দিয়ে কয়েক মাস চালু।
- Mobile app-এ বিশেষ সাবধান: পুরোনো version মানুষের ফোনে **বছরের পর বছর** থাকে।

## ভালো error দেখতে কেমন

```json
{
  "error": {
    "code": "OUT_OF_STOCK",
    "message": "Only 2 samosas are left.",
    "field": "items[0].quantity",
    "request_id": "req_8f3a"
  }
}
```

`code` program-এর জন্য (কখনো বদলায় না), `message` মানুষের জন্য, `request_id` দিয়ে আপনি log খুঁজবেন ([অধ্যায় ৪৩](./observability))।

## বলুন তো, কোন API?

(ক) Bank তাদের সেবা বাইরের হাজার developer-কে দেবে। (খ) এক কোম্পানির ৩০টি service নিজেদের মধ্যে সেকেন্ডে লাখো ডাক দেয়। (গ) একটি social app-এর web, Android, iOS, tablet, প্রতিটির পর্দায় আলাদা ডেটা।

::: details উত্তর দেখুন
ক: **REST**, সবাই চেনে, cache হয়, কাগজপত্র সহজ। খ: **gRPC**, ছোট, দ্রুত, দুই পক্ষের চুক্তি পরিষ্কার। গ: **GraphQL**, অথবা প্রতিটি client-এর জন্য ছোট আলাদা backend (BFF, [অধ্যায় ১৪](./proxy-gateway))।
:::

## সাধারণ ভুল

**১. সীমা ছাড়া `GET /orders`।** আজ ১০টি, দুই বছর পরে ১০ লাখ। প্রথম দিন থেকেই `limit`, আর সর্বোচ্চ কত তা-ও বাঁধা।

**২. Database-এর টেবিল হুবহু API-তে।** পরে টেবিল বদলালে সব client ভাঙে, আর `password_hash`-ও বেরিয়ে যেতে পারে।

**৩. GET দিয়ে কিছু বদলানো (`GET /orders/42/cancel`)।** Browser আর robot link আগেভাগে খুলে দেখে। সব অর্ডার বাতিল!

## পাঁচ লাইনে সারাংশ

1. URL-এ জিনিস, method-এ কাজ।
2. Cursor pagination: ক্রম ঠিক, দ্রুতও।
3. বাইরে REST, ভেতরে gRPC, নানা পর্দায় GraphQL।
4. যোগ করা নিরাপদ, মোছা বা নাম বদলানো নয়।
5. সব তালিকায় সীমা।

## নিজেকে যাচাই করুন

**১. PUT আর PATCH?**

::: details উত্তর
PUT পুরো জিনিসটি বদলে দেয়, না পাঠানো অংশ হারায়। PATCH শুধু পাঠানো অংশ বদলায়।
:::

**২. Cursor-এর একটি অসুবিধা?**

::: details উত্তর
সরাসরি "৫০ নম্বর পাতা"-য় লাফ দেওয়া যায় না। Feed-এ তা লাগেও না।
:::

**৩. SOAP এখনো কোথায়?**

::: details উত্তর
পুরোনো ব্যাংক আর সরকারি সেবায়। XML-এ কঠোর চুক্তি। নতুন কাজে খুব কম।
:::

## হাতে-কলমে

রিনার দোকানের "বাকির খাতা"-র জন্য পাঁচটি endpoint লিখুন: সবার বাকি, একজনের বাকি, নতুন বাকি, শোধ করা, আর ভুল হলে বাতিল।

::: details সমাধান
```text
GET    /debts?limit=20&after=...      সবার বাকি, পাতা ধরে
GET    /users/7/debts                 ভোলার বাকি
POST   /debts                         নতুন বাকি      -> 201
POST   /debts/42/payments             শোধ (কিস্তিতেও) -> 201
POST   /debts/42/cancellation         ভুল লেখা বাতিল  -> 201
```

শোধ আর বাতিলে `DELETE` নয় কেন? টাকার ইতিহাস কখনো মোছা হয় না, নতুন ঘটনা যোগ হয় ([অধ্যায় ৭৪](./payment))।
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- REST-এর নামের নিয়ম এক বাক্যে?
- Offset pagination-এর দুটি সমস্যা?
- পুরোনো app না ভেঙে কী বদলানো যায়?
