# ৪৯. Standard Library: সাথে আসা টুল

> **এই অধ্যায় শেষে পারবেন:** সংখ্যা, লেখা, XML, email, zip আর সেটিংসের কাজ কিছু ইনস্টল না করেই করতে, আর কোন টুল কোথায় আছে তা খুঁজে নিতে।
>
> **আগে জানা দরকার:** [Module ও Package](./modules-packages), [File, JSON ও CSV](./file-handling)

## গল্প দিয়ে শুরু

একজন শিক্ষানবিশ গড় বের করতে একটি লাইব্রেরি, OTP বানাতে আরেকটি, zip করতে তৃতীয়টি ইনস্টল করলেন। ছয় মাস পর একটির লেখক প্রজেক্ট ছেড়ে দিলেন, আর অ্যাপ আটকে গেল। অথচ তিনটিই Python-এর **সাথে আসে**, কয়েক দশক ধরে পরীক্ষিত।

## সহজ করে ভাবুন: ফ্ল্যাটের সাথে পাওয়া জিনিস

নতুন ফ্ল্যাটে উঠে আগে দেখেন কী কী দেওয়া আছে: চুলা, আলমারি, ফ্যান। তারপর বাজারে যান। Python-এর কথাও তাই, নিজেরা বলেন **"batteries included"**। সব মুখস্থ করতে হবে না, শুধু জানুন **কী কী আছে**।

বড় টুলগুলোর আলাদা অধ্যায় আছে, এখানে বাকি দরকারিগুলো।

## কোডে দেখি

### ১. এলোমেলো: random আর secrets

```python
import random
import secrets

rng = random.Random(7)          # একই বীজ, একই ফল; test-এ কাজের
names = ["রিনা", "করিম", "মিতা", "রফিক"]
print(rng.randint(1, 6) in range(1, 7), len(rng.sample(names, k=2)))

otp = f"{secrets.randbelow(1_000_000):06d}"
print(len(otp), len(secrets.token_hex(16)))
```

```text [আউটপুট]
True 2
6 32
```

`random` খেলা আর নমুনার জন্য; ফল অনুমান করা সম্ভব। OTP, password, token **সবসময়** `secrets` দিয়ে।

### ২. ছোট হিসাব: statistics

```python
import statistics

times = [12, 15, 11, 14, 95]
print(statistics.mean(times), statistics.median(times))
print(statistics.multimode(["চা", "কফি", "চা"]), round(statistics.stdev([2, 4, 4, 6]), 2))
```

```text [আউটপুট]
29.4 14
['চা'] 1.63
```

একটি অদ্ভুত মান (৯৫) গড়কে টেনে নিয়েছে, median ঠিক আছে। বড় ডেটায় [NumPy ও Pandas](./data-processing)।

### ৩. লেখা সাজানো: textwrap, string, pprint

```python
import textwrap
from pprint import pprint
from string import Template

print(textwrap.shorten("Python comes with many useful tools inside", width=28, placeholder="..."))
print(textwrap.fill("Order shipped and will arrive on Sunday", width=22, initial_indent="- ", subsequent_indent="  "))
print(Template("প্রিয় $name, বাকি $due টাকা").substitute(name="রিনা", due=250))
pprint({"user": "rina", "orders": [{"id": 1, "total": 250}, {"id": 2, "total": 400}]}, width=50)
```

```text [আউটপুট]
Python comes with many...
- Order shipped and
  will arrive on
  Sunday
প্রিয় রিনা, বাকি 250 টাকা
{'orders': [{'id': 1, 'total': 250},
            {'id': 2, 'total': 400}],
 'user': 'rina'}
```

`Template` কাজে লাগে যখন বার্তার ছাঁচটি **ব্যবহারকারী** লেখেন। f-string-এর মতো কোড চালানোর সুযোগ এতে নেই।

### ৪. সেটিংস: tomllib ও configparser

```python
import configparser
import tomllib

settings = tomllib.loads("""
[server]
port = 8000
hosts = ["a.com", "b.com"]
""")
print(settings["server"]["port"] + 1, settings["server"]["hosts"])

old_style = configparser.ConfigParser()
old_style.read_string("[server]\nport = 8000\n")
print(old_style.getint("server", "port"), type(old_style["server"]["port"]).__name__)
```

```text [আউটপুট]
8001 ['a.com', 'b.com']
8000 str
```

