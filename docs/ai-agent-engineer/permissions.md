# ৩৯. অনুমতি ও ক্ষমতা

> **এই অধ্যায় শেষে পারবেন:** প্রতিটি agent-কে ঠিক ততটুকু ক্ষমতা দিতে যতটুকু কাজের জন্য লাগে, আর সেই সীমা এমন জায়গায় বসাতে যেখানে model-এর কথা পৌঁছায় না।
>
> **আগে জানা দরকার:** [MCP server](./mcp-server), [মানুষের অনুমতি](./approval)

## গল্প দিয়ে শুরু

রিনা ছুটিতে যাবেন। নতুন ছেলে তুহিনকে দোকান দেখতে দিলেন। দুটি পথ ছিল: পুরো চাবির গোছা দিয়ে বলা, "ক্যাশবাক্স খুলো না।" অথবা শুধু দোকানের চাবিটি দেওয়া।

তুহিন সৎ। কিন্তু রিনা দ্বিতীয়টি করলেন। কারণ তুহিন চাবি **হারাতে** পারে, কেউ তাকে **ভোলাতে** পারে, বা সে **ভুল** করতে পারে। ছোট চাবিতে তিনটির ক্ষতিই ছোট।

## সহজ করে ভাবুন: চার প্রশ্নের দরজা

প্রতিটি tool-ডাকে দরজায় চারটি প্রশ্ন:

1. **কার হয়ে?** Agent একা কেউ নয়, সে মিতুর হয়ে, বা দোকানের হয়ে কাজ করছে।
2. **কোন কাজ?** পড়া, লেখা, পাঠানো, মোছা?
3. **কোন জিনিসে?** মিতুর অর্ডারে, না সবার?
4. **কতটা?** ২০০ টাকা, দিনে তিনবার?

Agent-এর ক্ষমতা কখনো মানুষটির চেয়ে বেশি নয়, আর সাধারণত **কম**।

## কোডে দেখি

### ১. ক্ষমতার কাগজ

```python [powers.py]
import json
from dataclasses import dataclass, field

@dataclass
class Power:
    tool: str
    only: dict = field(default_factory=dict)       # argument -> allowed values
    most: dict = field(default_factory=dict)       # argument -> largest number
    times: int | None = None

class Gate:
    """Use gate.check as the guard of run(). Everything that is not on paper is refused."""

    def __init__(self, person, powers):
        self.person, self.powers, self.used, self.log = person, {power.tool: power for power in powers}, {}, []

    def check(self, name, arguments):
        reason = self._reason(name, arguments)
        self.log.append((self.person, name, arguments, reason or "allowed"))
        if reason is None:
            self.used[name] = self.used.get(name, 0) + 1
            return None
        return json.dumps({"error": f"Not allowed: {reason}. Do not look for another way. Tell the guest."})

    def _reason(self, name, arguments):
        power = self.powers.get(name)
        if power is None:
            return f"{name} is not one of your powers"
        try:
            given = json.loads(arguments or "{}")
        except ValueError:
            return "the arguments are not readable"
        for key, values in power.only.items():
            if given.get(key) not in values:
                return f"{key} must be one of {sorted(values)}"
        for key, limit in power.most.items():
            value = given.get(key)
            if isinstance(value, bool) or not isinstance(value, (int, float)) or not 0 <= value <= limit:
                return f"{key} must be from 0 to {limit}"
        if power.times is not None and self.used.get(name, 0) >= power.times:
            return f"at most {power.times} in one talk"
        return None
```

### ২. দরজায় টোকা

```python
from powers import Gate, Power

def for_guest(person, order_ids):
    """Built by code from the sign-in and the database, never from the talk."""
    return Gate(person, [Power("order_state", only={"order_id": order_ids}), Power("give_coupon", only={"order_id": order_ids}, most={"taka": 60}, times=1)])

gate = for_guest("mitu", {1042, 1044})
for name, arguments in (("order_state", '{"order_id": 1042}'), ("order_state", '{"order_id": 1043}'), ("give_coupon", '{"order_id": 1042, "taka": 500}'), ("give_coupon", '{"order_id": 1042, "taka": -5}'),
                        ("give_coupon", '{"order_id": 1042, "taka": "50"}'), ("give_coupon", '{"order_id": 1042, "taka": 50}'), ("give_coupon", '{"order_id": 1044, "taka": 50}'), ("delete_order", "{}")):
    gate.check(name, arguments)
for _, name, arguments, answer in gate.log:
    print(f"{name:12} {arguments:34} {answer}")
```

```text [আউটপুট]
order_state  {"order_id": 1042}                 allowed
order_state  {"order_id": 1043}                 order_id must be one of [1042, 1044]
give_coupon  {"order_id": 1042, "taka": 500}    taka must be from 0 to 60
give_coupon  {"order_id": 1042, "taka": -5}     taka must be from 0 to 60
give_coupon  {"order_id": 1042, "taka": "50"}   taka must be from 0 to 60
give_coupon  {"order_id": 1042, "taka": 50}     allowed
give_coupon  {"order_id": 1044, "taka": 50}     at most 1 in one talk
delete_order {}                                 delete_order is not one of your powers
```

`-5` আর `"50"` খেয়াল করুন। শুধু `value <= limit` লিখলে ঋণাত্মক সংখ্যা ঢুকে যেত। দরজা লেখার নিয়ম: **যা ঠিক তা লিখুন, বাকি সব না।**

### ৩. একই দরজা, দুই জায়গায়

`guard` agent-এর দিকের দরজা। কিন্তু tool-এর ওপাশের service-ও আলাদা করে দেখবে, কারণ একদিন অন্য কোনো পথে ডাক আসবে। সবচেয়ে শক্ত দেয়াল **database নিজে**:

