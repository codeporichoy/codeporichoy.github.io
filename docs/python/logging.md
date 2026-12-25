# ৩৫. Logging: কী ঘটছে লিখে রাখা

> **এই অধ্যায় শেষে পারবেন:** চলমান প্রোগ্রাম ভেতরে কী করছে তা পরে দেখার মতো করে লিখে রাখতে।
>
> **আগে জানা দরকার:** [Exception](./exceptions), [মডিউল ও প্যাকেজ](./modules-packages)

## গল্প দিয়ে শুরু

রাত ৩টায় সার্ভারে পেমেন্ট ব্যর্থ হলো। সকালে আপনি এলেন। কোন অর্ডার? কেন? কতবার? কিছুই জানা নেই। কোডে `print` ছিল, কিন্তু সেই terminal অনেক আগেই বন্ধ।

## সহজ করে ভাবুন: বিমানের ব্ল্যাক বক্স

ব্ল্যাক বক্স সবসময় লেখে, সময়সহ। সাধারণ দিনে কেউ দেখে না, দুর্ঘটনার দিনে ওটাই একমাত্র সাক্ষী।

| স্তর | কখন | বিমানের ভাষায় |
| --- | --- | --- |
| `DEBUG` | খুঁটিনাটি, খোঁজার সময় | প্রতিটি যন্ত্রের কাঁটা |
| `INFO` | স্বাভাবিক বড় ঘটনা | উড্ডয়ন হলো |
| `WARNING` | অস্বাভাবিক, তবু চলছে | জ্বালানি কম |
| `ERROR` | একটি কাজ ব্যর্থ | একটি ইঞ্জিন বন্ধ |
| `CRITICAL` | পুরো প্রোগ্রাম বিপদে | জরুরি অবতরণ |

## কোডে দেখি

### ১. শুরু

```python
import logging
import sys

logging.basicConfig(
    level=logging.INFO,
    format="%(levelname)s %(name)s: %(message)s",
    stream=sys.stdout,
    force=True,
)
logger = logging.getLogger("shop")

logger.debug("কার্টে ৩টি আইটেম")
logger.info("অর্ডার %s তৈরি", 101)
logger.warning("স্টক কম: %s", "চা")
```

```text [আউটপুট]
INFO shop: অর্ডার 101 তৈরি
WARNING shop: স্টক কম: চা
```

`level=INFO`, তাই `DEBUG` দেখা যায়নি। খোঁজার দিনে শুধু level বদলাবেন, কোড নয়। `print`-এর সাথে এটাই বড় পার্থক্য। (`stream` আর `force` এখানে উদাহরণের জন্য; সাধারণত log যায় stderr-এ।)

বাস্তবে সময়ও রাখুন: `format="%(asctime)s %(levelname)s %(name)s: %(message)s"`।

### ২. প্রতি মডিউলে নিজের logger

```python [চালাবেন না]
import logging

logger = logging.getLogger(__name__)
```

`store/payment.py`-তে নাম হয় `store.payment`, তাই log দেখেই ফাইল চেনা যায়। **সাজানো (`basicConfig`) হবে একবার, `main.py`-তে।** বাকি সবাই শুধু লেখে।

### ৩. Error পুরো বিবরণসহ

```python
def charge(order_id, amount):
    try:
        return 100 / amount
    except ZeroDivisionError:
        logger.error("পেমেন্ট ব্যর্থ, অর্ডার %s", order_id)
        return None

charge(102, 0)
```

```text [আউটপুট]
ERROR shop: পেমেন্ট ব্যর্থ, অর্ডার 102
```

পুরো traceback-ও চাইলে `logger.error`-এর জায়গায় `logger.exception(...)` লিখুন (শুধু `except`-এর ভেতরে)। সাধারণত সেটিই চাইবেন।

### ৪. ফাইলে, আর ফাইল যেন ডিস্ক না ভরে

