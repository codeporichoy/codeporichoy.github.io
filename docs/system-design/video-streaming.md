# ৬৭. YouTube, Netflix ও Spotify

> **এই অধ্যায় শেষে পারবেন:** Upload থেকে চালানো পর্যন্ত ভিডিও service নকশা করতে, আর নেট ধীর হলে মান কীভাবে নিজে নিজে বদলায় তা লিখে দেখাতে।
>
> **আগে জানা দরকার:** [CDN](./cdn), [Blob storage](./blob-search), [Message queue](./message-queues)

## গল্প দিয়ে শুরু

রিনা "নিখুঁত চা" নামে ৮ মিনিটের একটি ভিডিও তুললেন, ৪K, ৩ GB। মিতু দেখলেন বাসার fiber-এ, ঝকঝকে। করিম দেখলেন গ্রামের 3G-তে, একটু ঝাপসা, কিন্তু **আটকাল না**।

একই ভিডিও, একই link। করিম কোনো মান বাছেননি। কে বেছে দিল?

## সহজ করে ভাবুন: হোটেলের ডেকচি নয়, প্লেট

তিন ডেকচি রান্না (বড়, মাঝারি, ছোট মান), প্রতিটি **ছোট ছোট প্লেটে** ভাগ করা। গ্রাহক এক প্লেট শেষ করে পরেরটি চান, আর প্রতিবার নিজেই বলেন কোন ডেকচি থেকে। ভিডিওর এক প্লেট মানে ২–১০ সেকেন্ডের একটি টুকরো (**segment**)।

```mermaid
flowchart TB
  U[Upload] -->|সরাসরি, টুকরো করে| R[(Blob: আসল ফাইল)]
  R --> E[[Queue]]
  E --> S[ভাগ করা] --> T1[240p] & T2[720p] & T3[4K]
  T1 & T2 & T3 --> O[(Blob: segment + তালিকা)]
  O --> CDN --> P[Player]
  M[(Metadata DB)] --> API --> P
```

**মাপ:** দিনে ৫ লাখ ভিডিও upload, গড়ে ৫০০ MB: দিনে ২৫০ TB আসল ফাইল। ৫ কোটি মানুষ দিনে ৩০ মিনিট দেখেন। কঠিন অংশ দুটি: **বদলানো** (CPU/GPU) আর **পৌঁছানো** (bandwidth)। Database এখানে সহজ অংশ।

## কোডে দেখি

### ১. ভাগ করলে বদলানো দ্রুত

৮ মিনিটের ভিডিও এক যন্ত্রে বদলাতে লাগে অনেকক্ষণ। টুকরো করলে একসাথে:

```python
import heapq

def finish_time(jobs, workers):
    free = [0] * workers
    heapq.heapify(free)
    for job in jobs:
        heapq.heappush(free, heapq.heappop(free) + job)
    return max(free)

seconds, segment = 480, 6
slowness = {"240p": 0.2, "480p": 0.5, "720p": 1.0, "1080p": 2.0, "4K": 8.0}
whole = [seconds * s for s in slowness.values()]
pieces = [segment * s for s in sorted(slowness.values(), reverse=True) for _ in range(seconds // segment)]
print("one worker             :", round(finish_time(whole, 1) / 60), "minutes")
print("one worker per quality :", round(finish_time(whole, 5) / 60), "minutes")
print("100 workers on segments:", round(finish_time(pieces, 100)), "seconds")
```

```text [আউটপুট]
one worker             : 94 minutes
one worker per quality : 64 minutes
100 workers on segments: 57 seconds
```

দ্বিতীয় উপহার: একটি worker মরলে নষ্ট হয় ৬ সেকেন্ডের কাজ, পুরোটা নয়। প্রতিটি টুকরো queue-র একটি message, নাম ধরে লেখা (`video42/720p/0007`), তাই দুবার হলেও একই ফাইল। Idempotent।

আর 240p **আগে** তৈরি করুন, ভিডিও কয়েক মিনিটেই "দেখা যাচ্ছে", 4K পরে যোগ হোক।

### ২. Adaptive bitrate: কে মান বাছে

Player নিজে। Server শুধু একটি তালিকা দেয় (**HLS**-এর `.m3u8` বা **DASH**-এর `.mpd`): কোন মানে কত bitrate, টুকরোগুলো কোথায়।

