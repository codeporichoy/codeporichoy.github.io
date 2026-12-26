# ১৪. Proxy, Reverse Proxy ও API Gateway

> **এই অধ্যায় শেষে পারবেন:** Forward আর reverse proxy আলাদা করতে, আর একটি ছোট API gateway লিখে বুঝতে তার কোন কাজ, কোনটি নয়।
>
> **আগে জানা দরকার:** [Load balancer](./load-balancing)

## গল্প দিয়ে শুরু

রিনার এখন আলাদা রান্নাঘর: চা, নাস্তা, মিষ্টি। প্রতিটি দরজায় আলাদা করে "টাকা দিয়েছেন?" "সদস্য কার্ড আছে?" জিজ্ঞেস করা হচ্ছে, তিন জায়গায় তিন রকম নিয়মে। মিষ্টির দরজায় একদিন জিজ্ঞেস করতেই ভুলে গেল, সবাই ফ্রি খেয়ে গেলেন।

সমাধান: একটিই **রিসেপশন**। পরিচয়, সীমা, "কোন ঘরে যাবেন" সব সেখানে।

## সহজ করে ভাবুন: কার হয়ে দাঁড়িয়ে

- **Forward proxy:** **আপনার** হয়ে দোকানে যায়। দোকান জানে না আপনি কে। অফিসের filter, VPN-এর মতো জিনিস।
- **Reverse proxy:** **দোকানের** হয়ে দাঁড়ায়। আপনি জানেন না ভেতরে কয়জন রাঁধুনি।
- **API gateway:** reverse proxy, সাথে রিসেপশনের খাতা: পরিচয়, সীমা, পথ দেখানো।

```mermaid
flowchart LR
  subgraph F[Forward proxy]
    U1[আপনি] --> P1[Proxy] --> W[যেকোনো site]
  end
  subgraph R[API gateway]
    U2[সবাই] --> G[Gateway] --> S1[Orders]
    G --> S2[Menu]
    G --> S3[Payment]
  end
```

## কোডে দেখি

### ১. ছোট একটি gateway

প্রতিটি কাজ একটি ছোট ধাপ (middleware), একের পর এক:

```python
services = {
    "/orders": lambda req: (200, f"orders of {req['user']}"),
    "/menu": lambda req: (200, "tea, samosa"),
}
TOKENS = {"t-mitu": "mitu"}
PUBLIC = {"/menu"}

def route(req):
    for prefix, service in services.items():
        if req["path"].startswith(prefix):
            return service(req)
    return 404, "no such service"

def authenticate(next_step):
    def step(req):
        req["user"] = TOKENS.get(req.get("token"))
        if req["user"] is None and req["path"] not in PUBLIC:
            return 401, "who are you?"
        return next_step(req)
    return step

def limit(next_step, allowed=3):
    counts = {}
    def step(req):
        key = req.get("token") or req["ip"]
        counts[key] = counts.get(key, 0) + 1
        return next_step(req) if counts[key] <= allowed else (429, "slow down")
    return step

gateway = limit(authenticate(route))

print(gateway({"path": "/menu", "ip": "1.1.1.1"}))
print(gateway({"path": "/orders", "ip": "1.1.1.1"}))
for _ in range(4):
    last = gateway({"path": "/orders/7", "ip": "2.2.2.2", "token": "t-mitu"})
print(last)
print(gateway({"path": "/sweets", "ip": "3.3.3.3", "token": "t-mitu2"}))
```

```text [আউটপুট]
(200, 'tea, samosa')
(401, 'who are you?')
(429, 'slow down')
(401, 'who are you?')
```

ভেতরের service-গুলো এখন শুধু নিজের কাজ জানে। কে এসেছেন, তা gateway বলে দেয়।

**শেষ লাইনটি খেয়াল করুন:** অচেনা token-এ আগে 401, "এমন service নেই" তা বলা হয়নি। ধাপের **ক্রম** নিরাপত্তারও অংশ।

### ২. তবু ভেতরেও দেখতে হয়

```python
def orders_service(req, order_owner="rina"):
    if req["user"] != order_owner:
        return 403, "not your order"
    return 200, "order 7"

print(orders_service({"user": "mitu"}))
```

```text [আউটপুট]
(403, 'not your order')
```

Gateway জানে **কে** এসেছেন। কিন্তু "৭ নম্বর অর্ডারটি কি তাঁর?" জানে শুধু order service। এই পরীক্ষা gateway-তে তোলা যায় না।

### ৩. BFF: প্রতি পর্দার নিজের রিসেপশন

Mobile চায় ছোট উত্তর, web চায় বড়। এক gateway-তে দুজনের দাবি মেটাতে গেলে সেটি জগাখিচুড়ি হয়। **Backend for Frontend** মানে প্রতি client-এর জন্য একটি ছোট মেলানোর স্তর:

