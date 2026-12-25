# ৪২. Web Scraping

> **এই অধ্যায় শেষে পারবেন:** ওয়েবপাতার HTML থেকে দরকারি তথ্য তুলে নিতে, ভদ্রভাবে ও নিয়ম মেনে।
>
> **আগে জানা দরকার:** [API ও requests](./apis), [ফাইল (CSV)](./file-handling)

## গল্প দিয়ে শুরু

১২টি বইয়ের দোকানের সাইটে একই বইয়ের দাম তুলনা করতে চান। কোনোটিরই API নেই। প্রতিদিন হাতে কপি করা অসম্ভব। কিন্তু তথ্য তো পাতাতেই আছে, আর পাতা মানে লেখা।

## সহজ করে ভাবুন: খবরের কাগজ কাটা

কাগজ আনুন (`requests`), কাঁচি দিয়ে দরকারি অংশ কাটুন (`BeautifulSoup`), খাতায় সাঁটুন (CSV)। তবে **আগে দেখুন কাটার অনুমতি আছে কি না**।

## শুরু করার আগে

1. **API আছে কি?** থাকলে সেটিই নিন। বেশি স্থায়ী, আর অনুমোদিত।
2. **`সাইট/robots.txt`** দেখুন, কোন অংশে bot চায় না।
3. **Terms of Service** পড়ুন।
4. ব্যক্তিগত তথ্য জমা করবেন না।
5. ধীরে চলুন: প্রতি অনুরোধের পর ১-২ সেকেন্ড বিরতি।

## কোডে দেখি

```bash
python -m pip install requests beautifulsoup4
```

### ১. HTML থেকে তথ্য

```python
from bs4 import BeautifulSoup

html = """
<div class="book"><h3><a href="/b/1">পথের পাঁচালী</a></h3><p class="price">৳ 250</p></div>
<div class="book"><h3><a href="/b/2">লালসালু</a></h3><p class="price">৳ 1,180</p></div>
<div class="book"><h3><a href="/b/3">চাঁদের পাহাড়</a></h3></div>
"""

soup = BeautifulSoup(html, "html.parser")

for book in soup.select("div.book"):
    print(book.select_one("h3 a").get_text(strip=True))
```

```text [আউটপুট]
পথের পাঁচালী
লালসালু
চাঁদের পাহাড়
```

| Selector | মানে |
| --- | --- |
| `div.book` | class `book` এমন div |
| `#main` | id `main` |
| `h3 a` | h3-এর ভেতরের a |
| `a[href]` | যে a-তে href আছে |

ব্রাউজারে জিনিসটির উপর ডান ক্লিক করে **Inspect** দিলে class-এর নাম দেখা যায়।

### ২. অসম্পূর্ণ তথ্য সামলে গোছানো

```python
import re
from urllib.parse import urljoin

def parse_books(html, base_url):
    soup = BeautifulSoup(html, "html.parser")
    for book in soup.select("div.book"):
        link = book.select_one("h3 a")
        price = book.select_one("p.price")
        yield {
            "title": link.get_text(strip=True),
            "url": urljoin(base_url, link["href"]),
            "price": int(re.sub(r"[^\d]", "", price.get_text())) if price else None,
        }

for row in parse_books(html, "https://shop.example"):
    print(row["url"], row["price"])
```

```text [আউটপুট]
https://shop.example/b/1 250
https://shop.example/b/2 1180
https://shop.example/b/3 None
```

তৃতীয় বইয়ের দাম নেই, তবু প্রোগ্রাম থামেনি। `parse_books` শুধু HTML নেয়, নেট নয়, তাই জমা রাখা পাতা দিয়েই test করা যায়।

### ৩. আসল সাইট, কয়েক পাতা