```python
QUALITIES = [("240p", 0.4), ("480p", 1.2), ("720p", 3.0), ("1080p", 6.0)]
SEGMENT = 4

def choose(speed, buffer):
    safe = speed * (0.5 if buffer < 8 else 0.8)
    good = [q for q in QUALITIES if q[1] <= safe]
    return good[-1] if good else QUALITIES[0]

def play(network, adaptive=True):
    buffer, speed, stalls, shown = 0.0, 1.0, 0.0, []
    for real_speed in network:
        name, mbps = choose(speed, buffer) if adaptive else QUALITIES[-1]
        download = mbps * SEGMENT / real_speed
        if shown:
            stalls += max(0.0, download - buffer)
        buffer = min(max(0.0, buffer - download) + SEGMENT, 30)
        speed = 0.6 * speed + 0.4 * real_speed
        shown.append(name)
    return shown, round(stalls)

network = [8] * 14 + [1] * 6 + [8] * 6
shown, stalls = play(network)
print(" ".join(shown))
print("adaptive: stalled", stalls, "seconds | always 1080p: stalled", play(network, adaptive=False)[1], "seconds")
```

```text [আউটপুট]
240p 480p 480p 720p 720p 720p 1080p 1080p 1080p 1080p 1080p 1080p 1080p 1080p 1080p 480p 480p 480p 240p 240p 240p 720p 720p 720p 720p 720p
adaptive: stalled 0 seconds | always 1080p: stalled 107 seconds
```

নেট ৮ থেকে ১ Mbps-এ নামতেই মান নামল, আর ভিডিও একবারও আটকাল না। আগে জমা রাখা কয়েক সেকেন্ডই মান নামানোর সময়টুকু কিনে দিয়েছে। জোর করে 1080p রাখলে মিনিট দুয়েক ঘুরতে থাকা চাকা। **দর্শক ঝাপসা সহ্য করেন, থেমে যাওয়া নয়।**

দুটি জিনিস দেখে player বাছে: সাম্প্রতিক গতি, আর **buffer-এ কত সেকেন্ড জমা**। জমা কম মানে সাবধানী।

### ৩. পৌঁছানো: CDN ছাড়া অসম্ভব

```python
viewers, minutes, mbps = 50_000_000, 30, 3
average = viewers * minutes * 60 * mbps / 86_400
print(f"average {average / 1e6:.1f} Tbps, evening peak about {average * 3 / 1e6:.0f} Tbps")
for hit in (0.0, 0.95, 0.99):
    print(f"CDN hit {hit:.0%}: origin sends {average * 3 * (1 - hit) / 1e3:,.0f} Gbps")
```

```text [আউটপুট]
average 3.1 Tbps, evening peak about 9 Tbps
CDN hit 0%: origin sends 9,375 Gbps
CDN hit 95%: origin sends 469 Gbps
CDN hit 99%: origin sends 94 Gbps
```

Segment কখনো বদলায় না, তাই নাম ধরে এক বছরের cache। জনপ্রিয় ভিডিও দর্শকের শহরের CDN-এ থাকে। কেউ দেখে না এমন ভিডিও (বেশিরভাগই) থাকে মূল storage-এ, সস্তা শ্রেণিতে, আর হয়তো শুধু দুই-তিন মানে।

Netflix আরও এক ধাপ এগিয়ে: নিজের বাক্স ইন্টারনেট কোম্পানির ঘরেই বসায় (Open Connect), আর রাতের ফাঁকা সময়ে আগেভাগে ভরে রাখে। তাদের সিনেমা-সিরিজ কয়েক হাজার মাত্র, আর কী জনপ্রিয় হবে মোটামুটি জানা।

### ৪. ভিউ গোনা

প্রতি ভিউয়ে `UPDATE` নয়। Player প্রতি কিছু সেকেন্ডে একটি event, [stream](./stream-processing) যোগ করে মিনিটে একবার লেখে। একই সংখ্যা দুই গতিতে লাগে: পর্দায় মোটামুটি, এখনই। টাকার হিসাবে (বিজ্ঞাপন) নিখুঁত, রাতে, ভুয়া ভিউ বাদ দিয়ে।

## Spotify হলে কী বদলায়

| | ভিডিও | গান |
| --- | --- | --- |
| এক ঘণ্টা | ১–৩ GB | ~৭০–১৪০ MB |
| কঠিন অংশ | Bandwidth | পরের গান **সঙ্গে সঙ্গে** |
| উপায় | Adaptive মান | পরের গানের শুরুটা আগেই নামানো |
| সূচি | কোটি কোটি, মানুষের তোলা | ~১০ কোটি, চুক্তি করা |
| Offline | মাঝে মাঝে | রোজ, তালা দেওয়া ফাইল (DRM) |

