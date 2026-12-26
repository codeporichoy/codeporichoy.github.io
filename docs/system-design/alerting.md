# ৪৪. Alert, SLO ও দুর্ঘটনা সামলানো

> **এই অধ্যায় শেষে পারবেন:** SLO থেকে error budget হিসাব করতে, এমন alert লিখতে যা অকারণে ঘুম ভাঙায় না, আর দুর্ঘটনার পরে দোষ না খুঁজে শেখার নোট লিখতে।
>
> **আগে জানা দরকার:** [Observability](./observability), [Availability](./availability)

## গল্প দিয়ে শুরু

করিমের ফোনে রাতে ৪০টি alert আসে: "CPU ৮১%", "disk ৭০%"। তিনি শব্দ বন্ধ করে ঘুমান। এক রাতে ৪১ নম্বরটি ছিল "কেউ অর্ডার দিতে পারছেন না"। সকালে জানা গেল।

যে alert প্রতিদিন বাজে, সেটি alert নয়, শব্দ। আর শব্দের ভেতরে আসল বিপদ হারিয়ে যায়।

## সহজ করে ভাবুন: ধোঁয়ার alarm

ভালো alarm তিন শর্ত মানে: আগুন লাগলে **বাজে**, রুটি পুড়লে **বাজে না**, আর বাজলে **কী করতে হবে জানা থাকে**। প্রতিটি alert-কে তিনটি প্রশ্ন করুন:

1. ব্যবহারকারীর কি **এখনই** কষ্ট হচ্ছে?
2. সকাল পর্যন্ত অপেক্ষা চলে না কেন?
3. যে জাগবে সে কী করবে?

উত্তর না থাকলে সেটি alert নয়, একটি ticket বা dashboard।

## কোডে দেখি

### ১. লক্ষণে alert, কারণে নয়

CPU ৯৫% হতেই পারে, অথচ সবাই দিব্যি চা পাচ্ছেন। উল্টোটাও। তাই ঘুম ভাঙাবে শুধু **লক্ষণ** (error, ধীর, অর্ডার নেই)। CPU, disk হলো কারণ খোঁজার সূত্র। ব্যতিক্রম: যা নিশ্চিত শেষ হয়ে আসছে, যেমন disk।

```python
def hours_until_full(samples):
    (t0, a), (t1, b) = samples[0], samples[-1]
    return (100 - b) / ((b - a) / (t1 - t0))

for name, samples in {"slow disk": [(0, 80), (24, 81)], "log explosion": [(0, 40), (2, 60)]}.items():
    left = hours_until_full(samples)
    print(f"{name:13} {samples[-1][1]}% full, {left:5.0f} hours left ->", "WAKE SOMEONE" if left < 6 else "ticket")
```

```text [আউটপুট]
slow disk     81% full,   456 hours left -> ticket
log explosion 60% full,     4 hours left -> WAKE SOMEONE
```

৮১% ভরা disk শান্ত, ৬০% ভরাটি জরুরি। **সীমা নয়, গতি দেখুন।**

### ২. Error budget

SLO ৯৯.৯% মানে ০.১% ভুল করার **অনুমতি** আছে। সেটি একটি পকেটখরচ:

```python
def budget(slo, requests, failed):
    allowed = (1 - slo) * requests
    return allowed, failed / allowed

for failed in (2_000, 9_500, 14_000):
    allowed, used = budget(0.999, 10_000_000, failed)
    advice = "ship features" if used < 0.75 else "careful" if used < 1 else "stop features, fix reliability"
    print(f"{failed:6} failed of {allowed:,.0f} allowed: {used:.0%} used -> {advice}")
```

```text [আউটপুট]
  2000 failed of 10,000 allowed: 20% used -> ship features
  9500 failed of 10,000 allowed: 95% used -> careful
 14000 failed of 10,000 allowed: 140% used -> stop features, fix reliability
```