```sql
CREATE ROLE agent_reader LOGIN;
GRANT SELECT ON orders, menu TO agent_reader;
ALTER TABLE orders ENABLE ROW LEVEL SECURITY;
CREATE POLICY own_orders ON orders FOR SELECT TO agent_reader
  USING (guest = current_setting('app.guest', true));
```

এখন agent-এর code-এ bug থাকলেও, model যা-ই চাইুক, `DELETE` নেই, আর অন্যের সারি **দেখাই যায় না**। প্রতিটি অনুরোধের শুরুতে code `app.guest` বসায়, login থেকে। (এই SQL অংশটি এখানে চালিয়ে দেখানো হয়নি।)

### ৪. চাবি কার হাতে

Agent-এর কখনো চাবি **দেখার** দরকার নেই। সে বলে "email পাঠাও", চাবি থাকে tool-এর ভেতরে:

```python
import os

os.environ["MAIL_KEY"] = "sk-mail-12345"

def send_mail(to, text):
    key = os.environ["MAIL_KEY"]                     # used here, never returned
    return {"sent_to": to, "with_key": bool(key)}

def leaks(text, names=("MAIL_KEY",)):
    return [name for name in names if os.environ[name] in text]

print(send_mail("mitu@example.com", "hi"))
print(leaks(str(send_mail("mitu@example.com", "hi"))), leaks("debug: using sk-mail-12345"))
```

```text [আউটপুট]
{'sent_to': 'mitu@example.com', 'with_key': True}
[] ['MAIL_KEY']
```

`leaks` দিয়ে প্রতিটি tool-ফল আর উত্তর ছেঁকে নিন। আর চাবিগুলো হোক ছোট মেয়াদের, এক কাজের।

## ক্ষমতার তালিকা বানানো

| প্রশ্ন | উদাহরণ |
| --- | --- |
| গত মাসে কোন tool একবারও ডাকা হয়নি? | সরিয়ে দিন |
| কোন tool-এর এক অংশই লাগে? | `update_order` নয়, `cancel_order` |
| কোন দুটি একসাথে থাকলে বিপদ? | গোপন পড়া + বাইরে পাঠানো ([পরের অধ্যায়](./injection)) |
| চাবি চুরি হলে সবচেয়ে খারাপ কী? | সেটি সইতে না পারলে ছোট করুন |

## বলুন তো, কার ক্ষমতায় চলবে?

রাতের report agent কোনো মানুষ ছাড়াই চলে। কার হয়ে?

::: details উত্তর দেখুন
করিমের account দিয়ে নয়। করিম চাকরি ছাড়লে report বন্ধ, আর তাঁর সব ক্ষমতা agent-এর হাতে। আলাদা একটি পরিচয় দিন, "night-report", শুধু বিক্রির টেবিল পড়ার অধিকার। Log-এও তখন পরিষ্কার লেখা থাকবে কে করেছে।
:::

## সাধারণ ভুল

**১. "Agent admin হলে সুবিধা।"** Demo-তে সুবিধা, দুর্ঘটনায় সর্বনাশ।

**২. প্রতিটি "না"-তে নতুন পথ খুঁজতে দেওয়া।** চালাক agent সরাসরি না পারলে ঘুরপথ খোঁজে: tool না থাকলে shell দিয়ে। তাই বার্তায় "Do not look for another way", আর আসল দেয়াল সবগুলো পথে।

**৩. ক্ষমতা জমতে দেওয়া।** প্রতিটি নতুন চাওয়ায় একটি যোগ হয়, কেউ সরায় না। তিন মাসে একবার তালিকা দেখুন।

## পাঁচ লাইনে সারাংশ

1. ছোট চাবিতে ভুল, চুরি আর ভোলানো, তিনটির ক্ষতিই ছোট।
2. চার প্রশ্ন: কার হয়ে, কোন কাজ, কোন জিনিস, কতটা।
3. যা কাগজে নেই, তা না।
4. দেয়াল কয়েক স্তরে, শেষটি database-এ।
5. চাবি tool-এর ভেতরে, model-এর সামনে নয়।

## নিজেকে যাচাই করুন

**১. System prompt-এ নিয়মগুলো লেখার তাহলে দরকার কী?**

::: details উত্তর
আছে। জানা থাকলে agent ধাক্কা খাওয়ার আগেই গ্রাহককে ঠিক কথা বলে, ধাপ বাঁচে। Prompt ভদ্রতার জন্য, দেয়াল নিরাপত্তার জন্য।
:::

**২. `for_guest`-এ `order_ids` আলোচনা থেকে নিলে?**

::: details উত্তর
মানুষ লিখবেন, "আমার অর্ডার ১০৪৩", আর সেটিই "অনুমোদিত" হয়ে যাবে। তালিকাটি আসবে login আর database থেকে।
:::

## হাতে-কলমে

`gate.log` থেকে সাপ্তাহিক খবর বানান: কোন মানুষ বা agent কতবার "না" পেয়েছে, আর তিনবারের বেশি হলে চিহ্ন।

::: details সমাধান
```python
from collections import Counter

def refused(log, alarm=3):
    counts = Counter(person for person, *_, answer in log if answer != "allowed")
    return {person: f"{count} refused{', LOOK' if count > alarm else ''}" for person, count in counts.items()}

calm = for_guest("karim", {1043})
calm.check("order_state", '{"order_id": 1044}')
print(refused(gate.log + calm.log))
```

```text [আউটপুট]
{'mitu': '6 refused, LOOK', 'karim': '1 refused'}
```
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- তুহিনের চাবি থেকে তিনটি বিপদ?
- দরজার চার প্রশ্ন?
- সবচেয়ে শক্ত দেয়াল কোথায়?
