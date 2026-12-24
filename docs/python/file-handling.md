# ১৭. ফাইল পড়া ও লেখা

> **এই অধ্যায় শেষে পারবেন:** তথ্য ফাইলে জমা রাখতে, আবার ফিরিয়ে আনতে, CSV ও JSON সহ।
>
> **আগে জানা দরকার:** [স্ট্রিং](./strings), [ডিকশনারি](./dictionaries)

## গল্প দিয়ে শুরু

আপনার খরচের খাতা প্রোগ্রামে সারাদিনের হিসাব তুললেন। প্রোগ্রাম বন্ধ করলেন। পরদিন খুলে দেখেন সব খালি! ভ্যারিয়েবল থাকে RAM-এ, আর প্রোগ্রাম শেষ হলে RAM খালি। টিকিয়ে রাখতে হলে ফাইলে লিখতে হবে।

## সহজ করে ভাবুন: লাইব্রেরির বই

বই নিন (**open**), পড়ুন বা লিখুন, ফেরত দিন (**close**)। ফেরত না দিলে অন্যরা পায় না, আর লেখা কিছু অংশ হাতেই থেকে যেতে পারে। `with` হলো এমন লাইব্রেরিয়ান যিনি আপনি ভুললেও বই ফেরত নিয়ে নেন, মাঝপথে গোলমাল হলেও।

## কোডে দেখি

### ১. লেখা ও পড়া

```python
with open("notes.txt", "w", encoding="utf-8") as file:
    file.write("চা ১০\n")
    file.write("কেক ৫০\n")

with open("notes.txt", encoding="utf-8") as file:
    for line in file:
        print(line.strip())
```

```text [আউটপুট]
চা ১০
কেক ৫০
```

`write` নিজে থেকে নতুন লাইন দেয় না, তাই `\n`। পড়ার সময় প্রতি লাইনের শেষে সেই `\n` থাকে, তাই `strip()`।

**`encoding="utf-8"` সবসময় দিন।** না দিলে Windows-এ বাংলা লেখা ভেঙে যেতে পারে।

### ২. মোড

| মোড | কাজ | ফাইল আগে থাকলে |
| --- | --- | --- |
| `"r"` | পড়া (ডিফল্ট) | পড়ে; না থাকলে error |
| `"w"` | লেখা | ⚠️ **সব মুছে** নতুন শুরু |
| `"a"` | শেষে যোগ | আগেরটা থাকে |
| `"x"` | নতুন বানানো | error দেয়, তাই নিরাপদ |
| `"rb"`, `"wb"` | ছবি, অডিওর মতো ফাইল | লেখা নয়, bytes |

### ৩. সহজ পথ: pathlib

```python
from pathlib import Path

folder = Path("data")
folder.mkdir(exist_ok=True)
path = folder / "hello.txt"

path.write_text("হ্যালো", encoding="utf-8")
print(path.read_text(encoding="utf-8"))
print(path.exists(), path.suffix, path.stem)
print([p.name for p in folder.glob("*.txt")])
```

```text [আউটপুট]
হ্যালো
True .txt hello
['hello.txt']
```

`/` দিয়ে path জোড়া লাগে, আর Windows ও Linux দুই জায়গাতেই ঠিক চলে। ছোট ফাইলে `read_text` যথেষ্ট, বড় ফাইলে লাইন ধরে `for`।

### ৪. JSON: Python-এর গঠন হুবহু রাখা

```python
import json

user = {"name": "রিনা", "orders": [250, 400]}

with open("user.json", "w", encoding="utf-8") as file:
    json.dump(user, file, ensure_ascii=False, indent=2)

with open("user.json", encoding="utf-8") as file:
    loaded = json.load(file)

print(loaded["orders"][1], loaded == user)
```

```text [আউটপুট]
400 True
```

`ensure_ascii=False` না দিলে ফাইলে বাংলা থাকবে `\u09b0...` চেহারায়। ঠিকই পড়া যায়, তবে মানুষ পড়তে পারে না।

### ৫. CSV: Excel-এর বন্ধু

