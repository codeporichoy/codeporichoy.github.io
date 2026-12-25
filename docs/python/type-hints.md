# ৩৪. Type Hint: টাইপ লিখে রাখা

> **এই অধ্যায় শেষে পারবেন:** কোডে টাইপ লিখে প্রোগ্রাম চালানোর আগেই অনেক ভুল ধরতে।
>
> **আগে জানা দরকার:** [ফাংশন](./functions), [ক্লাস ও অবজেক্ট](./oop-basics)

## গল্প দিয়ে শুরু

সহকর্মীর ফাংশন: `def create_user(data):`। `data` কী? ডিকশনারি? কোন চাবি? ফেরত কী আসে? জানতে ভেতরের ৮০ লাইন পড়তে হলো। অথচ এক লাইনেই লেখা যেত।

## সহজ করে ভাবুন: ওষুধের লেবেল

লেবেল ছাড়াও ওষুধ কাজ করে। কিন্তু লেবেল থাকলে ভুল বোতল হাতে নেওয়ার আগেই ধরা পড়ে। Type hint হলো লেবেল। Python নিজে এটি **যাচাই করে না**, যাচাই করে আপনার editor আর `mypy`-র মতো টুল।

## কোডে দেখি

### ১. মূল লেখা

```python
def total(prices: list[float], vat: float = 0.15) -> float:
    return sum(prices) * (1 + vat)

count: int = 0
prices_by_item: dict[str, int] = {"চা": 10}
point: tuple[float, float] = (23.8, 90.4)

print(total([100, 200], vat=0.1))
```

```text [আউটপুট]
330.0
```

`-> float` মানে কী ফেরত আসবে। কিছু না ফেরালে `-> None`।

### ২. "হয়তো নেই": | None

```python
def find_price(item: str) -> int | None:
    return prices_by_item.get(item)

price = find_price("কেক")
if price is not None:
    print(price + 5)
else:
    print("নেই")
```

```text [আউটপুট]
নেই
```

`int | None` হলো সবচেয়ে কাজের hint: checker আপনাকে মনে করিয়ে দেয় `None` সামলাতে। পুরনো কোডে একই জিনিস `Optional[int]`।

### ৩. টাইপ checker চালানো

`shop.py`:

```python [চালাবেন না]
def total(prices: list[float]) -> float:
    return sum(prices)

total("100")
```

```bash
python -m pip install mypy
mypy shop.py
```

```text
shop.py:4: error: Argument 1 to "total" has incompatible type "str"; expected "list[float]"  [arg-type]
```

প্রোগ্রাম না চালিয়েই ভুল ধরা পড়ল। VS Code-এর Python extension-এও টাইপ যাচাই চালু করা যায় (`python.analysis.typeCheckingMode`)।

### ৪. ডিকশনারির গঠন, নির্দিষ্ট কয়েকটি মান

```python
from typing import Literal, TypedDict

class Order(TypedDict):
    item: str
    qty: int
    status: Literal["new", "paid", "sent"]

def describe(order: Order) -> str:
    return f"{order['item']} x{order['qty']} ({order['status']})"

print(describe({"item": "চা", "qty": 2, "status": "paid"}))
```

```text [আউটপুট]
চা x2 (paid)
```

`"status": "piad"` লিখলে checker ধরবে। JSON-এর মতো ডেটায় খুব কাজের।

### ৫. Duck typing-এর hint: Protocol

```python
from collections.abc import Callable, Iterable
from typing import Protocol

class Payable(Protocol):
    def pay(self, amount: int) -> str: ...

class Cash:
    def pay(self, amount: int) -> str:
        return f"নগদ {amount}"

def checkout(method: Payable, amount: int) -> str:
    return method.pay(amount)

def apply_all(items: Iterable[int], func: Callable[[int], int]) -> list[int]:
    return [func(i) for i in items]

print(checkout(Cash(), 50), apply_all((1, 2), lambda n: n + 1))
```

```text [আউটপুট]
নগদ 50 [2, 3]
```

`Cash` কোথাও বলেনি যে সে `Payable`। `pay` ঠিকঠাক থাকলেই চলে। Parameter-এ উদার হোন (`Iterable`), ফেরতে নির্দিষ্ট (`list`)।

### ৬. যেকোনো টাইপ, কিন্তু একই: generic

```python
def first[T](items: list[T]) -> T:
    return items[0]

print(first(["ক", "খ"]), first([1, 2]))
```

```text [আউটপুট]
ক 1
```