গান ছোট, তাই ফোনেই cache করা যায়: একই গান মানুষ বারবার শোনে। Playlist একটি সাধারণ টেবিল, আর "Discover Weekly" রাতের [batch](./batch-processing): কারা একই রকম শোনেন তা মিলিয়ে।

## বলুন তো, কোথায় সমস্যা?

একটি startup ভিডিও এক টুকরোয় `video.mp4` হিসেবে রাখে, 1080p, app server থেকে পাঠায়। (ক) গ্রামের দর্শক? (খ) ৮ মিনিটের ভিডিও ৩০ সেকেন্ড দেখে চলে গেলেন? (গ) হাজার দর্শক একসাথে?

::: details উত্তর দেখুন
**ক:** একটিই মান, তাই বারবার আটকায়। **খ:** browser হয়তো অনেকখানি নামিয়ে ফেলেছে, সেই bandwidth-এর টাকা নষ্ট। Segment হলে বড়জোর কয়েকটি বাড়তি। **গ:** ৬ Mbps × ১০০০ = ৬ Gbps, app server-এর network শেষ, login-ও বন্ধ। তিনটিরই উত্তর এক: segment + কয়েক মান + CDN। ছোট দলের জন্য তৈরি video service কিনে নেওয়াই বুদ্ধিমানের।
:::

## সাধারণ ভুল

**১. App server দিয়ে upload।** ৩ GB আপনার server-এর ভেতর দিয়ে। Presigned URL দিয়ে সোজা blob-এ, টুকরো করে, কাটলে সেখান থেকে।

**২. সব ভিডিও সব মানে, সব format-এ।** বেশিরভাগ ভিডিও প্রায় কেউ দেখে না। জনপ্রিয় হলে তখন 4K আর ভালো codec (AV1)।

**৩. Private ভিডিওর link খোলা।** CDN-এ [signed URL](./cdn), অল্প মেয়াদ।

## পাঁচ লাইনে সারাংশ

1. ভিডিও মানে ছোট ছোট segment, কয়েক মানে।
2. বদলানো queue-তে, টুকরো ধরে, একসাথে।
3. মান বাছে player, গতি আর buffer দেখে।
4. Segment বদলায় না, তাই CDN-এ অনেকদিন।
5. দর্শক ঝাপসা সহ্য করেন, থামা নয়।

## নিজেকে যাচাই করুন

**১. Live খেলা দেখালে কী বদলায়?**

::: details উত্তর
আগে থেকে বানানো যায় না, টুকরো ছোট (১–২ সেকেন্ড), আর সবাই একই মুহূর্তে একই টুকরো চায়, তাই CDN-এ [stampede](./cache-problems) ঠেকানো জরুরি।
:::

**২. ভিডিও মাঝখানে টানলে (seek)?**

::: details উত্তর
তালিকা দেখে player সেই সময়ের segment চায়। আগেরগুলো নামাতে হয় না।
:::

**৩. একই ভিডিও দুজন তুললে?**

::: details উত্তর
Hash মিলিয়ে হুবহু copy ধরা যায়। একটু বদলানো copy ধরতে আলাদা fingerprint লাগে, copyright-এর জন্যও।
:::

## হাতে-কলমে

`choose` বদলে এমন করুন যাতে মান একবারে **একধাপের বেশি ওপরে** না ওঠে (হঠাৎ লাফ চোখে লাগে), কিন্তু নামতে পারে যত খুশি।

::: details সমাধান
```python
def smooth(network):
    buffer, speed, level, shown = 0.0, 1.0, 0, []
    for real_speed in network:
        wanted = QUALITIES.index(choose(speed, buffer))
        level = min(wanted, level + 1)
        name, mbps = QUALITIES[level]
        buffer = min(max(0.0, buffer - mbps * SEGMENT / real_speed) + SEGMENT, 30)
        speed = 0.6 * speed + 0.4 * real_speed
        shown.append(name)
    return shown

print(" ".join(smooth([40] * 5 + [1] * 8)))
```

```text [আউটপুট]
240p 480p 720p 1080p 1080p 1080p 1080p 1080p 720p 480p 480p 480p 240p
```

ওঠা সিঁড়ি বেয়ে, নামা যত দ্রুত দরকার।
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- Segment করার তিনটি লাভ?
- মান কে বাছে, কী দেখে?
- গানের কঠিন অংশ কোনটি?
