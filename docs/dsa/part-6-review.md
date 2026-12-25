# 🛠 Part 6: Project ও Revision

Tree, heap আর trie মিলে "দ্রুত খোঁজা" আর "সেরাটি আগে"।

## প্রজেক্ট: Smart search বাক্স

মানুষ যা খোঁজে তা গোনা থাকবে। কেউ কিছু অক্ষর লিখলে সেই শুরুর **সবচেয়ে জনপ্রিয় ৩টি** শব্দ দেখান, জনপ্রিয়তা সমান হলে বর্ণক্রমে।

**ভাবুন:** শুরু মেলাতে কী? সেরা ৩ বাছতে কী?

::: details একটি সমাধান
```python
import heapq
from collections import Counter

class SearchBox:
    def __init__(self):
        self.root, self.counts = {}, Counter()

    def record(self, word):
        self.counts[word] += 1
        node = self.root
        for ch in word:
            node = node.setdefault(ch, {})
        node["✓"] = word

    def suggest(self, prefix, k=3):
        node = self.root
        for ch in prefix:
            if ch not in node:
                return []
            node = node[ch]

        def words(node):
            for key, child in node.items():
                if key == "✓":
                    yield child
                else:
                    yield from words(child)

        return heapq.nsmallest(k, words(node), key=lambda w: (-self.counts[w], w))

box = SearchBox()
for word, times in {"python": 5, "pyramid": 1, "pytest": 3, "pycharm": 3, "java": 9}.items():
    for _ in range(times):
        box.record(word)
print(box.suggest("py"), box.suggest("j"), box.suggest("z"))
```

```text [আউটপুট]
['python', 'pycharm', 'pytest'] ['java'] []
```
:::

**আরও এগোতে:** প্রতি node-এ সেরা ৩টি আগে থেকেই রেখে দিন। খোঁজা আরও দ্রুত হবে, লেখা একটু ধীর। আসল search box এই লেনদেনই করে।

## মিশ্র প্রশ্ন

**১. ৫০ থেকে ৮০ টাকার সব পণ্য, দামের ক্রমে, আর পণ্য প্রায়ই যোগ-বিয়োগ হয়।**

::: details উত্তর
ভারসাম্যপূর্ণ [BST](./binary-search-tree) (বা database-এর index)। Hash table ক্রম জানে না।
:::

**২. প্রতি সেকেন্ডে নতুন কাজ আসে, সবচেয়ে জরুরিটি আগে করতে হবে।**

::: details উত্তর
[Priority queue](./heap-data-structure), `heapq`।
:::

**৩. Tree-র inorder সাজানো নয়। কী বলা যায়?**

::: details উত্তর
এটি BST নয়।
:::

**৪. "প্রতিটি node-এ বাঁ আর ডানের যোগফলের পার্থক্য" চাইলে কোন হাঁটা?**

::: details উত্তর
Postorder: সন্তানদের যোগফল আগে জানতে হবে। ([Tree-তে হাঁটা](./binary-tree-traversals))
:::

**৫. ১ থেকে ১০ লাখ ক্রমে সাধারণ BST-তে বসালে শেষেরটি খুঁজতে কত ধাপ?**

::: details উত্তর
প্রায় ১০ লাখ। [AVL](./avl-tree)-এ প্রায় ২০।
:::
