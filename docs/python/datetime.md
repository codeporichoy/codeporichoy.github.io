# ২০. তারিখ ও সময় (datetime)

> **এই অধ্যায় শেষে পারবেন:** তারিখ পড়তে, দেখাতে, যোগ-বিয়োগ করতে, আর টাইমজোনের ফাঁদ এড়াতে।
>
> **আগে জানা দরকার:** [মডিউল ও প্যাকেজ](./modules-packages), [স্ট্রিং](./strings)

## গল্প দিয়ে শুরু

মিটিং রাত ৮টায়। ঢাকার রিনা ঠিক সময়ে ঢুকলেন, লন্ডনের সহকর্মী ঢুকলেন ছয় ঘণ্টা পরে। অ্যাপটি শুধু "20:00" রেখেছিল, **কোথাকার** ২০:০০ তা রাখেনি। তারিখ-সময়ের বেশিরভাগ বাগের গল্প এটাই।

## সহজ করে ভাবুন

- **মুহূর্ত (datetime):** দেয়ালঘড়ি আর ক্যালেন্ডার একসাথে।
- **ব্যবধান (timedelta):** স্টপওয়াচ। "৩ দিন" কোনো তারিখ নয়, একটি দৈর্ঘ্য।

মুহূর্ত − মুহূর্ত = ব্যবধান। মুহূর্ত + ব্যবধান = মুহূর্ত।

## কোডে দেখি

### ১. বানানো ও হিসাব

```python
from datetime import date, datetime, timedelta

exam = date(2026, 3, 10)
today = date(2026, 2, 25)

print((exam - today).days)
print(today + timedelta(days=7))
print(exam.strftime("%A"), exam.weekday())
```

```text [আউটপুট]
13
2026-03-04
Tuesday 1
```

ফেব্রুয়ারি কত দিনের, leap year কি না, এসব Python নিজেই সামলায়। `weekday()`-তে সোমবার ০।

### ২. লেখা থেকে তারিখ, তারিখ থেকে লেখা

```python
text = "25/12/2026 18:30"
moment = datetime.strptime(text, "%d/%m/%Y %H:%M")

print(moment.isoformat())
print(moment.strftime("%d %b %Y, %I:%M %p"))
print(date.fromisoformat("2026-12-25").year)
```

```text [আউটপুট]
2026-12-25T18:30:00
25 Dec 2026, 06:30 PM
2026
```

মনে রাখুন: str**p**time = **p**arse (পড়া), str**f**time = **f**ormat (সাজানো)।

| কোড | মানে | কোড | মানে |
| --- | --- | --- | --- |
| `%d` | দিন (01-31) | `%H` | ঘণ্টা (00-23) |
| `%m` | মাস (01-12) | `%I` | ঘণ্টা (01-12) |
| `%Y` | বছর (2026) | `%M` | মিনিট |
| `%b`, `%B` | Dec, December | `%p` | AM/PM |

### ৩. টাইমজোন

```python
from zoneinfo import ZoneInfo

meeting = datetime(2026, 12, 25, 20, 0, tzinfo=ZoneInfo("Asia/Dhaka"))

print(meeting.astimezone(ZoneInfo("Europe/London")).strftime("%H:%M"))
print(meeting.astimezone(ZoneInfo("UTC")).isoformat())
```

```text [আউটপুট]
14:00
2026-12-25T14:00:00+00:00
```

মুহূর্তটি একটিই, দেয়ালঘড়ি আলাদা। **নিয়ম: জমা রাখুন UTC-তে, দেখান ব্যবহারকারীর টাইমজোনে।** Windows-এ `ZoneInfo` কাজ না করলে `pip install tzdata`।

### ৪. এখনকার সময়

```python [চালাবেন না]
from datetime import datetime, timezone

print(datetime.now())                 # টাইমজোন ছাড়া, সাবধান
print(datetime.now(timezone.utc))     # টাইমজোনসহ, এটি নিন
```

`datetime.utcnow()` পুরনো ও বাতিলের পথে, কারণ সে টাইমজোন লেখে না।

## বলুন তো, আউটপুট কী?

```python
aware = datetime(2026, 1, 1, tzinfo=ZoneInfo("UTC"))
naive = datetime(2026, 1, 1)
try:
    print(aware - naive)
except TypeError as error:
    print(error)
```

::: details উত্তর দেখুন
```text [আউটপুট]
can't subtract offset-naive and offset-aware datetimes
```
একটির টাইমজোন জানা (**aware**), অন্যটির নয় (**naive**)। Python অনুমান করতে রাজি নয়, আর সেটাই ভালো।
:::

## সাধারণ ভুল

**১. দিন আর মাস উল্টে যাওয়া।** `03/04/2026` মার্চ না এপ্রিল? ফাইলে ও API-তে সবসময় ISO: `2026-04-03`। সাজালেও ঠিক ক্রমে আসে।

**২. "এক মাস পরে" মানে `timedelta(days=30)` ভাবা।** মাসের দৈর্ঘ্য সমান নয়। `python-dateutil`-এর `relativedelta(months=1)` নিন।

**৩. কোড কত সময় নিল তা `datetime.now()` দিয়ে মাপা।** ঘড়ি মাঝখানে বদলাতে পারে। `time.perf_counter()` নিন।

**৪. বয়স = দিন ÷ ৩৬৫।** Leap year-এর জন্য জন্মদিনের আশেপাশে ভুল হয়। নিচের কাজে ঠিকটি দেখুন।

## পাঁচ লাইনে সারাংশ

1. `date` শুধু তারিখ, `datetime` সময়সহ, `timedelta` ব্যবধান।
2. `strptime` পড়ে, `strftime` সাজায়।
3. আদান-প্রদানে ISO format।
4. জমা UTC-তে, দেখানো স্থানীয় সময়ে।
5. Naive আর aware মেশাবেন না।

## নিজেকে যাচাই করুন

**১. দুটি `datetime`-এর পার্থক্য ঘণ্টায় চাইলে?**

::: details উত্তর
`(end - start).total_seconds() / 3600`। `.seconds` নিলে পুরো দিনগুলো বাদ পড়ে যায়।
:::

**২. জন্মদিন রাখতে `date` না `datetime`?**

::: details উত্তর
`date`। সময় বা টাইমজোন যোগ করলে অন্য দেশে তারিখ একদিন সরে যেতে পারে।
:::

## হাতে-কলমে

সঠিক বয়স বের করার ফাংশন লিখুন। এ বছরের জন্মদিন এখনো না এলে এক বছর কম।

::: details সমাধান
```python
def age(born, today):
    not_yet = (today.month, today.day) < (born.month, born.day)
    return today.year - born.year - not_yet

print(age(date(2000, 12, 26), date(2026, 12, 25)))
print(age(date(2000, 12, 25), date(2026, 12, 25)))
```

```text [আউটপুট]
25
26
```
টাপল তুলনা আগে মাস, তারপর দিন মেলায়। `True` গণনায় ১।
:::

## রিভিশন

- মুহূর্ত আর ব্যবধান: কোনটির সাথে কোনটি যোগ হয়?
- মিটিংয়ের গল্পে কী রাখা উচিত ছিল?
- strptime আর strftime মনে রাখার উপায়?
