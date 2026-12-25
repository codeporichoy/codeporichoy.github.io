# ১৬. venv ও pip: Library বসানো

> **এই অধ্যায় শেষে পারবেন:** প্রতিটি প্রজেক্টের লাইব্রেরি আলাদা রাখতে, আর অন্যের কম্পিউটারে হুবহু একই পরিবেশ বানাতে।
>
> **আগে জানা দরকার:** [মডিউল ও প্যাকেজ](./modules-packages)

## গল্প দিয়ে শুরু

পুরনো প্রজেক্ট চলে Django ৪ দিয়ে। নতুনটির জন্য Django ৫ ইনস্টল করলেন। পরদিন পুরনোটি আর চলে না, কারণ নতুনটি পুরনোটিকে মুছে জায়গা নিয়েছে। এক রান্নাঘরে দুজনের রান্না চলছে।

## সহজ করে ভাবুন: আলাদা টিফিন বক্স

**Virtual environment** হলো প্রতিটি প্রজেক্টের নিজের টিফিন বক্স। এক বক্সের তরকারি আরেক বক্সে মেশে না। বক্স নষ্ট হলে ফেলে নতুন বানান, কারণ রেসিপি (`requirements.txt`) আপনার কাছে আছে।

```mermaid
flowchart LR
    A["old-shop/.venv"] --> D4["Django 4"]
    B["new-shop/.venv"] --> D5["Django 5"]
```

## ধাপে ধাপে

### ১. বানানো ও চালু করা

প্রজেক্টের ফোল্ডারে:

```bash
python -m venv .venv
```

```bash
source .venv/bin/activate      # macOS / Linux
```

```powershell
.venv\Scripts\Activate.ps1     # Windows PowerShell
```

সামনে `(.venv)` দেখা গেলে চালু হয়েছে। বের হতে `deactivate`।

### ২. লাইব্রেরি আনা

```bash
python -m pip install requests
python -m pip install "django>=5,<6"
python -m pip list
python -m pip uninstall requests
```

`pip`-এর বদলে `python -m pip` লেখার কারণ: যে Python চালু আছে, ঠিক তার ভেতরেই ইনস্টল হবে, এটি নিশ্চিত।

### ৩. রেসিপি লিখে রাখা

```bash
python -m pip freeze > requirements.txt
```

বন্ধু বা সার্ভার শুধু এটুকু চালাবে:

```bash
python -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
```

`.venv` ফোল্ডার কখনো Git-এ দেবেন না। `.gitignore`-এ `.venv/` লিখুন। রেসিপি পাঠান, খাবার নয়।

### ৪. আমি এখন কোন পরিবেশে?

```python [চালাবেন না]
import sys

print(sys.prefix)
print(sys.prefix != sys.base_prefix)
```

দ্বিতীয় লাইন `True` হলে আপনি কোনো virtual environment-এর ভেতরে।

### ৫. আধুনিক টুল: uv

[`uv`](https://docs.astral.sh/uv/) একই কাজ অনেক দ্রুত করে, আর version-ও নিখুঁতভাবে লিখে রাখে (`uv.lock`):

```bash
uv init my-app
uv add requests
uv run main.py
```

পুরনো প্রজেক্টে `Poetry` বা `Pipenv`-ও দেখবেন। ভেতরের ধারণা একই: আলাদা বক্স, আর লেখা রেসিপি। আগে `venv` বুঝে নিন।

## বলুন তো, কী হবে?

`(.venv)` চালু অবস্থায় `requests` ইনস্টল করলেন। পরদিন নতুন terminal খুলে `python main.py` চালালেন।

::: details উত্তর দেখুন
`ModuleNotFoundError: No module named 'requests'`। নতুন terminal-এ environment চালু করা হয়নি, তাই অন্য Python চলছে। আগে `activate` করুন, অথবা সরাসরি `.venv/bin/python main.py` চালান।
:::

## সাধারণ ভুল

**১. Activate করতে ভোলা।** উপরের ধাঁধা। VS Code-এ `Python: Select Interpreter` দিয়ে `.venv` বেছে দিলে সে নিজেই করবে।

**২. `error: externally-managed-environment`।** নতুন Linux ও Homebrew সিস্টেমের Python-এ সরাসরি ইনস্টল করতে দেয় না। এটি সমস্যা নয়, সুরক্ষা। venv বানান। `--break-system-packages` দেবেন না।

**৩. `sudo pip install`।** সিস্টেমের নিজের টুল ভেঙে যেতে পারে।

**৪. নামের বানান ভুল।** PyPI-তে জনপ্রিয় নামের কাছাকাছি বানানে ক্ষতিকর প্যাকেজ পাওয়া গেছে। নামটি অফিশিয়াল ডকুমেন্ট থেকে কপি করুন।

**৫. `.venv` ফোল্ডার সরানো বা কপি করা।** ভেতরে পুরো path লেখা থাকে, তাই ভেঙে যায়। মুছে আবার বানান।

## পাঁচ লাইনে সারাংশ

1. প্রতি প্রজেক্টে আলাদা `.venv`।
2. `python -m venv .venv`, তারপর activate।
3. ইনস্টল `python -m pip install নাম`।
4. `requirements.txt` Git-এ যায়, `.venv` যায় না।
5. নতুন terminal মানে আবার activate।

## নিজেকে যাচাই করুন

**১. Environment নষ্ট হয়ে গেছে মনে হলে কী করবেন?**

::: details উত্তর
`.venv` মুছে নতুন বানিয়ে `pip install -r requirements.txt`। আপনার কোডের কিছু হয় না, কারণ কোড এর ভেতরে থাকে না।
:::

**২. `requirements.txt`-এ version লেখা জরুরি কেন?**

::: details উত্তর
না লিখলে ছয় মাস পরে নতুন version বসবে, আর কোড ভেঙে যেতে পারে।
:::

## হাতে-কলমে

একটি ফোল্ডারে venv বানান, `rich` ইনস্টল করুন, আর চালান:

```python [চালাবেন না]
from rich import print
print("[bold green]কাজ হয়েছে![/]")
```

তারপর `requirements.txt` বানিয়ে `.venv` মুছে ফেলুন, এবং শুধু ওই ফাইল থেকে সব ফিরিয়ে আনুন।

## রিভিশন

- টিফিন বক্স আর রেসিপি কোন দুটি জিনিস?
- `python -m pip` কেন শুধু `pip`-এর চেয়ে নিরাপদ?
- `ModuleNotFoundError` দেখলে প্রথম কী যাচাই করবেন?