```python
import csv

rows = [{"item": "চা, দুধ", "price": 15}, {"item": "কেক", "price": 50}]

with open("menu.csv", "w", encoding="utf-8", newline="") as file:
    writer = csv.DictWriter(file, fieldnames=["item", "price"])
    writer.writeheader()
    writer.writerows(rows)

with open("menu.csv", encoding="utf-8", newline="") as file:
    for row in csv.DictReader(file):
        print(row["item"], int(row["price"]) * 2)
```

```text [আউটপুট]
চা, দুধ 30
কেক 100
```

"চা, দুধ"-এর ভেতরে কমা আছে, তবু ঠিক পড়েছে। `line.split(",")` লিখলে এখানেই ভুল হতো। আর খেয়াল করুন: CSV থেকে সব আসে `str` হয়ে, তাই `int()`।

## বলুন তো, আউটপুট কী?

```python
with open("log.txt", "w") as f:
    f.write("one")
with open("log.txt", "w") as f:
    f.write("two")
with open("log.txt", "a") as f:
    f.write("three")
print(open("log.txt").read())
```

::: details উত্তর দেখুন
```text [আউটপুট]
twothree
```
দ্বিতীয় `"w"` খোলার সাথে সাথেই "one" মুছে গেছে। `"a"` শেষে যোগ করেছে, কিন্তু নতুন লাইন আপনাকেই দিতে হতো।
:::

## সাধারণ ভুল

**১. যোগ করতে গিয়ে `"w"`।** পুরনো সব তথ্য শেষ, ফেরত আসে না।

**২. ভুল ফোল্ডার থেকে খোঁজা।** `"notes.txt"` খোঁজা হয় **যে ফোল্ডার থেকে প্রোগ্রাম চালিয়েছেন** সেখানে, কোডের ফোল্ডারে নয়। নিশ্চিত হতে: `Path(__file__).parent / "notes.txt"`।

**৩. দুবার পড়া।** `file.read()` দ্বিতীয়বার খালি স্ট্রিং দেয়, কারণ পড়ার আঙুল শেষে পৌঁছে গেছে। আবার পড়তে `file.seek(0)`।

**৪. অচেনা `pickle` ফাইল খোলা।** `pickle.load` ফাইলের ভেতরের কোড চালাতে পারে। অন্যের ডেটার জন্য JSON।

## পাঁচ লাইনে সারাংশ

1. সবসময় `with open(..., encoding="utf-8")`।
2. `"w"` মুছে লেখে, `"a"` শেষে যোগ করে।
3. Path-এর কাজে `pathlib`।
4. গঠনসহ রাখতে JSON, টেবিলে CSV।
5. বড় ফাইল লাইন ধরে পড়ুন।

## নিজেকে যাচাই করুন

**১. `with` না দিয়ে `open` করলে কী ঝুঁকি?**

::: details উত্তর
মাঝখানে error হলে `close()` আর চলে না: লেখা অসম্পূর্ণ থাকতে পারে, আর Windows-এ অন্য প্রোগ্রাম ফাইলটি মুছতে বা সরাতে পারে না।
:::

**২. JSON-এ টাপল রাখলে ফেরত পাবেন কী?**

::: details উত্তর
লিস্ট। JSON-এ টাপল বলে কিছু নেই। একইভাবে সংখ্যার চাবি ফেরত আসে `str` হয়ে।
:::

## হাতে-কলমে

একটি `add_expense(category, amount)` ও `load_expenses()` লিখুন যা `expenses.json`-এ খরচ জমা রাখে। ফাইল না থাকলে খালি লিস্ট দিয়ে শুরু করবে।

::: details সমাধান
```python
import json
from pathlib import Path

STORE = Path("expenses.json")

def load_expenses():
    if not STORE.exists():
        return []
    return json.loads(STORE.read_text(encoding="utf-8"))

def add_expense(category, amount):
    expenses = load_expenses()
    expenses.append({"category": category, "amount": amount})
    STORE.write_text(json.dumps(expenses, ensure_ascii=False), encoding="utf-8")

add_expense("বই", 400)
add_expense("চা", 10)
print(sum(e["amount"] for e in load_expenses()))
```

```text [আউটপুট]
410
```
:::

## রিভিশন

- `with` কোন দুটি পরিস্থিতিতে ফাইল বন্ধ করে?
- `"w"`, `"a"`, `"x"` এর পার্থক্য?
- CSV-তে `split(",")` কেন যথেষ্ট নয়?