"যে টাইপের লিস্ট দেবেন, সেই টাইপই ফেরত।" এই লেখা Python 3.12 থেকে; আগে `TypeVar` লাগত।

### ৭. নিজের generic class, আর Self

```python
from typing import Self

class Stack[T]:
    def __init__(self) -> None:
        self._items: list[T] = []

    def push(self, item: T) -> Self:
        self._items.append(item)
        return self

    def pop(self) -> T:
        return self._items.pop()

numbers = Stack[int]().push(1).push(2)
print(numbers.pop() + 10)
```

```text [আউটপুট]
12
```

`Stack[int]` লেখায় checker জানে `pop()` থেকে `int` আসবে। `numbers.push("x")` লিখলে `mypy` ধরে: `incompatible type "str"; expected "int"`। `Self` মানে "যে class-এর object, সেটিই ফেরত", তাই সন্তান class-এও ঠিক থাকে।

T-কে সীমাবদ্ধ করা যায়, আর পুরনো কোডে একই জিনিস `TypeVar` দিয়ে লেখা:

```python
from typing import TypeVar

def larger[N: (int, float)](a: N, b: N) -> N:      # 3.12+
    return a if a > b else b

M = TypeVar("M", int, float)

def larger_old(a: M, b: M) -> M:                   # আগের লেখা, মানে একই
    return a if a > b else b

print(larger(3, 8), larger_old(2.5, 1.0))
```

```text [আউটপুট]
8 2.5
```

`[N: (int, float)]` মানে শুধু এই দুটির একটি। `[T: Animal]` লিখলে মানে `Animal` বা তার সন্তান।

লম্বা টাইপের নাম, `@overload`, decorator-এর টাইপ আর 3.14-এর বদল আছে [পরের অধ্যায়ে](./advanced-type-hints)।

## বলুন তো, আউটপুট কী?

```python
def double(n: int) -> int:
    return n * 2

print(double("হা"))
```

::: details উত্তর দেখুন
```text [আউটপুট]
হাহা
```
Error নেই! Python চালানোর সময় hint মানে না। ধরবে `mypy`। বাইরের ডেটা (ফর্ম, API) যাচাই করতে `pydantic` বা নিজের `if` লাগবে।
:::

## সাধারণ ভুল

**১. Hint-কে যাচাই ভাবা।** উপরের ধাঁধা।

**২. সবখানে `Any`।** `Any` মানে "যাচাই কোরো না", আর এটি ছড়ায়। সত্যিই অজানা হলে `object` লিখে `isinstance` দিয়ে দেখুন।

**৩. স্পষ্ট জিনিসেও লেখা।** `name: str = "রিনা"` অকারণ। ফাংশনের সীমানায় (parameter, return) লিখুন, ভেতরে দরকার হলে।

**৪. পুরনো কোডে একদিনে সব।** সবচেয়ে বেশি ব্যবহার হওয়া ফাংশন থেকে শুরু করুন।

## পাঁচ লাইনে সারাংশ

1. `def f(x: int) -> str:` হলো ফাংশনের লেবেল।
2. Python যাচাই করে না, `mypy` বা editor করে।
3. না থাকতে পারলে `| None`, আর তা সামলান।
4. গঠন লিখতে `TypedDict` বা `dataclass`; কয়েকটি মান `Literal`।
5. "এই method থাকলেই হবে" মানে `Protocol`।

## নিজেকে যাচাই করুন

**১. `list[int | str]` আর `list[int] | list[str]` এর পার্থক্য?**

::: details উত্তর
প্রথমটি মেশানো লিস্ট হতে পারে `[1, "a"]`। দ্বিতীয়টি পুরোটাই int, অথবা পুরোটাই str।
:::

**২. `def f(items: list = None)` এ hint-এর সমস্যা?**

::: details উত্তর
`None` তো `list` নয়। ঠিক: `items: list[str] | None = None`।
:::

## হাতে-কলমে

Hint বসান: একটি ফাংশন যা ছাত্রের নাম-নম্বরের ডিকশনারি নেয়, আর সেরা ছাত্রের নাম দেয়, অথবা খালি হলে `None`।

::: details সমাধান
```python
def top_student(marks: dict[str, int]) -> str | None:
    if not marks:
        return None
    return max(marks, key=lambda name: marks[name])

print(top_student({"রিনা": 91, "মিতা": 95}), top_student({}))
```

```text [আউটপুট]
মিতা None
```
:::

## রিভিশন

- ওষুধের লেবেলের তুলনাটি কোথায় খাটে?
- `| None` লিখলে কী সুবিধা?
- Protocol আর abstract class-এর পার্থক্য?
