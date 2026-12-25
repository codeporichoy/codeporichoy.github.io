# ২৯. Stack-এর কৌশল: ব্র্যাকেট থেকে Histogram

> **এই অধ্যায় শেষে পারবেন:** ব্র্যাকেট মেলাতে, calculator-এর ভেতর বুঝতে, আর monotonic stack দিয়ে O(n²)-এর কাজ O(n)-এ নামাতে।
>
> **আগে জানা দরকার:** [Stack](./stack-basics)

## গল্প দিয়ে শুরু

লাইনে মানুষ দাঁড়িয়ে, সবার চোখ ডানে। প্রত্যেকের প্রশ্ন: "আমার ডানে প্রথম যে আমার চেয়ে লম্বা, সে কে?" নতুন একজন লম্বা মানুষ এসে দাঁড়ালে তার আগের **সব খাটো** মানুষ একসাথে উত্তর পেয়ে যায়, আর তাদের কথা ভাবতে হয় না। বাকি থাকে শুধু যারা এখনো অপেক্ষায়, আর তারা লম্বা থেকে খাটো ক্রমে সাজানো।

## সহজ করে ভাবুন: অপেক্ষার ঘর

Stack-কে ভাবুন **যারা এখনো উত্তর পায়নি** তাদের অপেক্ষার ঘর। নতুনজন এলে জিজ্ঞেস করুন: কার কার উত্তর এ? তাদের বের করুন, তারপর নতুনজন ঢুকুক।

## কোডে দেখি

### ১. ব্র্যাকেট মেলানো

```python
def balanced(text):
    pairs, stack = {")": "(", "]": "[", "}": "{"}, []
    for ch in text:
        if ch in "([{":
            stack.append(ch)
        elif ch in pairs:
            if not stack or stack.pop() != pairs[ch]:
                return False
    return not stack

for sample in ("{[()]}", "([)]", "((", ")"):
    print(sample, balanced(sample))
```

```text [আউটপুট]
{[()]} True
([)] False
(( False
) False
```

শেষের `not stack` ধরে `"(("`, আর `not stack or` ধরে `")"`।

### ২. পরের বড়টি (monotonic stack)

```python
def next_greater(items):
    answer, waiting = [None] * len(items), []
    for i, item in enumerate(items):
        while waiting and items[waiting[-1]] < item:
            answer[waiting.pop()] = item
        waiting.append(i)
    return answer

print(next_greater([4, 5, 2, 25, 7]))
```

```text [আউটপুট]
[5, 25, 25, None, None]
```

প্রতিটি index একবার ঢোকে, একবার বেরোয়: **O(n)**। একই ছাঁচে "কত দিন পর গরম পড়বে", "কত দিন ধরে দাম বাড়ছে":

```python
def stock_span(prices):
    spans, stack = [], []
    for i, price in enumerate(prices):
        while stack and prices[stack[-1]] <= price:
            stack.pop()
        spans.append(i - (stack[-1] if stack else -1))
        stack.append(i)
    return spans

print(stock_span([100, 80, 60, 70, 60, 75, 85]))
```

```text [আউটপুট]
[1, 1, 1, 2, 1, 4, 6]
```

### ৩. Min stack

`push`, `pop` আর **সবচেয়ে ছোটটি**, তিনটিই O(1)। প্রতি প্লেটের সাথে লিখে রাখুন "এ পর্যন্ত সবচেয়ে ছোট":

```python
class MinStack:
    def __init__(self):
        self.data = []

    def push(self, value):
        smallest = min(value, self.data[-1][1]) if self.data else value
        self.data.append((value, smallest))

    def pop(self):
        return self.data.pop()[0]

    def minimum(self):
        return self.data[-1][1]

s = MinStack()
for value in (5, 2, 7):
    s.push(value)
print(s.minimum(), s.pop(), s.pop(), s.minimum())
```

```text [আউটপুট]
2 7 2 5
```

### ৪. Calculator-এর ভেতর

`3 + 4 * 2` আমরা পড়ি **infix**-এ। যন্ত্রের সুবিধা **postfix**-এ: `3 4 2 * +`, ব্র্যাকেট লাগে না। দুই ধাপ:

```python
RANK = {"+": 1, "-": 1, "*": 2, "/": 2}

def to_postfix(tokens):
    output, ops = [], []
    for token in tokens:
        if token == "(":
            ops.append(token)
        elif token == ")":
            while ops[-1] != "(":
                output.append(ops.pop())
            ops.pop()
        elif token in RANK:
            while ops and ops[-1] != "(" and RANK[ops[-1]] >= RANK[token]:
                output.append(ops.pop())
            ops.append(token)
        else:
            output.append(token)
    return output + ops[::-1]

def evaluate(postfix):
    stack = []
    for token in postfix:
        if token in RANK:
            b, a = stack.pop(), stack.pop()
            stack.append({"+": a + b, "-": a - b, "*": a * b, "/": a / b if b else None}[token])
        else:
            stack.append(float(token))
    return stack[0]

for text in ("3 + 4 * 2", "( 3 + 4 ) * 2", "10 - 4 - 3"):
    post = to_postfix(text.split())
    print(" ".join(post), "=", evaluate(post))
```

```text [আউটপুট]
3 4 2 * + = 11.0
3 4 + 2 * = 14.0
10 4 - 3 - = 3.0
```

`b` আগে বেরোয়, কারণ সে পরে ঢুকেছিল। উল্টো ধরলে `10 - 4` হয়ে যায় `4 - 10`।

### ৫. Histogram-এ সবচেয়ে বড় আয়তক্ষেত্র

প্রতিটি খুঁটি কতদূর বাঁয়ে-ডানে ছড়াতে পারে? যতক্ষণ খাটো কেউ না আসে। খাটো একজন এলেই লম্বাদের হিসাব চূড়ান্ত:

```python
def largest_rectangle(heights):
    stack, best = [], 0
    for i, height in enumerate(heights + [0]):
        while stack and heights[stack[-1]] >= height:
            tall = heights[stack.pop()]
            left = stack[-1] if stack else -1
            best = max(best, tall * (i - left - 1))
        stack.append(i)
    return best

print(largest_rectangle([2, 1, 5, 6, 2, 3]))
```

```text [আউটপুট]
10
```

শেষের `[0]` সবাইকে বের করে দেয়, আলাদা লুপ লাগে না।

### ৬. দুই stack-এ একটি queue

```python
class QueueFromStacks:
    def __init__(self):
        self.inbox, self.outbox = [], []

    def enqueue(self, item):
        self.inbox.append(item)

    def dequeue(self):
        if not self.outbox:
            while self.inbox:
                self.outbox.append(self.inbox.pop())
        return self.outbox.pop()

q = QueueFromStacks()
q.enqueue(1); q.enqueue(2)
print(q.dequeue(), end=" ")
q.enqueue(3)
print(q.dequeue(), q.dequeue())
```

```text [আউটপুট]
1 2 3
```

দুবার উল্টালে আবার সোজা। প্রতিটি জিনিস একবারই সরে, তাই গড়ে O(1)।

## বলুন তো, আউটপুট কী?

```python
print(next_greater([5, 4, 3]), next_greater([1, 2, 3]))
```

```text [আউটপুট]
[None, None, None] [2, 3, None]
```

::: details উত্তর দেখুন
কমতে থাকলে কেউ উত্তর পায় না, সবাই অপেক্ষার ঘরে। বাড়তে থাকলে প্রত্যেকে সাথে সাথেই পায়, শেষেরজন ছাড়া।
:::

## সাধারণ ভুল

**১. Stack-এ মান রাখা, দূরত্ব দরকার হলেও।** Index রাখুন। Index থেকে মান পাওয়া যায়, উল্টোটি নয়।

**২. `<` আর `<=` গুলিয়ে ফেলা।** সমান মান থাকলে উত্তর বদলায়। `[2, 2]` দিয়ে পরীক্ষা করুন।

**৩. `evaluate`-এ ক্রম উল্টানো।** প্রথম pop ডানেরটি।

## পাঁচ লাইনে সারাংশ

1. ব্র্যাকেটে: খোলা ঢোকাও, বন্ধে মিলিয়ে বের করো।
2. Monotonic stack মানে উত্তরের অপেক্ষায় থাকা index।
3. একবার ঢোকা, একবার বেরোনো: O(n)।
4. Min stack-এ প্রতি ঘরে এ পর্যন্ত সবচেয়ে ছোট।
5. Postfix-এ সংখ্যা ঢোকে, চিহ্ন দুটি বের করে।

