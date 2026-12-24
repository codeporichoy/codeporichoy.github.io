# ৩৬. নিজের প্যাকেজ বানানো ও প্রকাশ

> **এই অধ্যায় শেষে পারবেন:** নিজের কোডকে এমন রূপ দিতে যাতে অন্যরা `pip install` করে ব্যবহার করতে পারে।
>
> **আগে জানা দরকার:** [মডিউল ও প্যাকেজ](./modules-packages), [venv ও pip](./venv)

## গল্প দিয়ে শুরু

বাংলা সংখ্যা বদলানোর একটি ছোট ফাংশন লিখেছেন। তিনটি প্রজেক্টে কপি করলেন। একদিন বাগ পেলেন, ঠিক করলেন দুটিতে, তৃতীয়টি ভুলে গেলেন। কপি নয়, দরকার **একটি** প্যাকেজ, যা সবাই ইনস্টল করবে।

## সহজ করে ভাবুন: ঘরের আচার থেকে দোকানের বোতল

ঘরে খেতে বাটিই যথেষ্ট। দোকানে দিতে হলে বোতল, লেবেল (নাম, উপকরণ, মেয়াদ), আর একটি দোকান। এখানে লেবেল হলো `pyproject.toml`, বোতল হলো **wheel** (`.whl`), দোকান হলো [PyPI](https://pypi.org)।

```mermaid
flowchart LR
    A["আপনার কোড<br/>+ pyproject.toml"] -->|python -m build| B["dist/*.whl"] -->|twine upload| C["PyPI"] -->|pip install| D["ব্যবহারকারী"]
```

## ধাপে ধাপে

### ১. ফোল্ডারের গঠন

```text
bangla-digits/
├── pyproject.toml
├── README.md
├── LICENSE
├── src/
│   └── bangla_digits/
│       └── __init__.py
└── tests/
    └── test_digits.py
```

`src/` রাখার কারণ: test যেন **ইনস্টল করা** প্যাকেজটিই পরীক্ষা করে, পাশের ফোল্ডারটি নয়। তাতে বোতলে কিছু বাদ পড়লে ধরা পড়ে।

`src/bangla_digits/__init__.py`:

```python
_TO_BANGLA = str.maketrans("0123456789", "০১২৩৪৫৬৭৮৯")

def to_bangla(value: object) -> str:
    return str(value).translate(_TO_BANGLA)

def main() -> None:
    import sys
    print(to_bangla(" ".join(sys.argv[1:])))

print(to_bangla(2026))
```

```text [আউটপুট]
২০২৬
```

(শেষের `print` শুধু এখানে দেখানোর জন্য, প্যাকেজে রাখবেন না। Import করলেই চলে উঠবে!)

### ২. লেবেল: pyproject.toml

```toml
[build-system]
requires = ["hatchling"]
build-backend = "hatchling.build"

[project]
name = "bangla-digits"
version = "0.1.0"
description = "Convert digits to Bangla"
readme = "README.md"
requires-python = ">=3.10"
dependencies = []

[project.scripts]
bangla-digits = "bangla_digits:main"
```

`[project.scripts]` থাকায় ইনস্টলের পর terminal-এ সরাসরি `bangla-digits 2026` চলবে। পুরনো প্রজেক্টে একই কাজের `setup.py` দেখবেন।

### ৩. নিজে চালিয়ে দেখা

```bash
python -m pip install -e .
bangla-digits 2026
```

`-e` (editable) মানে কোড বদলালে আবার ইনস্টল করতে হয় না।

### ৪. বোতলে ভরা ও দোকানে দেওয়া

```bash
python -m pip install build twine
python -m build
twine check dist/*
twine upload --repository testpypi dist/*
```

আগে [TestPyPI](https://test.pypi.org)-তে অনুশীলন করুন, সেখান থেকে ইনস্টল করে দেখুন। ঠিক থাকলে `twine upload dist/*`।

নিয়মিত প্রকাশ করলে GitHub Actions থেকে PyPI-এর **Trusted Publishing** ব্যবহার করুন, তাতে কোনো গোপন token জমা রাখতে হয় না।

### ৫. Version-এর ভাষা

`১.৪.২` মানে `বড়.ছোট.সংশোধন`:

| বদল | কখন | উদাহরণ |
| --- | --- | --- |
| সংশোধন | বাগ ঠিক | 1.4.2 → 1.4.3 |
| ছোট | নতুন ক্ষমতা, পুরনো সব চলে | 1.4.3 → 1.5.0 |
| বড় | পুরনো কিছু ভাঙবে | 1.5.0 → 2.0.0 |

এই নিয়মের নাম **Semantic Versioning**। তাই `requests>=2,<3` লিখলে মোটামুটি নিশ্চিন্ত থাকা যায়।

## বলুন তো, কী হবে?

`0.1.0` আপলোড করলেন। একটি বানান ভুল চোখে পড়ল। ঠিক করে আবার `0.1.0` আপলোড করলেন।

::: details উত্তর দেখুন
PyPI নেবে না। এক version একবারই, **মুছে ফেললেও** সেই ফাইলের নাম আর ব্যবহার করা যায় না। যাতে কেউ চুপচাপ একই version-এর ভেতরের কোড বদলে দিতে না পারে। `0.1.1` করুন।
:::

## সাধারণ ভুল

**১. নামের হাইফেন।** ইনস্টলের নাম `bangla-digits`, কিন্তু import `bangla_digits`। Python-এর নামে হাইফেন চলে না।

**২. গোপন জিনিস বোতলে ভরা।** আপলোডের আগে দেখুন: `python -m zipfile -l dist/*.whl`। `.env` ঢুকে গেলে সেই key বাতিল করুন।

**৩. Dependency-তে `==`।** লাইব্রেরিতে `requests==2.31.0` লিখলে অন্য লাইব্রেরির সাথে ঝগড়া বাধে। সীমা দিন: `>=2.28`। (নিজের **অ্যাপে** নির্দিষ্ট version ভালো।)

**৪. সবকিছু প্রকাশ করা।** শুধু নিজের দলের জন্য হলে Git থেকেই হয়: `pip install git+https://github.com/...`।

## পাঁচ লাইনে সারাংশ

1. কপি নয়, প্যাকেজ।
2. `pyproject.toml` হলো লেবেল।
3. নিজে চালাতে `pip install -e .`।
4. `python -m build`, তারপর `twine upload`, আগে TestPyPI-তে।
5. এক version একবারই; বদলালে নম্বর বাড়ান।

## নিজেকে যাচাই করুন

**১. একটি parameter-এর নাম বদলালেন। কোন সংখ্যা বাড়বে?**

::: details উত্তর
বড়টি। যারা নাম ধরে পাঠাত (`f(size=3)`), তাদের কোড ভাঙবে।
:::

**২. Wheel আর source distribution-এর পার্থক্য?**

::: details উত্তর
Wheel ইনস্টলের জন্য তৈরি, দ্রুত। Source (`.tar.gz`) থেকে ব্যবহারকারীর কম্পিউটারে build করতে হয়। `python -m build` দুটিই বানায়।
:::

## হাতে-কলমে

নিজের বারবার ব্যবহার করা একটি ফাংশন নিয়ে উপরের গঠনে প্যাকেজ বানান। নতুন venv-তে `dist/`-এর wheel থেকে ইনস্টল করে চালান। তারপর `to_english()` যোগ করলে version কত হবে?

::: details উত্তর
নতুন ক্ষমতা, পুরনো কিছু ভাঙেনি: `0.2.0`।
:::

## রিভিশন

- আচারের গল্পে লেবেল, বোতল, দোকান কোনগুলো?
- `src/` ফোল্ডারের লাভ কী?
- একই version আবার আপলোড করা যায় না কেন?
