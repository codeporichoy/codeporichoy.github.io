# ৪৩. Matplotlib: ডেটা থেকে Chart

> **এই অধ্যায় শেষে পারবেন:** ডেটা দেখে ঠিক chart বাছতে, পরিষ্কার করে আঁকতে, আর রিপোর্টে দেওয়ার মতো ছবি হিসেবে রাখতে।
>
> **আগে জানা দরকার:** [NumPy ও Pandas](./data-processing)

## গল্প দিয়ে শুরু

মিটিংয়ে ১২ মাসের বিক্রির টেবিল দেখালেন। সবাই চুপচাপ সংখ্যা পড়ছেন। পরের মিটিংয়ে একই ডেটা একটি রেখায়। তিন সেকেন্ডে একজন বললেন, "জুনে কী হয়েছিল?" সংখ্যা একই, কিন্তু চোখ এবার **গল্পটি** দেখতে পেয়েছে।

## সহজ করে ভাবুন: ফ্রেম আর কাগজ

ছবি আঁকতে লাগে একটি ফ্রেম, তার ভেতরে কাগজ।

- **Figure** হলো পুরো ফ্রেম: মাপ, আর ফাইলে রাখা।
- **Axes** হলো ভেতরের একটি কাগজ: আঁকা, শিরোনাম, দুই দিকের নাম। এক ফ্রেমে কয়েকটি কাগজও থাকতে পারে।

প্রায় সব কোড একই তিন ধাপ: **কাগজ নাও, আঁকো, রাখো।**

## কোডে দেখি

```bash
python -m pip install matplotlib
```

### ১. সময়ের সাথে বদল: line

```python
import matplotlib
matplotlib.use("Agg")   # জানালা নয়, শুধু ফাইলে আঁকবে
import matplotlib.pyplot as plt

months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun"]
sales = [120, 135, 150, 148, 170, 95]

fig, ax = plt.subplots(figsize=(7, 3.5))
ax.plot(months, sales, marker="o")
ax.set_title("Monthly sales dropped sharply in June")
ax.set_ylabel("Sales (thousand taka)")
ax.set_ylim(bottom=0)
fig.savefig("sales.png", dpi=150, bbox_inches="tight")
plt.close(fig)
```

![মাসভিত্তিক বিক্রির রেখা, জুনে হঠাৎ কমেছে](/images/python/sales.png)

- `plt.subplots()` ফ্রেম (`fig`) আর কাগজ (`ax`) দুটোই দেয়।
- শিরোনামে শুধু "Monthly sales" নয়, **কী দেখতে হবে তা** লিখুন।
- `savefig` ফাইলের শেষ অংশ দেখে ধরন ঠিক করে: `.png`, `.svg`, `.pdf`।
- জানালায় দেখতে `matplotlib.use("Agg")` বাদ দিয়ে শেষে `plt.show()`। Jupyter-এ দুটির কোনোটিই লাগে না।

### ২. তুলনা: bar

```python
items = {"Tea": 340, "Cake": 90, "Coffee": 210, "Biscuit": 400}
ordered = dict(sorted(items.items(), key=lambda pair: pair[1]))

fig, ax = plt.subplots(figsize=(7, 3))
bars = ax.barh(ordered.keys(), ordered.values(), color="#9aa5b1")
bars[-1].set_color("#d9480f")
ax.bar_label(bars, padding=4)
ax.spines[["top", "right"]].set_visible(False)
ax.set_title("Biscuit sells the most")
fig.savefig("items.png", dpi=150, bbox_inches="tight")
plt.close(fig)
```

![পণ্যভিত্তিক বিক্রির bar chart, বিস্কুট সবচেয়ে উপরে](/images/python/items.png)

তিনটি ছোট কৌশল: আগে **সাজান**, একটিকেই **রঙ** দিন, আর সংখ্যা পাশে লিখে দিন। নাম লম্বা হলে শোয়ানো bar (`barh`) পড়তে সহজ।

### ৩. ছড়ানো আর সম্পর্ক: hist ও scatter

```python
import numpy as np

rng = np.random.default_rng(7)
minutes = rng.normal(35, 8, 300)
distance = rng.uniform(1, 10, 80)
charge = 40 + 12 * distance + rng.normal(0, 8, 80)

fig, (left, right) = plt.subplots(1, 2, figsize=(9, 3.5), layout="constrained")
left.hist(minutes, bins=20)
left.set(title="Most deliveries take 25-45 minutes", xlabel="Minutes", ylabel="Orders")
right.scatter(distance, charge, alpha=0.6)
right.set(title="Charge grows with distance", xlabel="Distance (km)", ylabel="Charge (taka)")
fig.savefig("delivery.png", dpi=150)
plt.close(fig)
```

![বাঁয়ে ডেলিভারির সময়ের histogram, ডানে দূরত্ব ও খরচের scatter](/images/python/delivery.png)

`plt.subplots(1, 2)` মানে এক সারিতে দুটি কাগজ। `layout="constrained"` লেখা একটার উপর আরেকটা উঠতে দেয় না।

### ৪. Pandas থেকে সরাসরি

```python
import pandas as pd

table = pd.DataFrame({"2025": [100, 130], "2026": [140, 125]}, index=["Dhaka", "Khulna"])
ax = table.plot(kind="bar", rot=0, figsize=(6, 3.5), title="Sales by city")
ax.set_ylabel("Sales")
ax.figure.savefig("city.png", dpi=150, bbox_inches="tight")
print([text.get_text() for text in ax.get_legend().get_texts()])
plt.close(ax.figure)
```

