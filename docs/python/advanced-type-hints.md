# ৩৫. Advanced Type Hint

> **এই অধ্যায় শেষে পারবেন:** লম্বা টাইপকে নাম দিতে, এক ফাংশনের কয়েক রকম ব্যবহার বোঝাতে, decorator-এর টাইপ ঠিক রাখতে, আর Python 3.14-এ hint কীভাবে চলে তা বুঝতে।
>
> **আগে জানা দরকার:** [Type Hint](./type-hints), [Decorator](./adv-decorators)

## গল্প দিয়ে শুরু

আপনি একটি সুন্দর `@log` decorator লিখলেন, সবাই ব্যবহার করছে। কিন্তু সেদিন থেকে editor আর কিছুই বলে না: কোন argument লাগে, কী ফেরত আসে, সব চুপ। Decorator-টি ফাংশনের **লেবেল ছিঁড়ে ফেলেছে**। কোড ঠিকই চলে, শুধু সাহায্য করার লোকটি অন্ধ হয়ে গেছে।

## সহজ করে ভাবুন: পার্সেলের কাগজ

আগের অধ্যায়ে hint ছিল ওষুধের লেবেল। এবার কুরিয়ারের পার্সেল ভাবুন। বাক্সটি নতুন প্যাকেটে ভরলেও (decorator) ভেতরে কী আছে তার কাগজটি নতুন প্যাকেটে **তুলে দিতে হয়**। এই অধ্যায়ের বেশিরভাগ টুলের কাজ সেটিই: তথ্য যেন পথে না হারায়।

## কোডে দেখি

### ১. লম্বা টাইপের নাম: type

```python
type Marks = dict[str, list[int]]
type Json = None | bool | int | float | str | list[Json] | dict[str, Json]

def averages(marks: Marks) -> dict[str, float]:
    return {name: sum(m) / len(m) for name, m in marks.items()}

print(averages({"রিনা": [80, 90]}))
print(Marks, Marks.__value__)
```

```text [আউটপুট]
{'রিনা': 85.0}
Marks dict[str, list[int]]
```

`type` লেখা যায় Python 3.12 থেকে। খেয়াল করুন, `Json` নিজের ভেতরেই নিজেকে ব্যবহার করছে; ডান পাশটি দরকারের আগে হিসাব হয় না বলে সমস্যা নেই। পুরোনো কোডে দেখবেন `Marks: TypeAlias = ...`।

### ২. দেখতে এক, মানে আলাদা: NewType

```python
from typing import NewType

UserId = NewType("UserId", int)
OrderId = NewType("OrderId", int)

def cancel(order: OrderId) -> str:
    return f"অর্ডার {order} বাতিল"

print(cancel(OrderId(55)), type(UserId(7)))
```

```text [আউটপুট]
অর্ডার 55 বাতিল <class 'int'>
```

`cancel(UserId(7))` লিখলে checker আটকাবে, যদিও দুটোই ভেতরে `int`। `type`-এর নাম শুধু ডাকনাম, `NewType` আলাদা পরিচয়।

### ৩. এক ফাংশন, কয়েক রকম চুক্তি: overload

`find("5")` একটি জিনিস দেয়, `find(["5", "6"])` দেয় লিস্ট। শুধু `str | list[str]` লিখলে যে ডাকছে সে জানে না কোনটি পাবে:

```python
from typing import overload

@overload
def find(key: str) -> str: ...
@overload
def find(key: list[str]) -> list[str]: ...

def find(key):
    if isinstance(key, list):
        return [find(k) for k in key]
    return f"পণ্য-{key}"

print(find("5"), find(["5", "6"]))
```

```text [আউটপুট]
পণ্য-5 ['পণ্য-5', 'পণ্য-6']
```

`@overload` দেওয়া অংশগুলো শুধু checker-এর জন্য, চালানোর সময় শেষ `def`-টিই থাকে। কাজ আলাদা হলে overload নয়, দুটি আলাদা ফাংশন লিখুন।

### ৪. Decorator-এ কাগজ তুলে দেওয়া: ParamSpec