```python
from logging.handlers import RotatingFileHandler

handler = RotatingFileHandler("shop.log", maxBytes=1_000_000, backupCount=3, encoding="utf-8")
handler.setLevel(logging.ERROR)
handler.setFormatter(logging.Formatter("%(levelname)s %(message)s"))
logger.addHandler(handler)

logger.info("শুধু স্ক্রিনে")
logger.error("দুই জায়গাতেই")
print(open("shop.log", encoding="utf-8").read())
```

```text [আউটপুট]
INFO shop: শুধু স্ক্রিনে
ERROR shop: দুই জায়গাতেই
ERROR দুই জায়গাতেই
```

**Handler** ঠিক করে কোথায় যাবে, **formatter** ঠিক করে কেমন দেখাবে। `RotatingFileHandler` ১ MB হলে নতুন ফাইল শুরু করে, পুরনো ৩টি রাখে।

```mermaid
flowchart LR
    L["logger.error(...)"] --> H1["Handler: স্ক্রিন"]
    L --> H2["Handler: ফাইল<br/>শুধু ERROR+"]
```

## বলুন তো, কোন স্তর?

১. ব্যবহারকারী ভুল পাসওয়ার্ড দিল।
২. ডেটাবেসে ঢোকা যাচ্ছে না, পুরো সাইট বন্ধ।
৩. API ধীর ছিল, দ্বিতীয় চেষ্টায় পেরেছে।

::: details উত্তর দেখুন
১. `INFO`: স্বাভাবিক ঘটনা, আপনার প্রোগ্রামের ভুল নয়। (অল্প সময়ে বারবার হলে `WARNING`।)
২. `CRITICAL`।
৩. `WARNING`: কাজ হয়েছে, তবে নজর দরকার।
:::

## সাধারণ ভুল

**১. গোপন তথ্য লেখা।** পাসওয়ার্ড, token, কার্ড নম্বর কখনো নয়। Log অনেকেই পড়ে, অনেকদিন থাকে।

**২. Log-এ f-string।** `logger.debug(f"{big}")` স্তর বন্ধ থাকলেও লেখাটি বানায়। `logger.debug("%s", big)` শুধু দরকার হলে বানায়, আর একই ধরনের বার্তা দলবদ্ধ করাও সহজ।

**৩. "Error হয়েছে" লেখা।** কোন অর্ডার, কোন ধাপ? রাত ৩টার নিজের কথা ভেবে লিখুন।

**৪. একই error প্রতি স্তরে log করা।** একবার log করুন, যেখানে সামলাচ্ছেন সেখানে।

## পাঁচ লাইনে সারাংশ

1. `print` এখনকার জন্য, log পরের জন্য।
2. `getLogger(__name__)`, সাজানো একবার main-এ।
3. পাঁচ স্তর, level দিয়ে ছাঁকা।
4. `except`-এ `logger.exception`।
5. পরিচয় (id) লিখুন, গোপন তথ্য নয়।

## নিজেকে যাচাই করুন

**১. কমান্ড লাইন টুলের মূল ফলাফল, print না log?**

::: details উত্তর
`print` (stdout), ওটাই তো ব্যবহারকারী চেয়েছেন। অগ্রগতি ও সমস্যা log-এ (stderr)।
:::

**২. লাইব্রেরি লিখছেন। `basicConfig` ডাকবেন?**

::: details উত্তর
না। কোথায় কীভাবে log যাবে, তা ঠিক করবে যে লাইব্রেরিটি ব্যবহার করছে।
:::

## হাতে-কলমে

[Part 3-এর](./part-3-review) লগ বিশ্লেষকে logging বসান: শুরু ও শেষ `INFO`, বাদ পড়া লাইন `WARNING` লাইন নম্বরসহ। `--verbose` দিলে `DEBUG`।

## রিভিশন

- ব্ল্যাক বক্সের গল্পে `print` কোথায় হারে?
- Handler আর formatter-এর কাজ?
- তিনটি জিনিস বলুন যা log-এ যাবে না।
