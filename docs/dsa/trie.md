# ৩৯. Trie: শব্দের গাছ

> **এই অধ্যায় শেষে পারবেন:** autocomplete আর বানান পরীক্ষার ভেতরের data structure বানাতে, আর জানতে কখন set-ই যথেষ্ট।
>
> **আগে জানা দরকার:** [Tree](./tree-basics), [Hash Table](./hashing-intro)

## গল্প দিয়ে শুরু

ফোনে "বা" লিখতেই সাজেশন এলো: বাড়ি, বাজার, বাবা। লাখো শব্দের মধ্যে এত দ্রুত কীভাবে? কাগজের অভিধানে "বা"-র পাতায় গেলে সব "বা" শব্দ একসাথে। Trie সেই পাতাটিই গাছ বানিয়ে রাখে: **একই শুরুর শব্দেরা একই পথে হাঁটে**।

## সহজ করে ভাবুন: অক্ষরের সিঁড়ি

```mermaid
graph TD
    R(("•")) --> C["c"]
    R --> D["d"]
    C --> A["a"]
    A --> T["t ✓"]
    A --> P["p ✓"]
    D --> O["o ✓"]
    O --> G["g ✓"]
```

এখানে cat, cap, do, dog। প্রতিটি তীর একটি অক্ষর, ✓ মানে "এখানে একটি শব্দ শেষ"। "ca" পথটি আছে, কিন্তু ✓ নেই, তাই শব্দ নয়। (উচ্চারণ সাধারণত "ট্রাই", শব্দটি এসেছে re**trie**val থেকে।)

## কোডে দেখি

### ১. বানানো

```python
class TrieNode:
    def __init__(self):
        self.children = {}
        self.is_word = False

class Trie:
    def __init__(self, words=()):
        self.root = TrieNode()
        for word in words:
            self.insert(word)

    def insert(self, word):
        node = self.root
        for ch in word:
            node = node.children.setdefault(ch, TrieNode())
        node.is_word = True

    def _find(self, prefix):
        node = self.root
        for ch in prefix:
            node = node.children.get(ch)
            if node is None:
                return None
        return node

    def __contains__(self, word):
        node = self._find(word)
        return node is not None and node.is_word

    def suggest(self, prefix, limit=5):
        node, found = self._find(prefix), []

        def collect(node, word):
            if len(found) == limit:
                return
            if node.is_word:
                found.append(word)
            for ch in sorted(node.children):
                collect(node.children[ch], word + ch)

        if node:
            collect(node, prefix)
        return found

trie = Trie(["cat", "cap", "car", "card", "do", "dog"])
print("car" in trie, "ca" in trie, "cow" in trie)
print(trie.suggest("ca"), trie.suggest("do"), trie.suggest("x"))
```

```text [আউটপুট]
True False False
['cap', 'car', 'card', 'cat'] ['do', 'dog'] []
```

L অক্ষরের শব্দ খুঁজতে O(L), অভিধানে ১০টি শব্দ থাকুক বা ১০ কোটি।

### ২. ফাঁকা অক্ষর দিয়ে খোঁজা

Crossword-এর মতো `c.r`, `.` মানে যেকোনো অক্ষর। এখানেই Trie আর [backtracking](./backtracking-intro) মেলে:

```python
def match(node, pattern, i=0):
    if i == len(pattern):
        return node.is_word
    if pattern[i] == ".":
        return any(match(child, pattern, i + 1) for child in node.children.values())
    child = node.children.get(pattern[i])
    return child is not None and match(child, pattern, i + 1)

print(match(trie.root, "c.r"), match(trie.root, "..."), match(trie.root, "d.."), match(trie.root, "c..."), match(trie.root, "z.."))
```

```text [আউটপুট]
True True True True False
```

### ৩. অক্ষরের বোর্ডে অনেক শব্দ

বোর্ডে পাশাপাশি হেঁটে কোন কোন শব্দ বানানো যায়? প্রতিটি শব্দ আলাদা না খুঁজে trie ধরে হাঁটুন। যে পথে **কোনো শব্দই নেই**, সাথে সাথে ফিরে আসুন:

```python
def find_words(board, words):
    rows, cols, found = len(board), len(board[0]), set()

    def explore(r, c, node, word):
        if not (0 <= r < rows and 0 <= c < cols):
            return
        ch = board[r][c]
        child = node.children.get(ch)
        if child is None:
            return
        word += ch
        if child.is_word:
            found.add(word)
        board[r][c] = "#"
        for dr, dc in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            explore(r + dr, c + dc, child, word)
        board[r][c] = ch

    root = Trie(words).root
    for r in range(rows):
        for c in range(cols):
            explore(r, c, root, "")
    return sorted(found)

print(find_words([list("cat"), list("rdo"), list("xgo")], ["cat", "card", "dog", "good", "cod"]))
```

