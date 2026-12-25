# ৫০. Tkinter: নিজের Desktop App

> **এই অধ্যায় শেষে পারবেন:** বোতাম, ঘর আর লিস্টসহ একটি জানালাওয়ালা অ্যাপ বানাতে, আর অ্যাপ আটকে যাওয়ার কারণ বুঝতে।
>
> **আগে জানা দরকার:** [Class ও Object](./oop-basics), [Lambda ও Closure](./advanced-functions)

## গল্প দিয়ে শুরু

দোকানের হিসাব রাখার একটি প্রোগ্রাম বানালেন, দারুণ চলে। বাবাকে দিলেন। তিনি কালো terminal দেখে বললেন, "এখানে চাপব কোথায়?" প্রোগ্রাম ঠিক ছিল, **দরজাটি** ছিল না। GUI সেই দরজা।

## সহজ করে ভাবুন: রেস্টুরেন্টের ওয়েটার

এতদিন প্রোগ্রাম উপর থেকে নিচে চলত। GUI উল্টো: সে **বসে অপেক্ষা করে**। ওয়েটার দাঁড়িয়ে থাকেন, কেউ ডাকলে যান, কাজ সেরে আবার দাঁড়ান। এই অপেক্ষার নাম `mainloop`, আর ডাকগুলো হলো **event**: চাপ, লেখা, জানালা বন্ধ।

ওয়েটার যদি রান্নাঘরে আধঘণ্টা আটকে যান, কোনো টেবিলেই সাড়া নেই। অ্যাপ "Not Responding" হয় ঠিক এভাবেই।

## কোডে দেখি

Tkinter Python-এর সাথেই আসে। দেখে নিন, একটি ছোট জানালা খুলবে:

```bash
python -m tkinter
```

Linux-এ না থাকলে: `sudo apt install python3-tk`। এই অধ্যায়ের কোড ফাইলে লিখে চালান।

### ১. প্রথম জানালা

```python [চালাবেন না]
import tkinter as tk
from tkinter import ttk

root = tk.Tk()
root.title("হ্যালো")

label = ttk.Label(root, text="এখনো চাপেননি")
label.pack(padx=20, pady=10)

def say_hello():
    label.config(text="হ্যালো!")

ttk.Button(root, text="চাপুন", command=say_hello).pack(pady=10)
root.mainloop()
```

- `Tk()` একটিই, পুরো অ্যাপের জানালা।
- বোতাম, লেখা, ঘর, সবাই **widget**। প্রথম argument বলে সে কার ভেতরে বসবে।
- `command=say_hello`, ব্র্যাকেট ছাড়া! কার্ড দিচ্ছেন, এখনই রান্না নয়।
- `ttk` হলো একই widget-এর সুন্দর চেহারা।

### ২. ঘর সাজানো: grid

`pack` একটির নিচে আরেকটি বসায়। ফর্মে `grid`, খাতার ঘরের মতো:

```python [চালাবেন না]
ttk.Label(root, text="নাম").grid(row=0, column=0, padx=8, pady=8, sticky="w")
name = tk.StringVar()
ttk.Entry(root, textvariable=name).grid(row=0, column=1, sticky="ew")
root.columnconfigure(1, weight=1)
```

`StringVar` হলো widget আর কোডের মাঝের যৌথ খাতা: `name.get()` পড়ে, `name.set("")` খালি করে। `weight=1` বলে জানালা বড় হলে এই কলামটিও বড় হবে।

### ৩. হিসাব আলাদা, জানালা আলাদা

সবচেয়ে জরুরি অভ্যাস। হিসাবের class জানবেই না যে জানালা বলে কিছু আছে:

```python
class Ledger:
    def __init__(self):
        self.rows = []

    def add(self, item, amount_text):
        item = item.strip()
        if not item:
            raise ValueError("কী কিনেছেন লিখুন")
        try:
            amount = int(amount_text)
        except ValueError:
            raise ValueError("টাকার ঘরে শুধু সংখ্যা") from None
        if amount <= 0:
            raise ValueError("টাকা শূন্যের বেশি হতে হবে")
        self.rows.append((item, amount))

    @property
    def total(self):
        return sum(amount for _, amount in self.rows)

book = Ledger()
book.add("চা", "15")
try:
    book.add("কেক", "পঞ্চাশ")
except ValueError as error:
    print(error)
print(book.rows, book.total)
```

```text [আউটপুট]
টাকার ঘরে শুধু সংখ্যা
[('চা', 15)] 15
```

জানালা ছাড়াই পরীক্ষা হয়ে গেল। কাল ওয়েবসাইট বানালেও এই class-ই চলবে।

### ৪. পুরো অ্যাপ

```python [চালাবেন না]
import tkinter as tk
from tkinter import messagebox, ttk

class App(ttk.Frame):
    def __init__(self, root, ledger):
        super().__init__(root, padding=16)
        self.ledger = ledger
        self.item = tk.StringVar()
        self.amount = tk.StringVar()
        self.status = tk.StringVar(value="মোট: 0 টাকা")

        ttk.Label(self, text="খরচ").grid(row=0, column=0, sticky="w")
        first = ttk.Entry(self, textvariable=self.item)
        first.grid(row=0, column=1, sticky="ew", padx=8)
        ttk.Label(self, text="টাকা").grid(row=1, column=0, sticky="w")
        ttk.Entry(self, textvariable=self.amount).grid(row=1, column=1, sticky="ew", padx=8)
        ttk.Button(self, text="যোগ করুন", command=self.add).grid(row=0, column=2, rowspan=2, sticky="ns")

        self.table = ttk.Treeview(self, columns=("item", "amount"), show="headings", height=8)
        self.table.heading("item", text="খরচ")
        self.table.heading("amount", text="টাকা")
        self.table.grid(row=2, column=0, columnspan=3, sticky="nsew", pady=12)
        ttk.Label(self, textvariable=self.status).grid(row=3, column=0, columnspan=3, sticky="w")

        self.columnconfigure(1, weight=1)
        self.rowconfigure(2, weight=1)
        root.bind("<Return>", lambda event: self.add())
        first.focus()

    def add(self):
        try:
            self.ledger.add(self.item.get(), self.amount.get())
        except ValueError as error:
            messagebox.showerror("ঠিক হয়নি", str(error))
            return
        self.table.insert("", "end", values=self.ledger.rows[-1])
        self.status.set(f"মোট: {self.ledger.total} টাকা")
        self.item.set("")
        self.amount.set("")

if __name__ == "__main__":
    root = tk.Tk()
    root.title("খরচের খাতা")
    App(root, Ledger()).pack(fill="both", expand=True)
    root.mainloop()
```

