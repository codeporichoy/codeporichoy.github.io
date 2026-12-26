# Part 3 রিভিশন

> খোঁজা নিয়ে সাতটি অধ্যায়, মিশিয়ে।

**১. প্রশ্ন আর document আলাদা model-এ embed করলে কী দেখবেন?**

::: details উত্তর
আকার আলাদা হলে error। আকার এক হলে আরও খারাপ: কোনো error নেই, ফল এলোমেলো ([অধ্যায় ১৫](./embeddings))।
:::

**২. "সম্পর্কহীন প্রশ্নেও কিছু না কিছু আসে।" কী করবেন?**

::: details উত্তর
জানা আর অজানা প্রশ্ন দিয়ে সীমা ঠিক করুন, আর শেষ বিচার reranker-কে "কোনোটিই নয়" বলার সুযোগ দিয়ে ([১৬](./vector-search), [২১](./reranking))।
:::

**৩. একটি নিয়ম মুছলেন, bot এখনো সেটি বলে। দুটি সম্ভাব্য কারণ?**

::: details উত্তর
লেখা আর vector আলাদা জায়গায় ([১৭](./pgvector)), অথবা উত্তরটি cache থেকে আসছে।
:::

**৪. একটি টুকরো: "এটি কেকের ক্ষেত্রেও প্রযোজ্য।" সমস্যা আর সমাধান?**

::: details উত্তর
একা অর্থহীন। শিরোনাম গায়ে লিখুন, বা ছোটটি দিয়ে খুঁজে পুরো অংশটি দিন ([১৮](./chunking))।
:::

**৫. ২০০ PDF ঢুকল, error শূন্য। নিশ্চিন্ত?**

::: details উত্তর
না। প্রতি পাতায় কত অক্ষর এলো দেখুন, scan হলে শূন্য ([১৯](./documents))।
:::

**৬. গ্রাহক এমন code লিখলেন যা দোকানে নেই, তবু bot একটি দাম বলল। কেন, ওষুধ কী?**

::: details উত্তর
অর্থ-খোঁজা সবচেয়ে কাছেরটি আনে, "নেই" বলে না। হুবহু মেলা লাগে এমন জিনিস শব্দ ধরে যাচাই করুন ([২০](./hybrid-search))।
:::

**৭. আগে সেরা ৫, পরে অনুমতি। কী ভুল?**

::: details উত্তর
পাঁচটিই নিষিদ্ধ হতে পারে, তখন ফল খালি। আর মাঝপথে গোপন পাতা log বা model-এ চলে যাওয়ার ঝুঁকি ([২১](./reranking))।
:::

## ছোট project: নোটের খোঁজঘর

নিজের ২০টি নোট নিন (বা `docs.py`), আর একটি `Search` class বানান: শব্দ + অর্থ, অনুমতি আগে, সীমার নিচে হলে খালি। অর্থের অংশটি বাইরে থেকে দিন, যাতে model ছাড়াও পরীক্ষা চলে।

::: details সমাধান
```python
import re
from collections import Counter

class Search:
    def __init__(self, notes, meaning):
        self.notes, self.meaning = notes, meaning      # meaning(question, notes) -> [(score, id)]

    def find(self, question, user, count=2, least=0.3):
        mine = [n for n in self.notes if user in n["who"]]
        asked = set(re.findall(r"[\w-]+", question.lower()))
        by_word = sorted(((len(asked & set(re.findall(r"[\w-]+", n["text"].lower()))), n["id"]) for n in mine), reverse=True)
        by_sense = [(s, id) for s, id in sorted(self.meaning(question, mine), reverse=True) if s >= least]
        score = Counter()
        for ranking in ([id for hits, id in by_word if hits], [id for _, id in by_sense]):
            for place, id in enumerate(ranking, 1):
                score[id] += 1 / (60 + place)
        return [id for id, _ in score.most_common(count)]

notes = [{"id": "oven", "who": {"rina", "mitu"}, "text": "Oven OV-12 repaired in Mirpur"},
         {"id": "loan", "who": {"rina"}, "text": "Bank loan ends in June"},
         {"id": "tea", "who": {"rina", "mitu"}, "text": "New tea leaves are stronger"}]

def fake_meaning(question, notes):
    near = {("baking machine", "oven"): 0.8, ("money we owe", "loan"): 0.9}
    return [(near.get((question, n["id"]), 0.1), n["id"]) for n in notes]

search = Search(notes, fake_meaning)
for question, user in (("OV-12", "mitu"), ("baking machine", "mitu"), ("money we owe", "mitu"), ("money we owe", "rina"), ("cricket", "rina")):
    print(f"{user:5} {question:15} {search.find(question, user)}")
```

```text [আউটপুট]
mitu  OV-12           ['oven']
mitu  baking machine  ['oven']
mitu  money we owe    []
rina  money we owe    ['loan']
rina  cricket         []
```

মিতু "money we owe" খুঁজে **কিছুই পান না**, এমনকি একটি ইঙ্গিতও নয় যে এমন নোট আছে। এবার `fake_meaning`-এর জায়গায় [অধ্যায় ১৬](./vector-search)-এর আসলটি বসান।
:::