এতে "দ্রুত feature" আর "স্থির system"-এর ঝগড়া শেষ হয়। পকেটে টাকা থাকলে ঝুঁকি নিন, না থাকলে সারান। আর বাজেট একদমই খরচ না হলে? হয়তো আপনি বেশি সাবধান, আরও দ্রুত চলতে পারতেন।

### ৩. Burn rate: কত দ্রুত পুড়ছে

```python
def burn_rate(error_ratio, slo=0.999):
    return error_ratio / (1 - slo)

def decide(last_hour, last_5_min):
    fast = burn_rate(last_hour) > 14.4 and burn_rate(last_5_min) > 14.4
    slow = burn_rate(last_hour) > 1
    return "WAKE" if fast else "ticket" if slow else "sleep"

print("tiny leak      :", decide(0.0005, 0.0005))
print("slow leak      :", decide(0.003, 0.003))
print("big fire       :", decide(0.05, 0.08))
print("already stopped:", decide(0.05, 0.0))
```

```text [আউটপুট]
tiny leak      : sleep
slow leak      : ticket
big fire       : WAKE
already stopped: ticket
```

Burn rate ১৪.৪ মানে এই গতিতে এক মাসের বাজেট দুদিনে শেষ। দুটি জানালা (১ ঘণ্টা আর ৫ মিনিট) কেন? বড়টি এক মুহূর্তের কাঁপুনিতে বাজতে দেয় না, ছোটটি নিভে যাওয়া আগুনে বাজতে দেয় না।

### ৪. "অস্বাভাবিক" চেনা

অর্ডার ভোর চারটায় ৫টি স্বাভাবিক, দুপুরে ৫টি মানে সর্বনাশ। স্থির সীমা এখানে চলে না। তুলনা করুন **একই সময়ের আগের দিনগুলোর** সাথে:

```python
from statistics import median

history = {4: [5, 6, 4, 5, 90], 13: [500, 520, 480, 510, 495]}

def strange(hour, now, tolerance=6):
    past = history[hour]
    middle = median(past)
    spread = median(abs(x - middle) for x in past) or 1
    return abs(now - middle) / spread > tolerance

for hour, now in [(4, 5), (13, 505), (13, 40), (4, 0)]:
    print(f"{hour:2}:00 with {now:3} orders:", "STRANGE" if strange(hour, now) else "normal")
```

```text [আউটপুট]
 4:00 with   5 orders: normal
13:00 with 505 orders: normal
13:00 with  40 orders: STRANGE
 4:00 with   0 orders: normal
```

ভোর চারটায় শূন্য স্বাভাবিক, দুপুরে ৪০ নয়। গড় নয়, median, কারণ একদিনের সেই ৯০ (কোনো উৎসব) গড়কে টেনে নিয়ে যেত। "হঠাৎ শূন্য" চেনা "হঠাৎ বেশি"-র মতোই জরুরি। Machine learning-এর আগে এটুকুই অনেক দূর যায়।

## আগুন লাগলে

1. **ঘোষণা:** "আমি দেখছি", এক জায়গায়, একজন পরিচালক।
2. **আগে রক্ত বন্ধ, পরে কারণ:** rollback, feature flag বন্ধ, ভিড় কমানো। Debug পরে।
3. **খবর:** প্রতি ৩০ মিনিটে একটি লাইন, "কিছু জানি না এখনো" হলেও।
4. **শেষে লেখা:** দোষারোপ ছাড়া **postmortem**।

সবচেয়ে সাধারণ কারণ? শেষ বদলটি। তাই প্রথম প্রশ্ন সব সময়: **"কী বদলেছে?"**

একটি ছোট postmortem দেখতে এমন:

```text
কী হলো    : ১৩:০২–১৩:৪১, ৩৯ মিনিট, ৬২% অর্ডার ব্যর্থ
প্রভাব     : প্রায় ১,১০০ অর্ডার, ৭৮ জনের ফোন
কারণ      : দাম-এর cache মোছা, ৪০ server একসাথে database-এ (stampede)
ধরা পড়ল  : গ্রাহকের ফোনে, ১৩:১৪-তে। Alert বাজেনি
কী ঠিক চলেছে: rollback ৩ মিনিটে
কাজ       : (১) single flight, করিম, ৫ তারিখ (২) "অর্ডার হঠাৎ কম" alert, রিনা, ৩ তারিখ
```

