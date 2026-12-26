# ৪৭. Multi-Region ও Disaster Recovery

> **এই অধ্যায় শেষে পারবেন:** RPO আর RTO ঠিক করে চারটি প্রস্তুতির একটি বাছতে, আর দুই region-এ লেখা কেন কঠিন তা বলতে।
>
> **আগে জানা দরকার:** [Availability](./availability), [Replication](./replication)

## গল্প দিয়ে শুরু

এক সন্ধ্যায় পুরো পাড়ার বিদ্যুৎ গেল, data center-সহ। রিনার দুটি server, দুটি database copy, সব ছিল, সব **একই ভবনে**।

"Copy আছে" আর "অন্য জায়গায় copy আছে" এক কথা নয়। তবে পাশের পাড়ায় দোকান রাখা এক খরচ, আর অন্য দেশে রাখা আরেক খরচ। কতটুকু দরকার, তা ঠিক করে দুটি সংখ্যা।

## সহজ করে ভাবুন: দুটি প্রশ্ন

- **RPO** (Recovery Point Objective): কত সময়ের **ডেটা** হারালে চলবে? খাতার শেষ কত পাতা পুড়লে মানবেন?
- **RTO** (Recovery Time Objective): কতক্ষণে **দোকান খুলতে** হবে?

```mermaid
flowchart LR
  B[শেষ backup] -- RPO: এই ডেটা হারায় --> D((দুর্ঘটনা)) -- RTO: এতক্ষণ বন্ধ --> U[আবার চালু]
```

| প্রস্তুতি | RPO | RTO | খরচ |
| --- | --- | --- | --- |
| Backup, অন্য region-এ | ঘণ্টা | ঘণ্টা থেকে দিন | প্রায় কিছুই না |
| Pilot light: শুধু DB copy জ্বলছে | সেকেন্ড | দশ মিনিট থেকে ঘণ্টা | কম |
| Warm standby: ছোট করে সব চালু | সেকেন্ড | মিনিট | মাঝারি |
| Active-active: দুটোই কাজ করছে | প্রায় ০ | প্রায় ০ | দ্বিগুণ + জটিলতা |

## কোডে দেখি

### ১. কোনটি কিনবেন, টাকার হিসাবে

```python
options = [
    ("backup only", 24, 12, 100),
    ("pilot light", 1, 0.02, 1_500),
    ("warm standby", 0.2, 0.02, 4_000),
    ("active-active", 0.01, 0.0, 12_000),
]

def yearly(loss_per_hour, disasters_per_year=0.2):
    rows = []
    for name, rto, rpo, monthly in options:
        damage = disasters_per_year * (rto + rpo) * loss_per_hour
        rows.append((round(monthly * 12 + damage), name))
    return min(rows)

for loss in (100, 10_000, 1_000_000, 100_000_000):
    cost, name = yearly(loss)
    print(f"losing {loss:>11,} an hour -> {name} ({cost:,} a year)")
```

```text [আউটপুট]
losing         100 an hour -> backup only (1,920 a year)
losing      10,000 an hour -> pilot light (20,040 a year)
losing   1,000,000 an hour -> warm standby (92,000 a year)
losing 100,000,000 an hour -> active-active (344,000 a year)
```

চায়ের দোকানে backup-ই ঠিক উত্তর, ব্যাংকে active-active। মাঝখানে কোথায় আপনি, তা **ব্যবসা** ঠিক করে, আপনি শুধু হিসাবটি দেখান।

### ২. Zone আগে, region পরে

- **Availability zone:** এক শহরে আলাদা ভবন, ১–২ ms দূরে। Sync copy সম্ভব।
- **Region:** আলাদা শহর বা দেশ, ৫০–২০০ ms দূরে। Sync copy মানে প্রতিটি লেখায় এই দেরি।

```python
def write_ms(local, copies):
    return local + max(copies, default=0)

print("another zone, sync   :", write_ms(5, [2]), "ms")
print("another region, sync :", write_ms(5, [180]), "ms")
print("another region, async:", write_ms(5, []), "ms, but the last seconds can be lost")
```

```text [আউটপুট]
another zone, sync   : 7 ms
another region, sync : 185 ms
another region, async: 5 ms, but the last seconds can be lost
```

বেশির ভাগের জন্য: **তিন zone + অন্য region-এ async copy আর backup।** Active-active অল্প কয়েকজনের সত্যিই লাগে।

### ৩. দুই region-এ লেখা

দুজন একই মুহূর্তে দুই region-এ একই জিনিস বদলালে কে জিতবে? সবচেয়ে ভালো উত্তর প্রশ্নটিকেই এড়ানো: **প্রতিটি মানুষের একটি বাড়ি region**।

```python
import zlib

home = {"mitu": "dhaka", "john": "london"}
ping = {("dhaka", "dhaka"): 5, ("london", "london"): 5, ("dhaka", "london"): 160, ("london", "dhaka"): 160}

def write(user, standing_in):
    return f"{user} in {standing_in}: written at {home[user]}, {ping[standing_in, home[user]]} ms"

print(write("mitu", "dhaka"))
print(write("mitu", "london"))
```

```text [আউটপুট]
mitu in dhaka: written at dhaka, 5 ms
mitu in london: written at dhaka, 160 ms
```

মিতু বেড়াতে গেলে তার লেখা ধীর, কিন্তু সংঘাত অসম্ভব। বাকি বিকল্প: [CRDT](./consistency), বা consensus-ওয়ালা database (Spanner ধরনের), যেখানে প্রতি লেখায় দূরত্বের দাম।

