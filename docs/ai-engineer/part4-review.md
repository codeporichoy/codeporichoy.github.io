# Part 4 রিভিশন

> RAG-এর পাঁচটি অধ্যায়, মিশিয়ে।

**১. নতুন নিয়ম শেখাতে fine-tuning না RAG?**

::: details উত্তর
RAG। আজ বদলালে আজই ঠিক, আর কোন পাতা থেকে বলছে দেখানো যায় ([অধ্যায় ২২](./rag))।
:::

**২. উত্তর ভুল, ঠিক পাতাটি খোঁজায় এসেছিল। কোথায় হাত দেবেন?**

::: details উত্তর
খোঁজায় নয়, লেখায়: prompt, পাতার গড়ন, ভিড়, বা model ([২২](./rag))।
:::

**৩. "৩ দিন [refund]"। পাতায় ৩ দিন আছে, তবু উত্তর ভুল। কীভাবে?**

::: details উত্তর
সংখ্যা মিলেছে, বিষয় মেলেনি। Code-এর সস্তা পরীক্ষা এটি ধরবে না, অর্থ মেলানোর আলাদা বিচারক লাগবে ([২৩](./grounding))।
:::

**৪. "ওইটার দাম?" খুঁজে ভুল পাতা এলো।**

::: details উত্তর
আগের কথা দেখে প্রশ্নটি একা দাঁড় করান, তারপর খুঁজুন। উত্তর লেখার সময় আসল প্রশ্নটিও দিন ([২৪](./query-rewriting))।
:::

**৫. শীতের offer গরমে শোনাচ্ছে। কোন ঘরটি ভুলেছিলেন?**

::: details উত্তর
`delete`। উৎস থেকে যা নেই, index থেকেও যাবে। আর তারিখ-ধরা নিয়মে `valid_to` ([২৫](./index-updates))।
:::

**৬. ৪ পাতার FAQ-তে GraphRAG?**

::: details উত্তর
না। পুরোটা prompt-এ দিন ([২৬](./advanced-rag))।
:::

**৭. Stock কত আছে, এই তথ্য index-এ রাখবেন?**

::: details উত্তর
না, প্রতি মিনিটে বদলায়। সরাসরি database থেকে, tool দিয়ে ([২৫](./index-updates))।
:::

## ছোট project: নিজের নোটের সঙ্গে কথা

[Roadmap](/ai-engineering/roadmap-core)-এর ভিত্তির project-টি এবার বানান। চাহিদা: নিজের ২০-৩০টি নোট, উদ্ধৃতি, "জানি না", না-জানা প্রশ্নের তালিকা। নিচে কাঠামো, খোঁজা আর লেখা বাইরে থেকে:

::: details সমাধান
```python
import re

class Assistant:
    def __init__(self, find, write):
        self.find, self.write, self.unknown = find, write, []

    def reply(self, question):
        pages = {p["id"]: p["text"] for p in self.find(question)}
        text = self.write(question, pages) if pages else ""
        cited = set(re.findall(r"\[([\w-]+)\]", text))
        source_numbers = set(re.findall(r"\d+", " ".join(pages[id] for id in cited if id in pages)))
        numbers = set(re.findall(r"\d+", re.sub(r"\[[\w-]+\]", "", text)))
        if not cited or not cited <= pages.keys() or not numbers <= source_numbers:
            self.unknown.append(question)
            return "I am not sure, I will ask and write back."
        return text

notes = [{"id": "rent", "text": "Rent is 12000 taka, paid on day 5."}, {"id": "wifi", "text": "The wifi is called TeaTime."}]
find = lambda q: [n for n in notes if any(w in n["text"].lower() for w in re.findall(r"\w{4,}", q.lower()))]
canned = {"When is rent paid?": "On day 5 [rent].", "How much rent?": "It is 15000 taka [rent].", "wifi name?": "TeaTime."}
assistant = Assistant(find, lambda q, pages: canned.get(q, ""))

for question in ("When is rent paid?", "How much rent?", "wifi name?", "Who is the landlord?"):
    print(f"{question:22} {assistant.reply(question)}")
print("to find out:", assistant.unknown)
```

```text [আউটপুট]
When is rent paid?     On day 5 [rent].
How much rent?         I am not sure, I will ask and write back.
wifi name?             I am not sure, I will ask and write back.
Who is the landlord?   I am not sure, I will ask and write back.
to find out: ['How much rent?', 'wifi name?', 'Who is the landlord?']
```

ভুল ভাড়া (১৫০০০) আর উদ্ধৃতি ছাড়া উত্তর, দুটোই আটকেছে। এবার আসল `search` আর `ask` বসান, আর [পরের Part](./eval-sets)-এ এটি **মাপতে** শিখুন।
:::