`bind("<Return>", ...)` দিয়ে Enter চাপলেও যোগ হয়। Event-এর ফাংশন একটি `event` argument পায়, `command` পায় না।

### ৫. লম্বা কাজ, তবু সাড়া দেয়

ওয়েটার যেন রান্নাঘরে না আটকান: রান্না করুক অন্য thread, ওয়েটার মাঝে মাঝে জিজ্ঞেস করবেন "হলো?"

```python [চালাবেন না]
import queue
import threading
import time

results = queue.Queue()

def slow_work():
    time.sleep(3)
    results.put("ডাউনলোড শেষ")

def start():
    status.set("চলছে...")
    threading.Thread(target=slow_work, daemon=True).start()
    check()

def check():
    try:
        status.set(results.get_nowait())
    except queue.Empty:
        root.after(100, check)     # ১০০ মিলিসেকেন্ড পর আবার দেখো
```

নিয়ম দুটি: লম্বা কাজ অন্য thread-এ, আর widget-এ হাত দেবে **শুধু মূল thread**। মাঝখানের সেতু `Queue`। `root.after` নিজে আটকায় না, `mainloop`-কে বলে রাখে।

## বলুন তো, কী হবে?

```python [চালাবেন না]
for color in ["red", "green", "blue"]:
    ttk.Button(root, text=color, command=lambda: print(color)).pack()
```

::: details উত্তর দেখুন
তিনটি বোতামই `blue` ছাপে! `lambda` রঙটি মনে রাখেনি, মনে রেখেছে `color` **নামটি**, আর লুপ শেষে তার মান `blue`। জন্মের সময়ের মান ধরে রাখুন: `command=lambda color=color: print(color)`।
:::

## সাধারণ ভুল

**১. `command=save()`।** জানালা খোলার সময়ই একবার চলে যায়, তারপর বোতাম কিছুই করে না। `command=save`।

**২. একই ঘরে `pack` আর `grid` মেশানো।** `TclError` আসে। এক ফ্রেমের ভেতরে একটিই নিয়ম।

**৩. `time.sleep(5)` বোতামের ফাংশনে।** পাঁচ সেকেন্ড পুরো অ্যাপ জমে থাকে। `after` বা thread।

**৪. ছবি দেখা যাচ্ছে না।** `PhotoImage` ফাংশনের ভেতরে রাখলে কাজ শেষে মুছে যায়। `self.photo = ...` লিখে ধরে রাখুন।

## পাঁচ লাইনে সারাংশ

1. GUI অপেক্ষা করে, event এলে ফাংশন ডাকে।
2. `command`-এ ফাংশনের নাম দিন, ব্র্যাকেট ছাড়া।
3. ফর্মে `grid`, মান আদান-প্রদানে `StringVar`।
4. হিসাবের কোড আর জানালার কোড আলাদা।
5. লম্বা কাজ thread-এ, ফল `Queue` ও `after` দিয়ে।

## নিজেকে যাচাই করুন

**১. `mainloop()`-এর পরের লাইন কখন চলে?**

::: details উত্তর
জানালা বন্ধ হওয়ার পর। তাই শেষের গোছগাছ সেখানে রাখা যায়।
:::

**২. বন্ধু Python ইনস্টল করেনি। অ্যাপ দেবেন কীভাবে?**

::: details উত্তর
`pyinstaller --onefile --windowed app.py` একটি চালানোর মতো ফাইল বানায়। যে OS-এ বানাবেন, সেটির জন্যই।
:::

**৩. সব GUI কি Tkinter দিয়েই?**

::: details উত্তর
না। ছোট টুলে Tkinter যথেষ্ট। বড়, আধুনিক চেহারার অ্যাপে PySide6 (Qt), আর অনেক সময় ওয়েব পাতাই সবচেয়ে সহজ।
:::

## হাতে-কলমে

খরচের খাতায় যোগ করুন: একটি সারি বেছে "মুছুন" চাপলে সেটি মুছবে, মোটও বদলাবে। আগে `Ledger`-এ, তারপর জানালায়।

::: details সমাধান
```python
class DeletableLedger(Ledger):
    def remove(self, index):
        return self.rows.pop(index)

book = DeletableLedger()
book.add("চা", "15")
book.add("বই", "300")
print(book.remove(0), book.total)
```

```text [আউটপুট]
('চা', 15) 300
```

জানালার অংশ:

```python [চালাবেন না]
def remove(self):
    for row in self.table.selection():
        self.ledger.remove(self.table.index(row))
        self.table.delete(row)
    self.status.set(f"মোট: {self.ledger.total} টাকা")
```
:::

## রিভিশন

- ওয়েটারের তুলনায় `mainloop` কোনটি, "Not Responding" কোনটি?
- লুপে বানানো বোতামের ফাঁদটি কী?
- হিসাব আর জানালা আলাদা রাখার দুটি লাভ বলুন।