TOML-এ টাইপ থাকে, পুরোনো `.ini`-তে সবই লেখা। ফাইল থেকে পড়তে `tomllib.load(file)`, ফাইলটি খুলুন `"rb"` দিয়ে। `tomllib` শুধু পড়ে, লেখে না।

### ৫. XML পড়া ও লেখা

ব্যাংক, সরকারি সেবা, RSS আর Excel-এর ভেতরেও XML:

```python
import xml.etree.ElementTree as ET

feed = """<shop>
  <item id="1"><name>চা</name><price>15</price></item>
  <item id="2"><name>কেক</name><price>50</price></item>
</shop>"""

root = ET.fromstring(feed)
for item in root.findall("item"):
    print(item.get("id"), item.findtext("name"), int(item.findtext("price")) * 2)

new = ET.SubElement(root, "item", id="3")
ET.SubElement(new, "name").text = "ডিম & রুটি"
print(ET.tostring(new, encoding="unicode"))
```

```text [আউটপুট]
1 চা 30
2 কেক 100
<item id="3"><name>ডিম &amp; রুটি</name></item>
```

`&` নিজে থেকেই `&amp;` হয়েছে, তাই হাতে জোড়া লাগিয়ে XML বানাবেন না। অচেনা উৎসের XML-এ `defusedxml` লাইব্রেরি নিন; কিছু ফাইল ইচ্ছে করে মেমরি ভরিয়ে দিতে পারে।

### ৬. Email বানানো ও পাঠানো

```python
from email.message import EmailMessage

message = EmailMessage()
message["Subject"] = "জুলাইয়ের রিপোর্ট"
message["From"] = "report@example.com"
message["To"] = "boss@example.com"
message.set_content("রিপোর্ট সাথে দেওয়া আছে।")
message.add_attachment(b"item,total\ntea,15\n", maintype="text", subtype="csv", filename="report.csv")

print(message["Subject"], "|", [part.get_filename() for part in message.iter_attachments()])
```

```text [আউটপুট]
জুলাইয়ের রিপোর্ট | ['report.csv']
```

পাঠাতে লাগে আপনার email সেবার ঠিকানা:

```python [চালাবেন না]
import os
import smtplib

with smtplib.SMTP("smtp.example.com", 587, timeout=20) as server:
    server.starttls()
    server.login("report@example.com", os.environ["MAIL_PASSWORD"])
    server.send_message(message)
```

Gmail-এ সাধারণ password চলে না, **App Password** বানাতে হয়। আর password কোডে নয়, environment variable-এ ([কেন](./security))।

### ৭. ছোট করে রাখা: zipfile ও gzip

```python
import gzip
import zipfile
from pathlib import Path

Path("a.txt").write_text("hello " * 1000)

with zipfile.ZipFile("pack.zip", "w", zipfile.ZIP_DEFLATED) as pack:
    pack.write("a.txt", arcname="docs/a.txt")
    pack.writestr("readme.txt", "শুরু এখানে")

with zipfile.ZipFile("pack.zip") as pack:
    print(pack.namelist(), pack.read("docs/a.txt")[:5])

print(Path("pack.zip").stat().st_size < Path("a.txt").stat().st_size)

with gzip.open("log.gz", "wt", encoding="utf-8") as file:
    file.write("অনেক log\n")
print(gzip.open("log.gz", "rt", encoding="utf-8").read().strip())
```

```text [আউটপুট]
['docs/a.txt', 'readme.txt'] b'hello'
True
অনেক log
```

`zipfile` অনেক ফাইল এক প্যাকেটে, `gzip` একটি ফাইল ছোট করে।

### ৮. একই টাইপের লাখো সংখ্যা: array

```python
import sys
from array import array

numbers = list(range(1000, 2000))
packed = array("i", numbers)
print(sys.getsizeof(packed) < sys.getsizeof(numbers), packed[0], sum(packed) == sum(numbers))
```

```text [আউটপুট]
True 1000 True
```

`"i"` মানে সবাই পূর্ণ সংখ্যা, তাই ঘরগুলো ছোট ও পাশাপাশি। হিসাবও করতে হলে NumPy-ই ভালো।

### ৯. দেশের নিয়মে লেখা: locale

বাংলাদেশে `1234567` লেখা হয় `12,34,567`। `locale` module OS-এর নিয়ম ধরে সাজায়, কিন্তু সেটি নির্ভর করে কম্পিউটারে কোন ভাষা বসানো আছে তার উপর। তাই ছোট কাজে নিজের ফাংশনই নিশ্চিন্ত:

