# ৪৪. NumPy ও Pandas

> **এই অধ্যায় শেষে পারবেন:** লাখ লাখ সারির ডেটা পড়তে, পরিষ্কার করতে, আর তা থেকে প্রশ্নের উত্তর বের করতে।
>
> **আগে জানা দরকার:** [লিস্ট](./lists), [ডিকশনারি](./dictionaries), [ফাইল (CSV)](./file-handling)

## গল্প দিয়ে শুরু

দোকানের এক বছরের ৩ লাখ বিক্রির CSV। Excel খুলতেই হাঁপাচ্ছে। মালিক জানতে চান: কোন শহরে কোন পণ্য সবচেয়ে বেশি চলে? লুপ আর ডিকশনারি দিয়েও হয়, তবে Pandas-এ লাগে তিন লাইন।

## সহজ করে ভাবুন

- **NumPy** হলো এক সারিতে দাঁড়ানো সৈন্যদল। "সবাই এক কদম এগোও", একটিই আদেশ, সবাই একসাথে। লিস্টে আপনি প্রত্যেকের কাছে গিয়ে আলাদা করে বলেন।
- **Pandas** হলো আদেশ মানা Excel: কলামের নাম আছে, আর প্রতিটি কাজ কোডে লেখা, তাই আবার চালানো যায়।

```bash
python -m pip install numpy pandas
```

## কোডে দেখি

### ১. NumPy: একসাথে সব

```python
import numpy as np

prices = np.array([100, 250, 80])
print(prices * 1.1)
print(prices[prices > 90], prices.mean().round(1))

table = np.array([[1, 2, 3], [4, 5, 6]])
print(table.shape, table.sum(axis=0), table.sum(axis=1))
```

```text [আউটপুট]
[110. 275.  88.]
[100 250] 143.3
(2, 3) [5 7 9] [ 6 15]
```

কোনো লুপ নেই। ভেতরে C-তে চলে, তাই বড় ডেটায় লিস্টের লুপের চেয়ে বহুগুণ দ্রুত। `axis=0` নিচের দিকে (প্রতি কলাম), `axis=1` পাশের দিকে (প্রতি সারি)।

### ২. Pandas: পড়া ও প্রথম দেখা

```python
from io import StringIO
import pandas as pd

csv = StringIO("""date,city,item,qty,price
2026-01-05,Dhaka,tea,3,10
2026-01-09,Khulna,cake,1,50
2026-02-02,Dhaka,cake,2,50
2026-02-11,dhaka ,tea,,10
2026-02-20,Khulna,tea,4,10
""")

sales = pd.read_csv(csv, parse_dates=["date"])   # বাস্তবে: pd.read_csv("sales.csv", ...)
print(sales.shape)
print(sales["qty"].isna().sum(), sales["city"].unique().tolist())
```

```text [আউটপুট]
(5, 5)
1 ['Dhaka', 'Khulna', 'dhaka ']
```

নতুন ডেটা পেলেই চারটি জিনিস দেখুন: `sales.head()`, `sales.info()`, `sales.describe()`, `sales.isna().sum()`। এখানেই ধরা পড়ল: একটি qty নেই, আর "dhaka " আলাদা শহর হয়ে আছে।

### ৩. পরিষ্কার

```python
sales["city"] = sales["city"].str.strip().str.title()
sales = sales.dropna(subset=["qty"])
sales["total"] = sales["qty"] * sales["price"]
print(sales[["city", "item", "total"]].to_string(index=False))
```

```text [আউটপুট]
  city item  total
 Dhaka  tea   30.0
Khulna cake   50.0
 Dhaka cake  100.0
Khulna  tea   40.0
```

বাস্তব কাজে সময়ের বড় অংশ যায় এখানেই। খালি মান বাদ দেবেন (`dropna`) না ভরবেন (`fillna(0)`), তা ব্যবসা বুঝে ঠিক করুন। "জানা নেই" আর "শূন্য" এক নয়।

### ৪. প্রশ্ন ও উত্তর

```python
print(sales.loc[sales["total"] >= 50, "item"].tolist())
print(sales.groupby("city")["total"].sum().to_dict())
print(sales.pivot_table(index="city", columns="item", values="total", aggfunc="sum"))
```

