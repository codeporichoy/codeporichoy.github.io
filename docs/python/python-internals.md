# ৫৭. Python ভেতরে কীভাবে চলে

> **এই অধ্যায় শেষে পারবেন:** Enter চাপার পর আপনার কোডের কী হয় তা ধাপে ধাপে বলতে, bytecode পড়ে "এটা এমন কেন" প্রশ্নের উত্তর বের করতে, আর `import` কীভাবে কাজ করে তা কাজে লাগাতে।
>
> **আগে জানা দরকার:** [Module ও Package](./modules-packages), [Performance](./performance), [Thread ও Process](./concurrency)

## গল্প দিয়ে শুরু

দুজন তর্ক করছেন। একজন বলেন "`count += 1` এক লাইন, thread-এ নিরাপদ।" অন্যজন বলেন "না।" তর্ক চলতেই পারে। অথবা এক মিনিটে Python-কেই জিজ্ঞেস করা যায়, সে ভেতরে আসলে কী করে।

## সহজ করে ভাবুন: রেসিপি থেকে রান্না

আপনি রেসিপি লেখেন বাংলায়। সহকারী আগে সেটি ভেঙে ছোট ছোট নির্দেশ বানান: "পেঁয়াজ নাও", "কাটো", "কড়াইয়ে দাও"। রাঁধুনি শুধু ওই ছোট নির্দেশই মানেন। পরদিন একই রেসিপি এলে সহকারী আর ভাঙেন না, আগের কাগজটিই দেন।

```mermaid
flowchart TD
    S["আপনার কোড<br/>.py"] --> A["AST<br/>বাক্যের গঠন"]
    A --> B["Bytecode<br/>ছোট নির্দেশ"]
    B --> V["Interpreter<br/>একটি একটি করে চালায়"]
    B -. "import করলে জমা" .-> C["__pycache__/*.pyc"]
    V -. "চালু থাকলে, বারবার চলা অংশ" .-> J["JIT<br/>machine code"]
```

তাই Python-কে শুধু "interpreted" বললে অর্ধেক বলা হয়। আগে compile হয় **bytecode**-এ, তারপর সেটি চলে।

::: tip
এই অধ্যায় সবচেয়ে চেনা Python, অর্থাৎ **CPython** নিয়ে। Bytecode-এর নাম সংস্করণভেদে বদলায়, এখানকার আউটপুট 3.14-এর। নাম মুখস্থ করবেন না, ধারণাটি নিন।
:::

## কোডে দেখি

### ১. বাক্যের গঠন: AST

```python
import ast

tree = ast.parse("2 + 3 * 4", mode="eval")
print(type(tree.body.op).__name__)
print(type(tree.body.right.op).__name__)
```

```text [আউটপুট]
Add
Mult
```

সবচেয়ে বাইরে `Add`, তার ডান পাশে `Mult`। "গুণ আগে" নিয়মটি এই গাছেই লেখা। Ruff, mypy, Black-এর মতো টুল কোড না চালিয়েই এমন গাছ পড়ে ভুল ধরে।

### ২. ছোট নির্দেশ: dis

```python
import dis

count = 0

def increase():
    global count
    count += 1

for step in dis.Bytecode(increase):
    print(f"{step.opname} {step.argrepr}".strip())
```

```text [আউটপুট]
RESUME
LOAD_GLOBAL count
LOAD_SMALL_INT
BINARY_OP +=
STORE_GLOBAL count
LOAD_CONST None
RETURN_VALUE
```

তর্কের উত্তর এখানেই: **পড়ো** (`LOAD_GLOBAL`), **যোগ করো** (`BINARY_OP`), **লেখো** (`STORE_GLOBAL`)। আলাদা আলাদা ধাপ, তাই মাঝখানে অন্য thread ঢুকতে পারে। এজন্যই [Lock](./concurrency) লাগে।

Terminal থেকে পুরো ফাইল দেখতে: `python -m dis file.py`।

