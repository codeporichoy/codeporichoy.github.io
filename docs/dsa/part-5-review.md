# 🛠 Part 5: Project ও Revision

তীর, স্তূপ আর লাইন, তিনটিই এখন হাতের মুঠোয়।

## প্রজেক্ট: Text editor-এর ইঞ্জিন

বানান এমন editor: `type`, `delete`, `undo`, `redo`, আর শেষ ৩টি কাজের তালিকা। কোনটিতে কোন data structure?

::: details একটি সমাধান
```python
from collections import deque

class Editor:
    def __init__(self):
        self.text = ""
        self.undo_stack, self.redo_stack = [], []
        self.recent = deque(maxlen=3)

    def _change(self, new_text, label):
        self.undo_stack.append(self.text)
        self.redo_stack.clear()
        self.text = new_text
        self.recent.append(label)

    def type(self, words):
        self._change(self.text + words, f"লেখা {words!r}")

    def delete(self, count):
        self._change(self.text[:-count] if count else self.text, f"মোছা {count}")

    def _swap(self, source, target, label):
        if source:
            target.append(self.text)
            self.text = source.pop()
            self.recent.append(label)

    def undo(self):
        self._swap(self.undo_stack, self.redo_stack, "undo")

    def redo(self):
        self._swap(self.redo_stack, self.undo_stack, "redo")

e = Editor()
e.type("Hello"); e.type(" World"); e.delete(5)
e.undo(); print(e.text)
e.undo(); e.redo(); print(e.text)
e.type("!"); e.redo(); print(e.text, list(e.recent))
```

```text [আউটপুট]
Hello World
Hello World
Hello World! ['undo', 'redo', "লেখা '!'"]
```

নতুন কিছু লিখলে redo খালি হয়, সব editor-ই তা-ই করে।
:::

**আরও এগোতে:** পুরো লেখা না রেখে শুধু **পরিবর্তনটুকু** রাখুন, বড় ফাইলে মেমরি বাঁচবে।

## মিশ্র প্রশ্ন

**১. Playlist-এ "পরের গান", "আগের গান", আর মাঝের গান মোছা, সব দ্রুত চাই।**

::: details উত্তর
Doubly circular linked list, সাথে গানের নাম থেকে node-এ যাওয়ার dict। ([Doubly](./linked-list-doubly))
:::

**২. HTML-এর `<b><i></i></b>` ঠিকঠাক বন্ধ হয়েছে কি না?**

::: details উত্তর
Stack, ব্র্যাকেট মেলানোর মতো। ([Stack-এর কৌশল](./stack-problems))
:::

**৩. সার্ভার শেষ ১০০০টি log মনে রাখবে।**

::: details উত্তর
`deque(maxlen=1000)`। ([Queue ও Deque](./queue-basics))
:::

**৪. প্রতিটি ভবন থেকে ডানে প্রথম কোন উঁচু ভবনে চোখ আটকায়?**

::: details উত্তর
Monotonic stack, O(n)।
:::

**৫. Linked list-এর শেষ থেকে তৃতীয়টি, একবার ঘুরেই।**

::: details উত্তর
দুই আঙুল, মাঝে ৩ ঘর ফাঁক। ([Linked List-এর প্রশ্ন](./linked-list-problems))
:::
