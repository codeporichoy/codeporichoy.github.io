# ১১. Structured output ও Pydantic

> **এই অধ্যায় শেষে পারবেন:** model-এর উত্তর সব সময় একই গড়নের data হিসেবে পেতে, আর গড়ন ঠিক কিন্তু **অর্থ ভুল** হলে ধরতে।
>
> **আগে জানা দরকার:** [ভালো prompt](./prompting), [Type hint](/python/type-hints)

## গল্প দিয়ে শুরু

মিতু model-কে বললেন JSON দিতে। প্রথম দিন সব ঠিক। দ্বিতীয় দিন উত্তর শুরু হলো "Sure! Here is your JSON:" দিয়ে। তৃতীয় দিন শেষে একটি বাড়তি comma। চতুর্থ দিন `"quantity": "two"`।

প্রতিবার মিতু একটু বেশি জটিল regex লিখলেন। পঞ্চম দিনে করিম বললেন, "গড়নটা **চাইছ** কেন? **বেঁধে দাও**।"

## সহজ করে ভাবুন: সাদা কাগজ, না ফর্ম

ব্যাংকে সাদা কাগজে "নিজের তথ্য লিখুন" বললে একেকজন একেক রকম লিখবেন। ফর্ম দিলে নামের ঘরে নাম, তারিখের ঘরে তারিখ। **JSON Schema** সেই ফর্ম। Model প্রতি ধাপে শুধু সেই token-ই বাছতে পারে, যা ফর্মে ধরে।

## কোডে দেখি

### ১. ফর্ম বানানো

```python
from typing import Literal
from pydantic import BaseModel, Field

class Item(BaseModel):
    name: str
    quantity: int = Field(ge=1, le=50)

class Order(BaseModel):
    items: list[Item]
    deliver_to: str | None = Field(description="Address if the customer gave one, else null")
    mood: Literal["happy", "neutral", "angry"]

print(Order.model_json_schema()["required"])
print(Order.model_json_schema()["properties"]["mood"])
```

```text [আউটপুট]
['items', 'deliver_to', 'mood']
{'enum': ['happy', 'neutral', 'angry'], 'title': 'Mood', 'type': 'string'}
```

### ২. ফর্ম হাতে দেওয়া

```python
from llm import MODEL, client

def fill(form, instruction, text):
    reply = client.chat.completions.parse(
        model=MODEL, temperature=0, seed=1, reasoning_effort="none", response_format=form,
        messages=[{"role": "system", "content": instruction}, {"role": "user", "content": text}])
    return reply.choices[0].message.parsed

READ = "Read the order for a tea stall. Use only what the customer wrote."
order = fill(Order, READ, "2 ta dudh cha ar ekta chocolate cake pathan Road 7, House 12 te. taratari!!")
print(order)
print(sum(item.quantity for item in order.items), "things")
```

```text [নমুনা আউটপুট]
items=[Item(name='Dudh Cha', quantity=2), Item(name='Chocolate Cake', quantity=1)] deliver_to='Pathan Road, House 12' mood='happy'
3 things
```

`order` একটি আসল Python object। `order.items[0].quantity` সংখ্যা, editor-ও চেনে। কোনো regex নেই।

### ৩. গড়ন ঠিক, অর্থ ভুল

ওপরের উত্তরটি আবার দেখুন। "pathan" মানে **পাঠান**, আর model সেটিকে বানিয়েছে রাস্তার নাম, ৭ নম্বর রাস্তাটি হারিয়েই গেছে! অথচ ফর্ম নিখুঁত ভরা। ফর্ম শুধু গড়ন দেখে। তাই দ্বিতীয় দেয়াল, দোকানের নিয়ম:

```python
MENU = {"milk tea": 30, "green tea": 25, "chocolate cake": 120, "samosa": 10}

def problems(order):
    found = []
    if not order.items:
        found.append("no items: ask what the customer wants")
    for item in order.items:
        if item.name.lower() not in MENU:
            found.append(f"'{item.name}' is not on the menu. Menu: {', '.join(MENU)}")
    return found

print(problems(Order(items=[Item(name="Milk Tea", quantity=2)], deliver_to=None, mood="neutral")))
print(problems(Order(items=[Item(name="dudh cha", quantity=2)], deliver_to=None, mood="neutral")))
```

```text [আউটপুট]
[]
["'dudh cha' is not on the menu. Menu: milk tea, green tea, chocolate cake, samosa"]
```

### ৪. ভুলটি ফেরত দিয়ে আবার

ভুলের কারণ বলে দিলে দ্বিতীয়বার অনেক সময় ঠিক হয়:

```python
def read_order(text, tries=2):
    note = ""
    for _ in range(tries):
        order = fill(Order, READ + note, text)
        wrong = problems(order)
        if not wrong:
            return order
        print("  asked again:", wrong[0][:50])
        note = "\nYour last answer had problems:\n" + "\n".join(wrong) + "\nTranslate names to the menu names."
    return None

print(read_order("Two teas with milk and one choco cake to Road 7, House 12 please. Hurry!!"))
```