### ৩. Python আগেই যা হিসাব করে রাখে

```python
code = compile("seconds = 24 * 60 * 60", "demo", "exec")
print(86400 in code.co_consts)
```

```text [আউটপুট]
True
```

গুণটি চালানোর সময় হয় না, compile-এর সময়েই হয়ে গেছে। তাই `86400` না লিখে `24 * 60 * 60` লিখুন: পড়তে সহজ, গতি একই।

### ৪. চলতে চলতে শেখা, আর JIT

- **Python 3.11 থেকে:** একই লাইন বারবার একই টাইপ পেলে interpreter ওই নির্দেশের দ্রুত সংস্করণ বসায় (`int + int`-এর জন্য আলাদা)। এর নাম **specializing adaptive interpreter**, নিজে থেকেই চালু।
- **JIT:** আরও এক ধাপ, সবচেয়ে বেশি চলা অংশকে সরাসরি machine code করা। 3.13-এ এসেছে, 3.14-এও **পরীক্ষামূলক** ও ডিফল্টে বন্ধ। আপনার build-এ থাকলে `PYTHON_JIT=1` দিয়ে চালু হয়।

```python [চালাবেন না]
import sys

print(sys._jit.is_available())   # এই build-এ JIT আছে কি না (3.14+)
print(sys._jit.is_enabled())     # চালু কি না
```

আজকের কাজে JIT-এর ভরসায় থাকবেন না। বড় লাভ এখনও [ঠিক পাত্র ও ঠিক কৌশলে](./performance)।

### ৫. import আসলে কী করে

```python
import sys
from pathlib import Path

Path("greeting.py").write_text('print("মডিউল চলছে")\nword = "সালাম"\n', encoding="utf-8")
sys.path.insert(0, ".")

import greeting
import greeting

print("greeting" in sys.modules, greeting.word)
```

```text [আউটপুট]
মডিউল চলছে
True সালাম
```

দুবার import, কিন্তু "মডিউল চলছে" একবার। ধাপগুলো:

1. `sys.modules`-এ আছে? থাকলে সেটিই দাও, শেষ।
2. না থাকলে `sys.path`-এর ফোল্ডারগুলোয় খোঁজো।
3. কোড একবার চালাও, আর `sys.modules`-এ রেখে দাও।

`__pycache__`-এর `.pyc` ফাইল হলো জমা রাখা bytecode। এতে পরেরবার **শুরু** দ্রুত হয়, চলার গতি বাড়ে না। মুছে ফেললেও ক্ষতি নেই, Git-এ দেবেন না।

### ৬. নাম জেনে চালানোর সময় import: importlib

```python
import importlib

def load_exporter(kind):
    allowed = {"json", "csv"}
    if kind not in allowed:
        raise ValueError(f"অচেনা ধরন: {kind}")
    return importlib.import_module(kind)

print(load_exporter("json").dumps({"চা": 10}, ensure_ascii=False))
```

```text [আউটপুট]
{"চা": 10}
```

Plugin ব্যবস্থা এভাবেই চলে: Django `settings.py`-তে লেখা অ্যাপের নাম পড়ে import করে। নাম বাইরে থেকে এলে **অনুমোদিত তালিকা** রাখুন, কারণ import মানেই সেই ফাইলের কোড চালানো।

### ৭. C-তে লেখা অংশ

`len`, `sorted`, `dict`, আর NumPy-র ভেতরটা C-তে লেখা। তাই একটি `sum(numbers)` আপনার নিজের লুপের চেয়ে দ্রুত: লুপটি প্রতিটি সংখ্যায় কয়েকটি bytecode চালায়, `sum` চালায় একটি ডাক। নিজের C কোড ডাকার উদাহরণ [Performance](./performance) অধ্যায়ে।

## বলুন তো, আউটপুট কী?

```python
def show():
    print(total)
    total = 5

try:
    show()
except UnboundLocalError:
    print("মান বসানোর আগেই পড়া")

print(show.__code__.co_varnames)
```