```text [আউটপুট]
['cat', 'good']
```

### ৪. Set থাকতে trie কেন?

| প্রশ্ন | Set | Trie |
| --- | --- | --- |
| শব্দটি আছে? | O(L), **সহজ ও কম মেমরি** | O(L) |
| "ca" দিয়ে শুরু কোনগুলো? | সব শব্দ দেখো | সোজা সেই ডালে |
| ক্রম অনুযায়ী তালিকা | আগে সাজাও | এমনিতেই |
| ফাঁকা অক্ষর দিয়ে | কঠিন | সহজ |

শুধু প্রথম প্রশ্ন থাকলে **set-ই নিন**।

## বলুন তো, আউটপুট কী?

```python
t = Trie(["app"])
print("apple" in t, "app" in t, "ap" in t, t.suggest(""))
```

::: details উত্তর দেখুন
```text [আউটপুট]
False True False ['app']
```

"ap"-এর পথ আছে, কিন্তু ✓ নেই। খালি prefix মানে সব শব্দ।
:::

## সাধারণ ভুল

**১. `is_word` না রাখা।** তাহলে "ca"-ও শব্দ মনে হবে, আর "car" ও "card" আলাদা করা যাবে না।

**২. খোঁজার সময় নতুন node বানিয়ে ফেলা।** `setdefault` শুধু `insert`-এ, খোঁজায় `get`।

**৩. মেমরি না ভাবা।** প্রতি অক্ষরে একটি object। বড় অভিধানে সন্তানহীন লম্বা পথ এক node-এ চাপানো হয় (radix tree)।

## পাঁচ লাইনে সারাংশ

1. একই শুরুর শব্দ একই পথে।
2. `is_word` বলে কোথায় শব্দ শেষ।
3. খোঁজা O(শব্দের দৈর্ঘ্য), অভিধান যত বড়ই হোক।
4. Autocomplete ও ফাঁকা অক্ষরে trie।
5. শুধু আছে কি না হলে set।

## নিজেকে যাচাই করুন

**১. শব্দ মুছতে?**

::: details উত্তর
`is_word = False` করলেই চলে। মেমরি বাঁচাতে চাইলে ফেরার পথে সন্তানহীন node-ও মুছুন।
:::

**২. IP ঠিকানার রাস্তা বাছতে router কী করে?**

::: details উত্তর
সবচেয়ে লম্বা মিল পাওয়া prefix খোঁজে, trie-র আদর্শ কাজ।
:::

## হাতে-কলমে

প্রতি node-এ গণনা রেখে "এই শুরু দিয়ে কয়টি শব্দ" O(L)-এ বলুন।

::: details সমাধান
```python
class CountingTrie:
    def __init__(self):
        self.root = [0, {}]

    def insert(self, word):
        node = self.root
        node[0] += 1
        for ch in word:
            node = node[1].setdefault(ch, [0, {}])
            node[0] += 1

    def count(self, prefix):
        node = self.root
        for ch in prefix:
            if ch not in node[1]:
                return 0
            node = node[1][ch]
        return node[0]

t = CountingTrie()
for word in ("বাড়ি", "বাজার", "বাবা", "মা"):
    t.insert(word)
print(t.count("বা"), t.count("ম"), t.count("ক"))
```

```text [আউটপুট]
3 1 0
```
:::

## একই কোড Java-তে

::: details trie
```java
class Trie {
    private static class TrieEntry {
        final Map<Character, TrieEntry> children = new HashMap<>();
        boolean isWord;
    }

    private final TrieEntry root = new TrieEntry();

    void insert(String word) {
        TrieEntry node = root;
        for (char ch : word.toCharArray())
            node = node.children.computeIfAbsent(ch, k -> new TrieEntry());
        node.isWord = true;
    }

    private TrieEntry find(String prefix) {
        TrieEntry node = root;
        for (char ch : prefix.toCharArray()) {
            node = node.children.get(ch);
            if (node == null) return null;
        }
        return node;
    }

    boolean search(String word) {
        TrieEntry node = find(word);
        return node != null && node.isWord;
    }

    boolean startsWith(String prefix) {
        return find(prefix) != null;
    }
}
```
:::

## LeetCode-এ অনুশীলন

- [208. Implement Trie (Prefix Tree)](https://leetcode.com/problems/implement-trie-prefix-tree/) (মাঝারি)
- [211. Design Add and Search Words Data Structure](https://leetcode.com/problems/design-add-and-search-words-data-structure/) (মাঝারি)
- [212. Word Search II](https://leetcode.com/problems/word-search-ii/) (কঠিন)

## রিভিশন

- অভিধানের পাতার সাথে trie-র মিল কী?
- ✓ না থাকলে কী সমস্যা?
- কখন set-ই ভালো?