```text [আউটপুট]
['2025', '2026']
```

Pandas ভেতরে Matplotlib-ই ডাকে, আর একই `ax` ফেরত দেয়। তাই দ্রুত আঁকুন Pandas দিয়ে, তারপর সাজান `ax` দিয়ে।

### ৫. কোন প্রশ্নে কোন chart

| প্রশ্ন | Chart | কোড |
| --- | --- | --- |
| সময়ের সাথে কীভাবে বদলাল? | রেখা | `ax.plot` |
| কোনটি বেশি? | bar | `ax.bar`, `ax.barh` |
| মানগুলো কীভাবে ছড়িয়ে? | histogram | `ax.hist` |
| দুটির মধ্যে সম্পর্ক আছে? | scatter | `ax.scatter` |
| মোটের কত অংশ? | সাজানো bar | `ax.barh` |

Pie chart-এ কাছাকাছি দুটি টুকরোর কোনটি বড় চোখে ধরা যায় না, তাই bar নিরাপদ।

## বলুন তো, সমস্যা কোথায়?

বিক্রি ৯৮ থেকে ১০০ হয়েছে। Bar chart-এ লেখা হলো `ax.set_ylim(97, 101)`।

::: details উত্তর দেখুন
দ্বিতীয় bar-টি **তিন গুণ লম্বা** দেখাবে, অথচ বেড়েছে মাত্র ২%। Bar-এর দৈর্ঘ্যই মান, তাই bar chart সবসময় শূন্য থেকে শুরু। রেখায় দরকার হলে অন্য জায়গা থেকে শুরু করা যায়, তবে তা স্পষ্ট করে লিখুন।
:::

## সাধারণ ভুল

**১. `plt.show()`-এর পরে `savefig`।** জানালা বন্ধ হলে প্রায়ই খালি ছবি জমা হয়। আগে `savefig`, পরে `show`।

**২. লুপে figure বন্ধ না করা।** ১০০টি রিপোর্ট আঁকলে ১০০টিই মেমরিতে থাকে। প্রতিবার `plt.close(fig)`।

**৩. `plt.plot` আর `ax.plot` মেশানো।** `plt.` আঁকে "এখনকার" কাগজে, আর সেটি কোনটি তা গুলিয়ে যায়। সবসময় `ax`।

**৪. বাংলা লেখার জায়গায় চারকোনা বাক্স।** ডিফল্ট ফন্টে বাংলা নেই। ফন্ট ইনস্টল করে `plt.rcParams["font.family"] = "Noto Sans Bengali"` দিন। তারপর যুক্তাক্ষর ও কার-চিহ্ন ঠিক আছে কি না ছবিতে দেখে নিন, পুরনো Matplotlib-এ এগুলো ভেঙে যায়।

**৫. শুধু রঙ দিয়ে আলাদা করা।** লাল-সবুজ অনেকে আলাদা দেখেন না। সাথে নাম বা চিহ্নও দিন।

## পাঁচ লাইনে সারাংশ

1. `fig, ax = plt.subplots()`, আঁকা `ax`-এ, রাখা `fig`-এ।
2. প্রশ্ন আগে, chart পরে।
3. শিরোনামে মূল কথাটি লিখুন।
4. Bar শূন্য থেকে, সাজিয়ে, এক রঙে জোর।
5. কাজ শেষে `plt.close(fig)`।

## নিজেকে যাচাই করুন

**১. ৪০টি জেলার বিক্রি তুলনা করবেন। কীভাবে?**

::: details উত্তর
সাজানো `barh`, `figsize` লম্বা করে। অথবা সেরা ১০টি দেখিয়ে বাকিগুলো "অন্যান্য"।
:::

**২. নড়াচড়া করা যায়, মাউস রাখলে মান দেখায়, এমন chart চাই।**

::: details উত্তর
Plotly বা Altair। পরিসংখ্যানের সুন্দর chart অল্প কোডে চাইলে Seaborn, যা Matplotlib-এর উপরেই বানানো।
:::

## হাতে-কলমে

আপনার খরচের খাতা থেকে শ্রেণি অনুযায়ী মোট খরচের একটি chart আঁকুন: সাজানো, সবচেয়ে বড়টি আলাদা রঙে, শিরোনামে মূল কথা।

::: details সমাধান
```python
from pathlib import Path

def expense_chart(totals, path):
    ordered = sorted(totals.items(), key=lambda pair: pair[1])
    names, amounts = zip(*ordered)
    fig, ax = plt.subplots(figsize=(6, 3))
    bars = ax.barh(names, amounts, color="#9aa5b1")
    bars[-1].set_color("#d9480f")
    ax.bar_label(bars, padding=4)
    ax.set_title(f"{names[-1]} takes {amounts[-1] / sum(amounts):.0%} of the budget")
    fig.savefig(path, bbox_inches="tight")
    plt.close(fig)
    return ax.get_title()

print(expense_chart({"Food": 450, "Books": 400, "Travel": 150}, "expenses.png"))
print(Path("expenses.png").exists())
```

```text [আউটপুট]
Food takes 45% of the budget
True
```
:::

## রিভিশন

- Figure আর Axes, ফ্রেম আর কাগজের তুলনায় বলুন।
- সময়, তুলনা, ছড়ানো, সম্পর্ক: কোনটিতে কোন chart?
- Bar chart শূন্য থেকে শুরু না হলে কী ভুল হয়?