## নিজেকে যাচাই করুন

**১. "আগের ছোটটি" চাইলে কী বদলাবে?**

::: details উত্তর
তুলনার দিক, আর উত্তর লিখবেন নতুনজনের জন্য: `while` শেষে stack-এর উপরেরজনই উত্তর।
:::

**২. Histogram-এ চওড়া `i - left - 1` কেন?**

::: details উত্তর
বাঁয়ের খাটোজন `left`-এ, ডানেরজন `i`-তে, মাঝের সব ঘর আমাদের।
:::

## হাতে-কলমে

তাপমাত্রার লিস্টে প্রতিদিনের জন্য: কত দিন পর আরও গরম পড়বে? না পড়লে ০।

::: details সমাধান
```python
def days_until_warmer(temps):
    answer, waiting = [0] * len(temps), []
    for day, temp in enumerate(temps):
        while waiting and temps[waiting[-1]] < temp:
            earlier = waiting.pop()
            answer[earlier] = day - earlier
        waiting.append(day)
    return answer

print(days_until_warmer([73, 74, 75, 71, 69, 72, 76, 73]))
```

```text [আউটপুট]
[1, 1, 4, 2, 1, 1, 0, 0]
```
:::

## একই কোড Java-তে

::: details ব্র্যাকেট
```java
public boolean isValid(String s) {
    Stack<Character> stack = new Stack<>();
    for (char c : s.toCharArray()) {
        if (c == '(' || c == '[' || c == '{') stack.push(c);
        else {
            if (stack.isEmpty()) return false;
            char top = stack.pop();
            if ((c == ')' && top != '(') || (c == ']' && top != '[') || (c == '}' && top != '{')) return false;
        }
    }
    return stack.isEmpty();
}
```
:::

::: details পরের বড়টি
```java
public int[] nextGreater(int[] nums) {
    int n = nums.length;
    int[] res = new int[n];
    Stack<Integer> s = new Stack<>();
    for (int i = n - 1; i >= 0; i--) {
        while (!s.isEmpty() && s.peek() <= nums[i]) s.pop();
        res[i] = s.isEmpty() ? -1 : s.peek();
        s.push(nums[i]);
    }
    return res;
}
```
:::

::: details দুই stack-এ queue
```java
class MyQueue {
    Stack<Integer> s1 = new Stack<>(), s2 = new Stack<>();
    void enqueue(int x) { s1.push(x); }
    int dequeue() {
        if (s2.isEmpty()) {
            while (!s1.isEmpty()) s2.push(s1.pop());
        }
        return s2.pop();
    }
}
```
:::

::: details min stack
```java
class MinStack {
    Stack<Integer> s = new Stack<>(), minS = new Stack<>();
    void push(int x) {
        s.push(x);
        if (minS.isEmpty() || x <= minS.peek()) minS.push(x);
    }
    int pop() {
        int x = s.pop();
        if (x == minS.peek()) minS.pop();
        return x;
    }
    int getMin() { return minS.peek(); }
}
```
:::

## LeetCode-এ অনুশীলন

- [20. Valid Parentheses](https://leetcode.com/problems/valid-parentheses/) (সহজ)
- [155. Min Stack](https://leetcode.com/problems/min-stack/) (মাঝারি)
- [739. Daily Temperatures](https://leetcode.com/problems/daily-temperatures/) (মাঝারি)
- [150. Evaluate Reverse Polish Notation](https://leetcode.com/problems/evaluate-reverse-polish-notation/) (মাঝারি)
- [901. Online Stock Span](https://leetcode.com/problems/online-stock-span/) (মাঝারি)
- [84. Largest Rectangle in Histogram](https://leetcode.com/problems/largest-rectangle-in-histogram/) (কঠিন)
- [232. Implement Queue using Stacks](https://leetcode.com/problems/implement-queue-using-stacks/) (সহজ)

## রিভিশন

- "অপেক্ষার ঘর" বলতে কী বোঝায়?
- `while` লুপ থাকলেও monotonic stack O(n) কেন?
- `3 4 2 * +` হাতে হিসাব করুন।