```python
from collections.abc import Callable
from functools import wraps

def log[**P, R](func: Callable[P, R]) -> Callable[P, R]:
    @wraps(func)
    def wrapper(*args: P.args, **kwargs: P.kwargs) -> R:
        print("ডাকা হলো:", func.__name__)
        return func(*args, **kwargs)
    return wrapper

@log
def add(a: int, b: int) -> int:
    return a + b

print(add(2, 3))
```

```text [আউটপুট]
ডাকা হলো: add
5
```

`**P` মানে "ফাংশনটির সব argument, যেমন আছে তেমন", `R` মানে ফেরতের টাইপ। এখন `add("2", 3)` লিখলে `mypy` আবার ধরে:

```text
error: Argument 1 to "add" has incompatible type "str"; expected "int"  [arg-type]
```

3.12-র আগে লিখতে হতো `P = ParamSpec("P")`, `R = TypeVar("R")`।

### ৫. নিজের পরীক্ষক ফাংশন: TypeIs

```python
from typing import TypeIs

def is_text_list(value: object) -> TypeIs[list[str]]:
    return isinstance(value, list) and all(isinstance(v, str) for v in value)

def show(value: object) -> str:
    if is_text_list(value):
        return ", ".join(value)      # checker জানে: list[str]
    return "লেখার লিস্ট নয়"

print(show(["চা", "কেক"]), "|", show([1, 2]))
```

```text [আউটপুট]
চা, কেক | লেখার লিস্ট নয়
```

`-> bool` লিখলে checker `if`-এর ভেতরে কিছুই শিখত না। `TypeIs` আছে 3.13 থেকে; আগের সংস্করণে এর কাছাকাছি জিনিস `TypeGuard`।

### ৬. বদলানো নিষেধ, আর সব দিক সামলানো

```python
from typing import Final, Literal, assert_never

MAX_ITEMS: Final = 50
type Status = Literal["new", "paid"]

def label(status: Status) -> str:
    match status:
        case "new":
            return "নতুন"
        case "paid":
            return "টাকা দেওয়া"
        case _:
            assert_never(status)

print(MAX_ITEMS, label("paid"))
```

```text [আউটপুট]
50 টাকা দেওয়া
```

কাল কেউ `Status`-এ `"sent"` যোগ করল, কিন্তু `label` বদলাতে ভুলে গেল। `mypy` তখন `assert_never` লাইনেই ধরবে। `Final` আবার বসালেও checker আপত্তি করে, Python নিজে করে না।

### ৭. Hint-এর গায়ে বাড়তি তথ্য: Annotated

```python
from typing import Annotated, get_type_hints

def discount(price: int, percent: Annotated[int, "০ থেকে ১০০"]) -> float:
    return price * (100 - percent) / 100

hints = get_type_hints(discount, include_extras=True)
print(hints["percent"].__metadata__)
```

```text [আউটপুট]
('০ থেকে ১০০',)
```

Python-এর কাছে এটি সাধারণ `int`। কিন্তু FastAPI আর Pydantic ওই বাড়তি অংশ পড়ে যাচাই করে: `Annotated[int, Field(ge=0, le=100)]`।

### ৮. Hint কখন হিসাব হয় (3.14-এর বদল)

```python
class Node:
    def __init__(self, value: int, next: Node | None = None):
        self.value = value
        self.next = next

print(Node(1, Node(2)).next.value)
```

```text [আউটপুট]
2
```

`Node` class-টি তখনো তৈরি শেষ হয়নি, তবু ভেতরে `Node` লেখা গেল! Python 3.14-এ annotation **দরকারের আগে হিসাব হয় না**। 3.13 বা আগে এখানেই `NameError` আসত, তাই লিখতে হতো `"Node | None"` (উদ্ধৃতি চিহ্নে) অথবা ফাইলের উপরে `from __future__ import annotations`।

নিজে hint পড়তে চাইলে সরাসরি `__annotations__` নয়, `annotationlib`:

```python
from annotationlib import Format, get_annotations

def send(to: PaoaJabeNa) -> None: ...

print(get_annotations(send, format=Format.STRING))
try:
    get_annotations(send)
except NameError as error:
    print(error)
```

```text [আউটপুট]
{'to': 'PaoaJabeNa', 'return': 'None'}
name 'PaoaJabeNa' is not defined
```