"করিম ভুল করেছে" কোথাও নেই। একজনের এক ভুলে যদি সব ভাঙে, দোষ সেই system-এর যেটি তা হতে দিল।

## বলুন তো, ঘুম ভাঙাবে?

(ক) একটি server মরেছে, বাকি পাঁচটি চালাচ্ছে। (খ) Payment ২০% ব্যর্থ, ১০ মিনিট ধরে। (গ) TLS certificate ১৪ দিন পরে শেষ। (ঘ) রাতের backup ব্যর্থ।

::: details উত্তর দেখুন
শুধু **খ**। ক: নিজে নতুন উঠবে, সকালে দেখুন। গ: ticket, তবে ৩ দিন বাকি থাকলে জোরে। ঘ: ticket, কিন্তু পরপর দুদিন ব্যর্থ হলে দিনে alert, কারণ backup নেই এমন দিন জমছে।
:::

## সাধারণ ভুল

**১. প্রতিটি ভুলের পরে আরেকটি alert যোগ।** এক বছরে শত শত। প্রতি মাসে দেখুন: কোনটি বেজেছে কিন্তু কেউ কিছু করেনি? সেটি মুছুন।

**২. Alert আসে, কী করব লেখা নেই।** প্রতিটির সাথে একটি ছোট **runbook** link।

**৩. নিজের monitoring নিজের server-এ।** সব পড়লে সে-ও পড়ে, আর নীরবতা মানে "সব ঠিক" ভাবেন। বাইরে থেকে একটি পাহারা রাখুন।

## পাঁচ লাইনে সারাংশ

1. লক্ষণে জাগান, কারণে নয়।
2. প্রতিটি alert-এ কাজ থাকতে হবে।
3. Error budget: ভুলের পকেটখরচ।
4. Burn rate দেখুন দুই জানালায়।
5. আগে রক্ত বন্ধ, পরে কারণ, শেষে দোষহীন নোট।

## নিজেকে যাচাই করুন

**১. SLO কত রাখব?**

::: details উত্তর
এখন যা পারছেন তার একটু ওপরে, আর ব্যবহারকারী যেখানে টের পান তার একটু ভালো। ১০০% কখনো নয়।
:::

**২. On-call-এ কতজন?**

::: details উত্তর
একা কেউ নয়। পালা করে, আর একজন পেছনে। সপ্তাহে দুবারের বেশি ঘুম ভাঙলে সেটি system-এর bug, মানুষের নয়।
:::

**৩. Synthetic check কী?**

::: details উত্তর
একটি robot প্রতি মিনিটে সত্যিকারের অর্ডার দিয়ে দেখে। রাত তিনটায় মানুষ না থাকলেও ভাঙা ধরা পড়ে।
:::

## হাতে-কলমে

৩০ দিনে SLO ৯৯.৯%, ৫০ লাখ request। প্রথম ১০ দিনে ৪,০০০ ব্যর্থ। এই গতিতে মাস শেষে কী, আর কবে বাজেট শেষ?

::: details সমাধান
```python
allowed, used = budget(0.999, 5_000_000, 4_000)
print(f"allowed {allowed:,.0f}, used {used:.0%} in 10 days, empty on day {10 / used:.1f}")
```

```text [আউটপুট]
allowed 5,000, used 80% in 10 days, empty on day 12.5
```

বারো-তেরো দিনেই শেষ। আজই feature থামিয়ে সবচেয়ে বড় ভুলের উৎসটি সারানো শুরু করুন।
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- ভালো alert-এর তিন প্রশ্ন?
- Error budget শেষ হলে কী বদলায়?
- Postmortem-এ কার নাম থাকে, কীভাবে?