```python
user = {"name": "Mitu", "avatar": "a.png", "address": "Mirpur"}
orders = [{"id": 7, "total": 30, "items": ["tea", "samosa"]}]

def mobile_home():
    return {"name": user["name"], "last_total": orders[-1]["total"]}

def web_home():
    return {"user": user, "orders": orders}

print("mobile:", mobile_home())
print("web   :", len(str(web_home())), "characters")
```

```text [আউটপুট]
mobile: {'name': 'Mitu', 'last_total': 30}
web   : 130 characters
```

### ৪. Service mesh: ভেতরের পথেও

Gateway দেখে বাইরে থেকে ভেতরে আসা (north-south) পথ। Service থেকে service (east-west) পথে encryption, retry, মাপ চাইলে প্রতিটি service-এর পাশে একটি ছোট proxy বসে (**sidecar**, যেমন Envoy)। সবগুলো মিলে **service mesh** (Istio, Linkerd)। ৫টি service-এ এটি বাড়াবাড়ি, ২০০টিতে জীবনরক্ষা।

## Reverse proxy একাই যা দেয়

Gateway না লাগলেও Nginx বা Caddy-র মতো একটি reverse proxy প্রায় সব app-এর সামনে থাকে: TLS খোলা, compression, static ফাইল, ছোট cache, ধীর client-কে সামলানো (যেন app-এর thread আটকে না থাকে), আর ভেতরের IP লুকানো।

## বলুন তো, কোন কাজ gateway-র?

(ক) Token যাচাই। (খ) ঈদের ছাড় হিসাব। (গ) মিনিটে ১০০ request-এর সীমা। (ঘ) অর্ডার database-এ লেখা। (ঙ) `/v1` আর `/v2` আলাদা জায়গায় পাঠানো।

::: details উত্তর দেখুন
ক, গ, ঙ। **খ আর ঘ নয়**: ওগুলো ব্যবসার নিয়ম। Gateway-তে ঢোকালে প্রতিটি দামের বদলে সবার দরজা নতুন করে deploy করতে হবে, আর ভুল হলে সব বন্ধ।
:::

## সাধারণ ভুল

**১. একটিমাত্র gateway।** সব পথ এর ভেতর দিয়ে, তাই এটিই সবচেয়ে বড় SPOF। অন্তত দুটি, stateless।

**২. ভেতরের service বাইরে থেকেও খোলা।** Gateway পাশ কাটিয়ে সরাসরি ডাকা যাবে। ভেতরের network আলাদা রাখুন।

**৩. `X-User: mitu` header অন্ধভাবে বিশ্বাস।** বাইরের মানুষও ওই header পাঠাতে পারে। Gateway আগে সব এমন header মুছে তারপর নিজেরটি বসাবে।

## পাঁচ লাইনে সারাংশ

1. Forward proxy client-এর হয়ে, reverse proxy server-এর হয়ে।
2. Gateway = পরিচয় + সীমা + পথ।
3. "এটি কি তাঁর?" পরীক্ষা service-এর ভেতরেই।
4. ব্যবসার নিয়ম gateway-তে নয়।
5. বাইরের পথে gateway, ভেতরের পথে mesh।

## নিজেকে যাচাই করুন

**১. CDN-ও কি reverse proxy?**

::: details উত্তর
হ্যাঁ, পৃথিবীজুড়ে ছড়ানো আর cache-সহ।
:::

**২. ছোট app-এ gateway লাগে?**

::: details উত্তর
না। একটি app হলে framework-এর middleware-ই যথেষ্ট। কয়েকটি service হলে ভাবুন।
:::

**৩. Gateway দেরি বাড়ায়?**

::: details উত্তর
এক-দুই ms। বদলে TLS আর connection এক জায়গায় সামলানোয় সাধারণত লাভই বেশি।
:::

## হাতে-কলমে

Gateway-তে একটি নতুন ধাপ যোগ করুন: প্রতিটি request-এ একটি `request_id` বসবে, আর উত্তরের সাথে status-সহ ছাপা হবে।

::: details সমাধান
```python
import itertools

ids = itertools.count(1)

def log(next_step):
    def step(req):
        req["request_id"] = f"req-{next(ids)}"
        status, body = next_step(req)
        print(req["request_id"], req["path"], status)
        return status, body
    return step

gateway = log(limit(authenticate(route)))
gateway({"path": "/menu", "ip": "1.1.1.1"})
gateway({"path": "/orders", "ip": "1.1.1.1"})
```

```text [আউটপুট]
req-1 /menu 200
req-2 /orders 401
```

`log` সবার বাইরে, তাই ব্যর্থগুলোও ধরা পড়ে। এই id-ই পরে সব service-এর log এক সুতোয় বাঁধবে ([অধ্যায় ৪৩](./observability))।
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- Forward আর reverse: কে কার হয়ে?
- Gateway-র তিন কাজ, আর একটি যা তার নয়?
- BFF কেন?
