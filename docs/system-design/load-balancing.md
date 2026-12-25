# ১৩. Load Balancer: কে কোন লাইনে

> **এই অধ্যায় শেষে পারবেন:** পাঁচ রকম load balancing algorithm-এর তফাত মেপে দেখাতে, আর health check দিয়ে মরা server সরাতে।
>
> **আগে জানা দরকার:** [Scaling](./scaling), [HTTP](./http-https)

## গল্প দিয়ে শুরু

রিনার দোকানে এখন তিনটি কাউন্টার। দরজায় মামা দাঁড়িয়ে বলছেন, "আপনি এক নম্বরে, আপনি দুইয়ে।" প্রথমে তিনি পালা করে পাঠাতেন। কিন্তু দুই নম্বরে একজন ৪০ কাপের অর্ডার দিলেন, আর মামা পালা করে মানুষ পাঠিয়েই চললেন সেই লাইনে। তিন নম্বর কাউন্টার তখন মাছি তাড়াচ্ছে।

## সহজ করে ভাবুন: দরজার মামা

```mermaid
flowchart LR
  C[Client] --> LB{Load balancer}
  LB --> S1[Server ১]
  LB --> S2[Server ২]
  LB -. health check ব্যর্থ .-x S3[Server ৩]
```

মামার তিনটি কাজ: **ভাগ করা**, **মরা কাউন্টারে কাউকে না পাঠানো**, আর বাইরের মানুষকে ভেতরের বদল **টের পেতে না দেওয়া**।

## কোডে দেখি

### ১. পালা করে, না ফাঁকা দেখে

```python
import random

def simulate(pick, servers=4, jobs=20_000, seed=5):
    rng = random.Random(seed)
    free_at = [[] for _ in range(servers)]
    clock, waits = 0.0, []
    busy_until = [0.0] * servers
    for n in range(jobs):
        clock += rng.expovariate(servers * 0.8 / 10)
        for queue in free_at:
            while queue and queue[0] <= clock:
                queue.pop(0)
        s = pick(n, [len(q) for q in free_at], rng)
        work = 100 if rng.random() < 0.05 else 5.3
        start = max(clock, busy_until[s])
        busy_until[s] = start + work
        free_at[s].append(busy_until[s])
        waits.append(busy_until[s] - clock)
    waits.sort()
    return round(sum(waits) / jobs), round(waits[int(jobs * 0.99)])

def round_robin(n, active, rng):
    return n % len(active)

def at_random(n, active, rng):
    return rng.randrange(len(active))

def least_connections(n, active, rng):
    return active.index(min(active))

def two_choices(n, active, rng):
    a, b = rng.sample(range(len(active)), 2)
    return a if active[a] <= active[b] else b

for pick in (at_random, round_robin, two_choices, least_connections):
    average, p99 = simulate(pick)
    print(f"{pick.__name__:18} average {average:3} ms, p99 {p99:3} ms")
```

```text [আউটপুট]
at_random          average 129 ms, p99 669 ms
round_robin        average  92 ms, p99 526 ms
two_choices        average  53 ms, p99 354 ms
least_connections  average  29 ms, p99 206 ms
```

এখানে ৫% কাজ ভারী (১০০ ms)। কে কত ব্যস্ত তা না দেখে পাঠালে ভারী কাজের পেছনে হালকা কাজ আটকে যায়।

- **Round robin:** পালা করে। কাজ প্রায় সমান হলে নিখুঁত, আর সবচেয়ে সরল।
- **Least connections:** যার হাতে কাজ কম। কাজ ছোট-বড় মেশানো হলে এটি।
- **Two choices:** এলোমেলো দুটি দেখে কম ব্যস্তটি। শত শত server-এ সবার খবর রাখা কঠিন, এটি প্রায় সমান ভালো অথচ সস্তা।

### ২. শক্তি সমান না হলে

```python
def weighted(weights, rounds):
    current = {name: 0 for name in weights}
    order = []
    for _ in range(rounds):
        for name in weights:
            current[name] += weights[name]
        best = max(current, key=current.get)
        current[best] -= sum(weights.values())
        order.append(best)
    return order

print(weighted({"big": 3, "small": 1}, 8))
```

```text [আউটপুট]
['big', 'big', 'small', 'big', 'big', 'big', 'small', 'big']
```

বড়টি তিনবার, ছোটটি একবার, সুন্দর মিশিয়ে। নতুন version-এ মাত্র ৫% মানুষ পাঠাতেও (canary) এই ওজনই কাজে লাগে।

### ৩. একই মানুষ, একই server

কখনো একই client-কে একই server-এ দরকার, যেমন server-এর নিজের cache গরম রাখতে। তখন `hash(client) % n`। কিন্তু server কমলে-বাড়লে প্রায় সবাই ঘর বদলায় ([অধ্যায় ৬](./scaling)-এ দেখেছেন), তাই [অধ্যায় ২০](./consistent-hashing)।

### ৪. Health check

```python
class Pool:
    def __init__(self, names, down_after=3, up_after=2):
        self.streak = {n: 0 for n in names}
        self.healthy = {n: True for n in names}
        self.down_after, self.up_after = down_after, up_after
    def report(self, name, ok):
        streak = self.streak[name]
        self.streak[name] = max(streak, 0) + 1 if ok else min(streak, 0) - 1
        if self.streak[name] <= -self.down_after:
            self.healthy[name] = False
        if self.streak[name] >= self.up_after:
            self.healthy[name] = True
        return self.healthy[name]

pool = Pool(["app1"])
history = [pool.report("app1", ok) for ok in (True, False, True, False, False, False, True, True)]
print(["up" if h else "DOWN" for h in history])
```