আইনও থাকে: কোনো কোনো দেশের মানুষের তথ্য সে দেশেই রাখতে হয় (data residency)। বাড়ি region সেটিও মেটায়।

### ৪. Failover মানে শুধু DNS নয়

```python
steps = [("notice it", 5, 1), ("decide", 20, 0), ("promote the copy", 10, 1), ("start servers", 30, 2), ("move DNS", 15, 1)]
print("by hand  :", sum(m for _, m, _ in steps), "minutes")
print("rehearsed:", sum(a for _, _, a in steps), "minutes")
```

```text [আউটপুট]
by hand  : 80 minutes
rehearsed: 5 minutes
```

সবচেয়ে বেশি সময় যায় **সিদ্ধান্তে** আর যা কখনো চালানো হয়নি তাতে। দ্বিতীয় সমস্যা **ফেরা** (failback): পুরোনো region জেগে উঠলে তার পুরোনো ডেটা নতুনের ওপর যেন না বসে।

তাই বছরে অন্তত দুবার, দিনের বেলা, ইচ্ছা করে এক region বন্ধ করে দেখুন।

### ৫. Backup: ৩-২-১

তিনটি copy, দুই রকম জায়গায়, একটি **অন্য account-এ যেখান থেকে মোছা যায় না**। শেষেরটি ransomware আর রাগী কর্মচারীর জন্য।

```python
def restore_plan(want, fulls, log_from):
    full = max(f for f in fulls if f <= want)
    return f"restore the full backup of hour {full}, then replay the log up to hour {want}" if log_from <= full else "the log does not reach back far enough"

print(restore_plan(want=50, fulls=[0, 24, 48], log_from=0))
print(restore_plan(want=50, fulls=[0], log_from=30))
```

```text [আউটপুট]
restore the full backup of hour 48, then replay the log up to hour 50
the log does not reach back far enough
```

রাতের full backup + সারাদিনের log মিলে **যেকোনো মিনিটে** ফেরা যায় (point-in-time recovery)। কেউ ১৪:০৩-এ `DELETE` চালালে ১৪:০২-তে ফিরুন।

## বলুন তো, RPO আর RTO কত?

(ক) ব্যক্তিগত blog। (খ) দেশের সবচেয়ে বড় mobile money। (গ) অফিসের রাতের রিপোর্ট।

::: details উত্তর দেখুন
ক: RPO এক দিন, RTO এক দিন, সাপ্তাহিক backup-ও চলে। খ: RPO **শূন্য** (কারও টাকা হারানো যাবে না), RTO মিনিট; sync copy কাছের zone-এ, পরিকল্পিত standby region। গ: RPO যা-ই হোক কাঁচা ডেটা থেকে আবার বানানো যায়, RTO পরের সকাল।
:::

## সাধারণ ভুল

**১. Backup সফল হচ্ছে, কিন্তু কখনো ফিরিয়ে দেখা হয়নি।** মাসে একবার নতুন জায়গায় ফিরিয়ে একটি query চালান। সময়ও মাপুন, সেটিই আসল RTO।

**২. একটিই region-এর গোপন নির্ভরতা।** Database দুই জায়গায়, কিন্তু login সেবা বা container registry এক জায়গায়। মহড়াতেই ধরা পড়ে।

**৩. Standby-তে জায়গা কম।** সবাই একসাথে এলে সে-ও পড়বে। আগে থেকে জায়গা ধরে রাখুন বা কম জরুরি কাজ বন্ধের তালিকা রাখুন।

## পাঁচ লাইনে সারাংশ

1. RPO: কত ডেটা হারাবে। RTO: কতক্ষণ বন্ধ।
2. আগে তিন zone, তারপর অন্য region।
3. দূরে sync মানে প্রতি লেখায় দূরত্বের দাম।
4. প্রতিটি মানুষের এক বাড়ি region।
5. মহড়া ছাড়া পরিকল্পনা একটি গল্প।

## নিজেকে যাচাই করুন

**১. Cloud-এর এক region পুরো পড়ে?**

::: details উত্তর
বিরল, কিন্তু পড়েছে, আর তখন অর্ধেক internet কাঁপে। আপনার গ্রাহক তখন ক্ষমা করেন কি না, সেটিই আসল প্রশ্ন।
:::

**২. দুই cloud কোম্পানি একসাথে?**

::: details উত্তর
খুব দামি আর জটিল, সবচেয়ে কম সুবিধার জায়গায় আটকে থাকতে হয়। আগে এক cloud-এর দুই region।
:::

**৩. Active-active-এ availability দ্বিগুণ?**

::: details উত্তর
যদি একা পুরো ভার নিতে পারে, আর একই ভুল deploy দুই জায়গায় একসাথে না যায়।
:::

## হাতে-কলমে

একটি দোকান ঘণ্টায় ৫০,০০০ টাকা হারায় বন্ধ থাকলে। বড় দুর্ঘটনা ৫ বছরে একবার। কোন প্রস্তুতি?

::: details সমাধান
```python
for name, rto, rpo, monthly in options:
    total = monthly * 12 + 0.2 * (rto + rpo) * 50_000
    print(f"{name:14} {total:>9,.0f} a year")
```

```text [আউটপুট]
backup only      361,200 a year
pilot light       28,200 a year
warm standby      50,200 a year
active-active    144,100 a year
```

মাঝের দুটি সবচেয়ে সস্তা। শুধু backup-এ দুর্ঘটনার ক্ষতি, আর active-active-এ প্রতি মাসের বিলই বেশি।
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- RPO আর RTO-র ছবিটি আঁকুন।
- Zone আর region-এর তফাত কোথায়?
- বাড়ি region কোন সমস্যা এড়ায়?