```python
def bd_commas(number):
    head, tail = str(number)[:-3], str(number)[-3:]
    groups = []
    while head:
        groups.insert(0, head[-2:])
        head = head[:-2]
    return ",".join([*groups, tail])

digits = str.maketrans("0123456789", "০১২৩৪৫৬৭৮৯")
print(bd_commas(1234567), bd_commas(950), bd_commas(1234567).translate(digits))
```

```text [আউটপুট]
12,34,567 950 ১২,৩৪,৫৬৭
```

### কোথায় কী আছে

| কাজ | Module |
| --- | --- |
| Link ভাঙা ও জোড়া | `urllib.parse` |
| অনন্য আইডি | `uuid` |
| দুটি লেখার পার্থক্য | `difflib` |
| অস্থায়ী ফাইল | `tempfile` |
| ছোট ওয়েব সার্ভার | `python -m http.server` |
| ক্যালেন্ডার | `calendar` |
| কম্পিউটারের তথ্য | `platform` |
| ভাষা অনুযায়ী অনুবাদ | `gettext` |
| হিসাবের ফাংশন | `math` |

পুরো তালিকা: [docs.python.org/3/library](https://docs.python.org/3/library/)।

## বলুন তো, আউটপুট কী?

```python
first = random.Random(1).random()
second = random.Random(1).random()
print(first == second)
```

::: details উত্তর দেখুন
```text [আউটপুট]
True
```
একই বীজ (seed), একই ফল। `random` আসলে একটি সূত্র, সত্যিকারের এলোমেলো নয়। এ কারণেই এটি দিয়ে password বানানো বিপজ্জনক।
:::

## সাধারণ ভুল

**১. নিজের ফাইলের নাম `random.py`, `email.py` বা `statistics.py`।** `import random` তখন আপনার ফাইলটিই আনে।

**২. অচেনা zip-এর উপর ভরসা।** ছোট একটি zip খুলে শত GB হতে পারে। `ZipInfo.file_size` যোগ করে আগে দেখে নিন।

**৩. Regex দিয়ে XML বা HTML পড়া।** একটি বাড়তি ফাঁকা জায়গাতেই ভেঙে যায়।

**৪. শুরুতেই বাইরের লাইব্রেরি খোঁজা।** আগে standard library দেখুন। তবে জেদও নয়: HTTP-তে `requests` সত্যিই আরামের।

## পাঁচ লাইনে সারাংশ

1. আগে দেখুন সাথে কী আছে, তারপর ইনস্টল।
2. গোপন কিছুতে `secrets`, খেলায় `random`।
3. সেটিংস `tomllib`, XML-এ `ElementTree`।
4. Email বানাতে `EmailMessage`, পাঠাতে `smtplib`।
5. অদ্ভুত মান থাকলে গড় নয়, median।

## নিজেকে যাচাই করুন

**১. Password reset-এর token কোনটি দিয়ে?**

::: details উত্তর
`secrets.token_urlsafe()`। Link-এ বসানোর মতো অক্ষরই থাকে, আর অনুমান করা কার্যত অসম্ভব।
:::

**২. ব্যবহারকারীর লেখা ছাঁচে `str.format` না `Template`?**

::: details উত্তর
`Template`। `format`-এ `{user.__class__}` লিখে ভেতরের তথ্যে পৌঁছানো যায়।
:::

## হাতে-কলমে

একটি ফোল্ডারের সব `.log` ফাইল একটি zip-এ ভরুন, আর কত ভাগ জায়গা বাঁচল দেখান।

::: details সমাধান
```python
def pack_logs(folder, target):
    before = 0
    with zipfile.ZipFile(target, "w", zipfile.ZIP_DEFLATED) as pack:
        for path in sorted(Path(folder).glob("*.log")):
            before += path.stat().st_size
            pack.write(path, arcname=path.name)
    if before == 0:
        return 0
    return round(100 * (1 - Path(target).stat().st_size / before))

Path("logs").mkdir()
for day in (1, 2):
    Path(f"logs/day{day}.log").write_text("GET /home 200\n" * 5000)
print(pack_logs("logs", "logs.zip") > 90)
```

```text [আউটপুট]
True
```
একই লাইন বারবার থাকে বলে log খুব ভালো ছোট হয়।
:::

## রিভিশন

- `random` আর `secrets`-এর সীমা কোথায়?
- গড় কখন ভুল ছবি দেখায়?
- নতুন লাইব্রেরি বসানোর আগে কোথায় খুঁজবেন?