::: details উত্তর দেখুন
```text [আউটপুট]
মান বসানোর আগেই পড়া
('total',)
```
ফাংশনটি **চলার আগে**, compile-এর সময়ই Python দেখেছে ভেতরে `total = ...` আছে, আর ঠিক করেছে `total` এখানে local। বাইরে `total` থাকলেও প্রথম লাইনে সেটি আর দেখা হতো না।
:::

## সাধারণ ভুল

**১. Bytecode গুনে কোড "দ্রুত" করা।** নির্দেশ কম মানেই দ্রুত নয়, একেকটির খরচ আলাদা। গতি জানতে `timeit`।

**২. বদলানো মডিউল আবার `import` করা।** REPL বা Jupyter-এ পুরনোটিই থাকে। `importlib.reload(module)`, অথবা নতুন করে চালু করুন। `from x import y` দিয়ে আনা পুরনো নাম `reload`-এও বদলায় না।

**৩. Circular import।** `a.py` চায় `b`, `b.py` চায় `a`। অর্ধেক তৈরি মডিউল পাওয়া যায়, তাই `partially initialized module`। মিলের অংশটি তৃতীয় ফাইলে নিন।

**৪. `.pyc` দিলে কোড গোপন থাকে ভাবা।** Bytecode থেকে প্রায় পুরো কোডই ফেরত আনা যায়।

## পাঁচ লাইনে সারাংশ

1. কোড → AST → bytecode → interpreter।
2. এক লাইন মানে এক ধাপ নয়, `dis` দিয়ে দেখুন।
3. JIT এখনও পরীক্ষামূলক, ডিফল্টে বন্ধ।
4. মডিউল একবারই চলে, তারপর `sys.modules` থেকে আসে।
5. নাম জেনে import করতে `importlib`, সাথে অনুমোদিত তালিকা।

## নিজেকে যাচাই করুন

**১. ফাংশনের ভেতরের ভ্যারিয়েবল global-এর চেয়ে দ্রুত পড়া যায় কেন?**

::: details উত্তর
Local থাকে নির্দিষ্ট নম্বরের ঘরে, সরাসরি তোলা যায় (`LOAD_FAST`)। Global খুঁজতে হয় নাম ধরে ডিকশনারিতে (`LOAD_GLOBAL`)। নতুন Python-এ পার্থক্য অনেক কমেছে।
:::

**২. `python app.py` চালালে `app.py`-র `.pyc` তৈরি হয় না কেন?**

::: details উত্তর
জমা রাখা হয় শুধু **import করা** মডিউল। মূল ফাইল প্রতিবার নতুন করে compile হয়।
:::

## হাতে-কলমে

একটি ফাংশন লিখুন, যা কোড **না চালিয়ে** বলে দেয় তার ভেতরে কোন কোন ফাংশন তৈরি হয়েছে।

::: details ইঙ্গিত
`ast.parse` দিয়ে গাছ, `ast.walk` দিয়ে সব ডাল। `ast.FunctionDef` খুঁজুন।
:::

::: details সমাধান
```python
def function_names(source):
    tree = ast.parse(source)
    return [node.name for node in ast.walk(tree) if isinstance(node, ast.FunctionDef)]

source = """
def add(a, b):
    return a + b

def greet():
    print("চললে এটি দেখা যেত")

greet()
"""
print(function_names(source))
```

```text [আউটপুট]
['add', 'greet']
```
"চললে এটি দেখা যেত" আসেনি, কারণ কোড শুধু পড়া হয়েছে। নিজের লেখা প্রথম ছোট linter! `async def` ধরতে `ast.AsyncFunctionDef`-ও যোগ করুন।
:::

## রিভিশন

- রেসিপির গল্পে bytecode কোনটি, `.pyc` কোনটি?
- `count += 1` কেন thread-এ নিরাপদ নয়, ধাপ ধরে বলুন।
- দুবার import করলে কোড একবার চলে কেন?