```text [আউটপুট]
['cake', 'cake']
{'Dhaka': 130.0, 'Khulna': 90.0}
item     cake   tea
city               
Dhaka   100.0  30.0
Khulna   50.0  40.0
```

`groupby` মানে তিন ধাপ: **ভাগ করো, হিসাব করো, জোড়া লাগাও**।

```mermaid
flowchart LR
    A["সব বিক্রি"] --> D["Dhaka<br/>30, 100"] --> D2["130"]
    A --> K["Khulna<br/>50, 40"] --> K2["90"]
    D2 --> R["ফল"]
    K2 --> R
```

### ৫. সময় ধরে

```python
monthly = sales.groupby(sales["date"].dt.strftime("%Y-%m"))["total"].sum()
print(monthly.to_dict())
```

```text [আউটপুট]
{'2026-01': 80.0, '2026-02': 140.0}
```

`monthly.plot(kind="bar")` দিলে গ্রাফ, [পরের অধ্যায়ে](./matplotlib) বিস্তারিত। দুই টেবিল জোড়া দিতে `sales.merge(products, on="item", how="left")`, SQL-এর JOIN-এর মতোই।

## বলুন তো, আউটপুট কী?

```python
a = np.array([1, 2, 3])
b = a[:2]
b[0] = 99
print(a)
```

::: details উত্তর দেখুন
```text [আউটপুট]
[99  2  3]
```
লিস্টের টুকরো কপি, NumPy-র টুকরো **একই মেমরির জানালা** (view)। আলাদা চাইলে `a[:2].copy()`।
:::

## সাধারণ ভুল

**১. সারি ধরে লুপ।** `for _, row in df.iterrows()` খুব ধীর। `df["qty"] * df["price"]` লিখুন।

**২. `and`/`or` দিয়ে শর্ত জোড়া।** `ValueError: The truth value of a Series is ambiguous`। লিখুন `df[(df.qty > 1) & (df.price < 20)]`, ব্র্যাকেট জরুরি।

**৩. দুই ধাপে বসানো।** `df[df.qty > 1]["price"] = 0` মূল টেবিলে বসে না। `df.loc[df.qty > 1, "price"] = 0`।

**৪. ফোন নম্বর সংখ্যা হয়ে যাওয়া।** `01712...`-এর সামনের শূন্য হারায়। `read_csv(..., dtype={"phone": str})`।

## পাঁচ লাইনে সারাংশ

1. লুপ নয়, পুরো কলামে একসাথে।
2. নতুন ডেটায় আগে `head`, `info`, `isna().sum()`।
3. বাছাই `df.loc[শর্ত, কলাম]`, শর্ত জোড়া `&` `|` দিয়ে।
4. `groupby`: ভাগ, হিসাব, জোড়া।
5. খালি মান মানে শূন্য নয়, ভেবে সিদ্ধান্ত নিন।

## নিজেকে যাচাই করুন

**১. গড় নিলে Pandas খালি মান কী করে?**

::: details উত্তর
বাদ দিয়ে গড় করে। ১০, খালি, ২০-এর গড় ১৫, ১০ নয়। তাই কয়টি খালি ছিল তা জানা জরুরি।
:::

**২. ১০ GB CSV, RAM ৮ GB।**

::: details উত্তর
`read_csv(..., usecols=[...], chunksize=100_000)` দিয়ে ভাগে ভাগে। অথবা Polars, DuckDB।
:::

## হাতে-কলমে

উপরের `sales` থেকে প্রতিটি শহরের **সবচেয়ে বেশি বিক্রি হওয়া** (টাকায়) পণ্য বের করুন।

::: details সমাধান
```python
totals = sales.groupby(["city", "item"], as_index=False)["total"].sum()
best = totals.loc[totals.groupby("city")["total"].idxmax()]
print(dict(zip(best["city"], best["item"])))
```

```text [আউটপুট]
{'Dhaka': 'cake', 'Khulna': 'cake'}
```
:::

## রিভিশন

- সৈন্যদলের তুলনায় vectorized হিসাব বোঝান।
- `groupby`-র তিন ধাপ?
- NumPy-র টুকরো বদলালে মূলটিও বদলায় কেন?
