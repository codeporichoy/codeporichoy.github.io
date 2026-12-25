# ২৮. Stack: শেষে আসা, আগে যাওয়া

> **এই অধ্যায় শেষে পারবেন:** LIFO বুঝে stack ব্যবহার করতে, আর চিনতে কোন প্রশ্নে এটি লাগবে।
>
> **আগে জানা দরকার:** [Array](./arrays-intro), [Linked List](./linked-list-singly)

## গল্প দিয়ে শুরু

বিয়েবাড়িতে ধোয়া প্লেট একটির উপর একটি রাখা। নতুন প্লেট উপরে রাখেন, নেওয়ার সময়ও উপর থেকেই নেন। মাঝখান থেকে টানলে সব ভাঙবে। লেখায় ভুল করে Ctrl+Z চাপলে যা হয়, সেটিও একই: **শেষ কাজটি আগে** ফেরে।

## সহজ করে ভাবুন: একটিই দরজা

**LIFO:** Last In, First Out। চারটি কাজ, সবই O(1):

| কাজ | মানে | Python |
| --- | --- | --- |
| push | উপরে রাখো | `stack.append(x)` |
| pop | উপরেরটি নাও | `stack.pop()` |
| peek | শুধু দেখো | `stack[-1]` |
| empty | খালি? | `not stack` |

## কোডে দেখি

### ১. Undo

```python
text, history = "", []

def write(new):
    global text
    history.append(text)
    text += new

def undo():
    global text
    if history:
        text = history.pop()

write("আমি "); write("ভাত "); write("কাই")
undo()
write("খাই")
print(text, len(history))
undo(); undo(); undo(); undo()
print(repr(text))
```

```text [আউটপুট]
আমি ভাত খাই 3
''
```

`if history` না থাকলে চতুর্থ `undo` থেকে `IndexError` হতো, একে বলে **underflow**। আর নির্দিষ্ট মাপের stack ভরে গেলে **overflow**, যেমন recursion-এর call stack।

### ২. নিজে বানানো: linked list দিয়ে

```python
class Stack:
    def __init__(self):
        self._top = None
        self._size = 0

    def push(self, value):
        self._top = (value, self._top)
        self._size += 1

    def pop(self):
        if self._top is None:
            raise IndexError("stack খালি")
        value, self._top = self._top
        self._size -= 1
        return value

    def __len__(self):
        return self._size

plates = Stack()
for plate in ("লাল", "নীল", "সবুজ"):
    plates.push(plate)
print(plates.pop(), plates.pop(), len(plates))
```

```text [আউটপুট]
সবুজ নীল 1
```

প্রতিটি tuple হলো (মান, নিচেরটি), ছোট্ট একটি linked list। কাজে সোজা `list` নিন।

### ৩. Recursion আসলে stack

```python
def walk(folder):
    stack, names = [folder], []
    while stack:
        name, children = stack.pop()
        names.append(name)
        stack.extend(reversed(children))
    return names

tree = ("home", [("docs", [("cv", [])]), ("music", [])])
print(walk(tree))
```

```text [আউটপুট]
['home', 'docs', 'cv', 'music']
```

যেকোনো গভীর recursion এভাবে নিজের stack দিয়ে লেখা যায়, `RecursionError` ছাড়াই। `reversed` রাখে বাঁ থেকে ডানের ক্রম।

### ৪. কোথায় কোথায় আছে

- Undo, ব্রাউজারের Back
- ফাংশনের ডাক (call stack), traceback
- ব্র্যাকেট মেলানো, অঙ্কের হিসাব ([পরের অধ্যায়](./stack-problems))
- [DFS](./graph-traversal), [backtracking](./backtracking-intro)

**চেনার ইঙ্গিত:** "সবচেয়ে কাছের আগেরটি", "ভেতরের জিনিস আগে শেষ", "উল্টো ক্রমে ফেরা"।

## বলুন তো, আউটপুট কী?

```python
s = []
for ch in "ABC":
    s.append(ch)
print(s.pop(), end="")
s.append("D")
while s:
    print(s.pop(), end="")
print()
```

::: details উত্তর দেখুন
```text [আউটপুট]
CDBA
```

C বেরোল, তারপর D উঠল, এবার উপর থেকে: D, B, A।
:::

## সাধারণ ভুল

**১. `pop(0)` ব্যবহার।** সেটি সামনের দিক, O(n), আর stack-ও নয়।

**২. খালি stack-এ `pop` বা `[-1]`।** আগে `if stack`।

**৩. Python-এ মাঝখানে হাত দেওয়া।** `list` হলে বাধা দেয় না, কিন্তু তখন আর stack থাকে না।

## পাঁচ লাইনে সারাংশ

1. Stack মানে শেষে আসা, আগে যাওয়া।
2. push, pop, peek সবই O(1)।
3. Python-এ `list`-ই stack।
4. Call stack-ও একটি stack।
5. "সবচেয়ে কাছের আগের" শুনলে stack ভাবুন।

## নিজেকে যাচাই করুন

**১. Redo কীভাবে হবে?**

::: details উত্তর
দ্বিতীয় একটি stack: undo করলে সেখানে রাখুন। নতুন লেখা হলে সেটি খালি করুন।
:::

**২. Array না linked list, কোনটি দিয়ে stack ভালো?**

::: details উত্তর
সাধারণত dynamic array: কম মেমরি, পাশাপাশি। Linked list-এ মাঝে মাঝে বড় হওয়ার থামা নেই।
:::

## হাতে-কলমে

`"abbaca"` থেকে পাশাপাশি একই দুটি অক্ষর বারবার মুছুন, শেষ ফল `"ca"`।

::: details সমাধান
```python
def remove_pairs(text):
    stack = []
    for ch in text:
        if stack and stack[-1] == ch:
            stack.pop()
        else:
            stack.append(ch)
    return "".join(stack)

print(remove_pairs("abbaca"), repr(remove_pairs("abba")))
```

```text [আউটপুট]
ca ''
```
:::

## একই কোড Java-তে

::: details array দিয়ে
```java
class Stack {
    int MAX = 1000;
    int top;
    int a[] = new int[MAX];
    Stack() { top = -1; }
    boolean push(int x) {
        if (top >= (MAX - 1)) return false;
        a[++top] = x;
        return true;
    }
    int pop() {
        if (top < 0) return 0;
        return a[top--];
    }
}
```
:::

::: details linked list দিয়ে
```java
class StackLL {
    Node top;
    class Node {
        int data;
        Node next;
        Node(int d) { data = d; }
    }
    public void push(int x) {
        Node newNode = new Node(x);
        newNode.next = top;
        top = newNode;
    }
    public int pop() {
        if (top == null) return -1;
        int res = top.data;
        top = top.next;
        return res;
    }
}
```
:::

## LeetCode-এ অনুশীলন

- [1047. Remove All Adjacent Duplicates In String](https://leetcode.com/problems/remove-all-adjacent-duplicates-in-string/) (সহজ)
- [682. Baseball Game](https://leetcode.com/problems/baseball-game/) (সহজ)
- [71. Simplify Path](https://leetcode.com/problems/simplify-path/) (মাঝারি)

## রিভিশন

- প্লেটের স্তূপে pop কোনটি?
- Underflow আর overflow কী?
- তিনটি জায়গা বলুন যেখানে stack লুকিয়ে আছে।