```text [নমুনা আউটপুট]
  asked again: 'Tea' is not on the menu. Menu: milk tea, green te
items=[Item(name='milk tea', quantity=2), Item(name='chocolate cake', quantity=1)] deliver_to='Road 7, House 12' mood='happy'
```

প্রথমবার "choco cake", কারণসহ ফেরত দিতেই মেনুর নাম। দুবারেও না হলে `None`, তখন মানুষ দেখবেন। (আগের Banglish অর্ডারটি এখানে দিয়ে দেখুন। এই ছোট model "dudh cha" দুবারেও মেলাতে পারে না।) আর সবচেয়ে ভালো সমাধান? মেনুর নামগুলো **প্রথমবারেই** `Literal[...]` হিসেবে ফর্মে বসিয়ে দেওয়া। যা আগে থেকে জানা, তা বেঁধে দিন।

### ৫. "জানি না"-র ঘর রাখুন

```python
class Strict(BaseModel):
    phone: str

class Honest(BaseModel):
    phone: str | None = Field(description="Only if written in the message, else null")

text = "Please call me about my birthday cake. Karim"
print("strict:", fill(Strict, "Take the phone number from the message.", text))
print("honest:", fill(Honest, "Take the phone number from the message. Many messages have none: then use null.", text))
```

```text [নমুনা আউটপুট]
strict: phone='555-0199'
honest: phone=None
```

::: warning ঘর বাধ্যতামূলক হলে model কিছু একটা বসাবেই
কোনো নম্বর নেই, তবু প্রথম ফর্ম দিব্যি একটি বানিয়ে দিল। তাই যা না-ও থাকতে পারে, তাতে দরজা রাখুন **দুই জায়গায়**: ফর্মে `None`, আর নির্দেশে "অনেক message-এ থাকে না"। শুধু ফর্মে `None` রাখলে আমাদের ছোট model তবুও ৫৫৫ বসিয়েছিল। শেষ পাহারা code: নম্বরটি message-এ সত্যিই আছে তো?
:::

## বলুন তো, কোন ক্রম?

একটি ফর্মে দুটি ঘর: `reason` আর `is_urgent`। কোনটি আগে রাখবেন?

::: details উত্তর দেখুন
`reason` আগে। Model ঘরগুলো ক্রমে লেখে। আগে কারণ লিখলে সেটি ভাবার খাতা হয়; আগে `is_urgent` লিখে ফেললে কারণটি শুধু সাফাই।
:::

## সাধারণ ভুল

**১. `json.loads` ব্যর্থ হলে চুপচাপ বাদ।** `finish_reason` `length` কি না দেখুন, মাঝপথে কাটা হতে পারে।

**২. বিশাল ফর্ম, ৪০টি ঘর, পাঁচ স্তর।** ভুল বাড়ে। দুই-তিন ডাকে ভাগ করুন।

**৩. সংখ্যার সীমা শুধু ফর্মে ভরসা।** সব provider বা model `ge`, `le` মানে না। Pydantic শেষে নিজে যাচাই করে, সেটি রেখে দিন।

**৪. Date, টাকা `str`।** `date`, `int` (পয়সা বা টাকায়) ব্যবহার করুন, ভুল আগেই ধরা পড়বে।

## পাঁচ লাইনে সারাংশ

1. JSON চাইবেন না, গড়ন বেঁধে দিন।
2. Pydantic ফর্ম বানায় আর শেষে যাচাইও করে।
3. গড়ন ঠিক মানেই অর্থ ঠিক নয়, দোকানের নিয়ম আলাদা দেখুন।
4. ভুল ফেরত দিয়ে একবার আবার, তারপর মানুষ।
5. না থাকতে পারে এমন ঘরে `None` রাখুন।

## নিজেকে যাচাই করুন

**১. "JSON mode" আর schema বেঁধে দেওয়া এক?**

::: details উত্তর
না। JSON mode শুধু শুদ্ধ JSON দেয়, ঘরের নাম বা ধরন যা খুশি হতে পারে। Schema দিলে ঘরও বাঁধা।
:::

**২. ভাগ করার কাজে (`question`/`order`) structured output লাগবে?**

::: details উত্তর
লাগেই না, কিন্তু সুবিধা: `Literal` দিলে "Complaint." সমস্যাটিই থাকে না।
:::

## হাতে-কলমে

মেনুর নামগুলো dictionary থেকে নিয়ে `Literal` বানান, যাতে মেনু বদলালে ফর্মও বদলায়।

::: details সমাধান
```python
from pydantic import ValidationError, create_model

MenuItem = create_model("MenuItem", name=(Literal[tuple(MENU)], ...), quantity=(int, Field(ge=1)))
print(MenuItem(name="samosa", quantity=3))
try:
    MenuItem(name="dudh cha", quantity=1)
except ValidationError as error:
    print(error.errors()[0]["msg"])
```

```text [আউটপুট]
name='samosa' quantity=3
Input should be 'milk tea', 'green tea', 'chocolate cake' or 'samosa'
```
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- দুটি দেয়াল কী কী?
- `None`-এর ঘর কেন?
- `reason` কেন আগে?