নামটি যে নেই, তা ধরা পড়েছে শুধু **পড়তে গিয়ে**, ফাংশন বানানোর সময় নয়।

## বলুন তো, আউটপুট কী?

```python
from typing import cast

number = cast(int, "১০")
print(number, type(number).__name__)
```

::: details উত্তর দেখুন
```text [আউটপুট]
১০ str
```
`cast` কিছুই বদলায় না, শুধু checker-কে বলে "আমার কথা বিশ্বাস করো"। মিথ্যা বললে error আসবে পরে, অন্য কোথাও। যাচাই চাইলে `isinstance`।
:::

## সাধারণ ভুল

**১. `cast` আর `# type: ignore` দিয়ে checker-কে চুপ করানো।** ব্যথার কারণ না খুঁজে ব্যথার ওষুধ। শেষ উপায় হিসেবে রাখুন, পাশে কারণ লিখুন।

**২. `@overload`-এর পর আসল ফাংশন না লেখা।** চালালে `NotImplementedError` আসে।

**৩. ছোট স্ক্রিপ্টে এত কিছু।** এই অধ্যায়ের টুল মূলত লাইব্রেরি ও বড় প্রজেক্টের জন্য। আগের অধ্যায়টুকুতেই বেশিরভাগ কোড চলে যায়।

**৪. পুরোনো Python-এ নতুন লেখা।** `type X = ...` আর `def f[T]` 3.11-তে `SyntaxError`। প্রজেক্টের `requires-python` দেখুন।

## পাঁচ লাইনে সারাংশ

1. `type` দেয় ডাকনাম, `NewType` দেয় আলাদা পরিচয়।
2. Input অনুযায়ী ফেরত বদলালে `@overload`।
3. Decorator-এ `[**P, R]`, নাহলে লেবেল হারায়।
4. নিজের পরীক্ষকে `TypeIs`, সব দিক ধরতে `assert_never`।
5. 3.14 থেকে annotation দরকারের সময় হিসাব হয়।

## নিজেকে যাচাই করুন

**১. `type Taka = int` আর `Taka = NewType("Taka", int)`: কোনটি টাকা আর পয়সা গুলিয়ে ফেলা ঠেকাবে?**

::: details উত্তর
`NewType`। প্রথমটিতে `Taka` আর `int` checker-এর কাছে একই জিনিস।
:::

**২. Decorator-এ `Callable[..., R]` লিখলে কী হারায়?**

::: details উত্তর
Argument-এর তথ্য। `...` মানে "যা খুশি দাও", তাই ভুল argument আর ধরা পড়ে না। ফেরতের টাইপ ঠিক থাকে।
:::

## হাতে-কলমে

`@retry(times=3)` লিখুন যা ব্যর্থ হলে আবার চেষ্টা করে, আর টাইপ অক্ষত রাখে।

::: details সমাধান
```python
def retry[**P, R](times: int) -> Callable[[Callable[P, R]], Callable[P, R]]:
    def decorate(func: Callable[P, R]) -> Callable[P, R]:
        @wraps(func)
        def wrapper(*args: P.args, **kwargs: P.kwargs) -> R:
            for left in range(times - 1, 0, -1):
                try:
                    return func(*args, **kwargs)
                except ConnectionError:
                    print("আবার চেষ্টা, বাকি", left)
            return func(*args, **kwargs)
        return wrapper
    return decorate

answers = iter([False, False, True])

@retry(times=3)
def fetch(url: str) -> str:
    if not next(answers):
        raise ConnectionError
    return f"{url} পাওয়া গেছে"

print(fetch("a.com"))
```

```text [আউটপুট]
আবার চেষ্টা, বাকি 2
আবার চেষ্টা, বাকি 1
a.com পাওয়া গেছে
```
শেষ চেষ্টাটি `try`-এর বাইরে, তাই সেটিও ব্যর্থ হলে আসল error-টিই উপরে যায়।
:::

## রিভিশন

- Decorator কীভাবে লেবেল ছিঁড়ে ফেলে, কী দিয়ে জোড়া লাগে?
- `overload` কখন নেবেন, কখন দুটি আলাদা ফাংশন?
- 3.14-এ class-এর ভেতরে নিজের নাম লেখা যায় কেন?