[books.toscrape.com](https://books.toscrape.com) অনুশীলনের জন্যই বানানো।

```python [চালাবেন না]
import time
import requests

url = "https://books.toscrape.com/"
with requests.Session() as session:
    session.headers["User-Agent"] = "price-learner/1.0"
    while url:
        response = session.get(url, timeout=10)
        response.raise_for_status()
        response.encoding = "utf-8"
        soup = BeautifulSoup(response.text, "html.parser")

        for book in soup.select("article.product_pod"):
            print(book.h3.a["title"], book.select_one(".price_color").text)

        next_link = soup.select_one("li.next a")
        url = urljoin(url, next_link["href"]) if next_link else None
        time.sleep(1)
```

"পরের পাতা" লিংক যতক্ষণ আছে, চলবে। `time.sleep(1)` হলো ভদ্রতা।

### ৪. পাতা JavaScript-এ তৈরি হলে

`requests` শুধু প্রথম HTML পায়, JavaScript চালায় না। পাতায় তথ্য দেখা যায় অথচ `response.text`-এ নেই? তাহলে:

1. ব্রাউজারের **Network** ট্যাব দেখুন। প্রায়ই পাতাটি নিজেই একটি JSON API ডাকে। সেটি অনেক সহজ (অনুমতির নিয়ম একই)।
2. না হলে সত্যিকারের ব্রাউজার চালান, `playwright` বা `selenium` দিয়ে:

```python [চালাবেন না]
from playwright.sync_api import sync_playwright

with sync_playwright() as p:
    browser = p.chromium.launch()
    page = browser.new_page()
    page.goto("https://quotes.toscrape.com/js/")
    page.wait_for_selector(".quote")
    print(page.locator(".quote .text").first.inner_text())
    browser.close()
```

হাজার হাজার পাতার জন্য `Scrapy` framework: সারি, গতি নিয়ন্ত্রণ, জমা রাখা তৈরি করাই আছে।

## বলুন তো, কেন ভাঙল?

`soup.select_one(".price").text` ছয় মাস চলেছে। আজ: `AttributeError: 'NoneType' object has no attribute 'text'`।

::: details উত্তর দেখুন
সাইট তার নকশা বদলেছে, `.price` আর নেই, তাই `select_one` দিয়েছে `None`। Scraper স্বভাবতই ভঙ্গুর। তাই আগে `None` দেখুন, আর "আজ ০টি বই পেলাম" হলে চুপ না থেকে সতর্কবার্তা দিন।
:::

## সাধারণ ভুল

**১. প্রতিবার পরীক্ষায় সাইটে যাওয়া।** একবার এনে ফাইলে রাখুন, সেই ফাইল দিয়ে parsing ঠিক করুন।

**২. বিরতি ছাড়া শত অনুরোধ।** ছোট সাইট বসে যেতে পারে, আপনার IP-ও আটকাতে পারে।

**৩. বাধা ডিঙানো।** CAPTCHA, login বা block মানে তারা চায় না। পাশ কাটানোর উপায় খুঁজবেন না, অনুমতি চান।

**৪. Regex দিয়ে HTML পড়া।** ট্যাগের ভেতরে ট্যাগ এলেই ভাঙে। Parser নিন।

## পাঁচ লাইনে সারাংশ

1. আগে API, তারপর অনুমতি, শেষে scraping।
2. আনে `requests`, কাটে `BeautifulSoup`-এর `select`।
3. যা নেই তার জন্য প্রস্তুত থাকুন (`None`)।
4. ধীরে চলুন, পরিচয় দিন।
5. JavaScript-এর পাতায় আগে Network ট্যাব, তারপর browser।

## নিজেকে যাচাই করুন

**১. `select` আর `select_one`?**

::: details উত্তর
`select` সবগুলোর লিস্ট (না পেলে খালি)। `select_one` প্রথমটি (না পেলে `None`)।
:::

**২. `href="/b/1"` সরাসরি `requests.get`-এ দেওয়া যায়?**

::: details উত্তর
না, সাইটের নাম নেই। `urljoin(পাতার_url, href)` দিয়ে পুরো করুন।
:::

## হাতে-কলমে

books.toscrape.com-এর প্রথম পাতার বই ও দাম `books.csv`-তে রাখুন, দাম সংখ্যা হিসেবে, সস্তা থেকে দামি। (ইঙ্গিত: `float(text.lstrip("£"))`, `csv.DictWriter`।)

## রিভিশন

- শুরু করার আগের পাঁচটি যাচাই কী?
- Parsing আর আনা আলাদা রাখার লাভ?
- পাতায় দেখা যায়, `response.text`-এ নেই, কেন?