```text [আউটপুট]
['up', 'up', 'up', 'up', 'up', 'DOWN', 'DOWN', 'up']
```

একবারের ভুলে বের করে দেওয়া হয় না, আর একবার ঠিক হলেই ফেরানোও হয় না। নাহলে server বারবার ঢুকবে-বেরোবে (flapping)।

`/health` কী দেখবে? দুই রকম রাখুন: **liveness** ("আমি বেঁচে আছি", না হলে restart) আর **readiness** ("আমি কাজ নিতে তৈরি", না হলে কিছুক্ষণ পাঠাবেন না)।

### ৫. L4 আর L7

| | L4 (transport) | L7 (application) |
| --- | --- | --- |
| কী দেখে | IP আর port | URL, header, cookie |
| পারে | খুব দ্রুত, যেকোনো TCP | `/api` এক দলে, `/images` আরেক দলে |
| TLS | খোলে না | সাধারণত এখানেই খোলে |
| উদাহরণ | AWS NLB, IPVS | Nginx, HAProxy, Envoy, AWS ALB |

সাধারণ web app-এ L7। খুব বড় জায়গায় দুটোই: সামনে L4, পেছনে L7।

### ৬. Load balancer নিজে মরলে?

দুটি রাখা হয়, একটি ঠিকানা (virtual IP) দুজনের মাঝে ঘোরে। আরও বড় পরিসরে DNS একাধিক ঠিকানা দেয়, আর **anycast**-এ পৃথিবীর নানা জায়গা একই IP ঘোষণা করে, মানুষ পৌঁছায় কাছেরটিতে। এভাবে region-এর মাঝেও ভাগ হয় (GSLB)।

## বলুন তো, কোনটি ভালো?

(ক) প্রতিটি request প্রায় সমান, server সমান। (খ) WebSocket server, connection কয়েক ঘণ্টা থাকে। (গ) ৫০০টি server, ১০টি load balancer।

::: details উত্তর দেখুন
ক: **round robin**। খ: **least connections**। Round robin-এ নতুন যোগ করা server ফাঁকা থেকে যায়, কারণ পুরোনো connection পুরোনো server-এই। গ: **two choices**। ১০টি balancer যদি একসাথে "সবচেয়ে ফাঁকা"টিকে বাছে, সেটিই ডুবে যাবে।
:::

## সাধারণ ভুল

**১. Health check-এ database দেখা, আর না পেলে সবাই "মৃত"।** Database এক মুহূর্ত ধীর হলে load balancer **সব** app server সরিয়ে দেবে। Liveness-এ নিজের বাইরের কিছু দেখবেন না।

**২. বন্ধ করার আগে connection drain না করা।** চলতি কাজ মাঝপথে কাটে। আগে নতুন পাঠানো থামান, পুরোনো শেষ হোক, তারপর বন্ধ।

**৩. App-এ client-এর IP হিসেবে load balancer-এর IP দেখা।** `X-Forwarded-For` পড়ুন, তবে শুধু নিজের load balancer থেকে এলে।

## পাঁচ লাইনে সারাংশ

1. ভাগ করে, মরা সরায়, ভেতরের বদল লুকায়।
2. সমান কাজে round robin, মেশানো কাজে least connections।
3. কয়েকবার ব্যর্থ হলে তবেই বাইরে।
4. L4 দ্রুত, L7 বুদ্ধিমান।
5. Load balancer-ও দুটি লাগে।

## নিজেকে যাচাই করুন

**১. Load balancer আর API gateway এক?**

::: details উত্তর
না। Balancer একই রকম server-এর মাঝে ভাগ করে। Gateway আলাদা আলাদা service-এর সামনে দাঁড়িয়ে login, সীমা, পথ ঠিক করে ([অধ্যায় ১৪](./proxy-gateway))।
:::

**২. Client নিজে ভাগ করতে পারে?**

::: details উত্তর
পারে (client-side load balancing)। Service-এর তালিকা জেনে সরাসরি ডাকে, মাঝের একটি ধাপ বাঁচে। gRPC-তে চল আছে।
:::

**৩. Slow start কী?**

::: details উত্তর
নতুন server-কে শুরুতে কম, ধীরে ধীরে বেশি পাঠানো, যেন ঠান্ডা cache নিয়ে ডুবে না যায়।
:::

## হাতে-কলমে

`simulate`-এ সব কাজ সমান করলে (৫% ভারী বাদ দিলে) round robin আর least connections-এর তফাত কত থাকে? একটু ভেবে উত্তর দিন, তারপর code বদলে মিলান।

::: details সমাধান
প্রায় থাকে না, কারণ পালা করলেই ভার সমান হয়। তফাত তৈরি করে **কাজের অসমতা**। তাই algorithm বাছার আগে p50 আর p99 দেখুন: দুটির মধ্যে বিশাল ফাঁক থাকলে least connections।
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- Load balancer-এর তিন কাজ?
- Round robin কখন খারাপ?
- Liveness আর readiness আলাদা কেন?
