# Part 2 রিভিশন

> Prompt থেকে context পর্যন্ত, মিশিয়ে। আগে নিজে, তারপর খুলুন।

**১. "ভালো করে, সুন্দর করে, বেশি বড় না করে লেখো।" কী কী বদলাবেন?**

::: details উত্তর
মাপা যায় এমন কথা: কয় বাক্য, কার জন্য, কী থাকতেই হবে, না পারলে কী ([অধ্যায় ৮](./prompting))।
:::

**২. ১ থেকে ৩ গুরুত্ব। নিয়ম লিখেও রিনার সঙ্গে মেলে না।**

::: details উত্তর
রিনার নিজের দেওয়া ৫টি কঠিন উদাহরণ, সব দলের, prompt-এ ([অধ্যায় ৯](./examples-chaining))।
:::

**৩. উত্তর খালি, `finish_reason` হলো `length`, ভাবা চালু। কারণ?**

::: details উত্তর
সব token ভাবতেই শেষ। সীমা বাড়ান, বা এই কাজে ভাবা কমান ([অধ্যায় ১০](./reasoning))।
:::

**৪. ফর্মে `phone: str`। Message-এ নম্বর নেই, তবু একটি নম্বর এলো।**

::: details উত্তর
ঘর বাধ্যতামূলক ছিল। `str | None` করুন, আর উদ্ধৃতি দিয়ে মেলান ([অধ্যায় ১১](./structured-output), [১২](./extraction))।
:::

**৫. উত্তরে পুরোনো ঠিকানা এলো, নতুনটিও context-এ ছিল। প্রথম কাজ?**

::: details উত্তর
Prompt-এ "নতুনটি নাও" লেখা নয়, পুরোনোটি টেবিল থেকে সরানো ([অধ্যায় ১৩](./context-engineering))।
:::

**৬. নতুন prompt-এর গড় নম্বর একই। চালু?**

::: details উত্তর
আগে দেখুন কোনগুলো নতুন করে ভাঙল। গড় একই রেখেও সবচেয়ে জরুরি প্রশ্নটি ভেঙে থাকতে পারে ([অধ্যায় ১৪](./prompt-versions))।
:::

**৭. নিচের কোনটি model-কে দেবেন না: ভাষা বোঝা, ছাড়ের পরিমাণ ঠিক করা, ভদ্র বাক্য লেখা, মোট হিসাব?**

::: details উত্তর
ছাড় আর মোট হিসাব। সিদ্ধান্ত আর অঙ্ক code-এ, ভাষা model-এ।
:::

## ছোট project: অর্ডার থেকে বিল

Message থেকে অর্ডার তুলুন, মেনুর সঙ্গে মেলান, বিল করুন code দিয়ে। Model-এর অংশটি বাইরে থেকে আসুক।

::: details সমাধান
```python
MENU = {"milk tea": 30, "green tea": 25, "chocolate cake": 120, "samosa": 10}

def bill(message, read):
    """read(message) -> list of {"name", "quantity", "quote"} from the model."""
    lines, doubts = [], []
    for item in read(message):
        name = item["name"].lower()
        if item["quote"].lower() not in message.lower():
            doubts.append(f"{name}: words not in the message")
        elif name not in MENU:
            doubts.append(f"{name}: not on the menu")
        elif not 1 <= item["quantity"] <= 50:
            doubts.append(f"{name}: {item['quantity']}?")
        else:
            lines.append((name, item["quantity"], MENU[name] * item["quantity"]))
    return {"lines": lines, "total": sum(line[2] for line in lines), "ask customer": doubts}

def fake_read(message):
    return [{"name": "Milk tea", "quantity": 2, "quote": "2 milk teas"},
            {"name": "Samosa", "quantity": 500, "quote": "500 samosas"},
            {"name": "Coffee", "quantity": 1, "quote": "a coffee"},
            {"name": "Green tea", "quantity": 1, "quote": "one green tea"}]

print(bill("Send 2 milk teas, 500 samosas and a coffee", fake_read))
```

```text [আউটপুট]
{'lines': [('milk tea', 2, 60)], 'total': 60, 'ask customer': ['samosa: 500?', 'coffee: not on the menu', 'green tea: words not in the message']}
```

৫০০ সিঙ্গারা হয়তো সত্যি, কোনো বিয়েবাড়ি। তাই বাতিল নয়, **জিজ্ঞেস**। এবার [অধ্যায় ১১](./structured-output)-এর `parse` দিয়ে আসল `read` বানান।
:::
