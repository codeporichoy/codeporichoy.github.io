# 🛠 Part 4: Project ও Revision

এই Part-এ শিখেছেন তথ্য আর নিয়মকে এক জায়গায় বাঁধতে।

## প্রজেক্ট: লাইব্রেরি ব্যবস্থাপনা

নিয়ম:

- একটি বই একবারে একজনই নিতে পারে।
- সাধারণ সদস্য সর্বোচ্চ ২টি, প্রিমিয়াম সদস্য ৫টি বই নিতে পারে।
- নিয়ম ভাঙলে পরিষ্কার error, চুপচাপ ব্যর্থ নয়।

**কোড লেখার আগে ভাবুন:** কোন কোন class? কে কার ভেতরে **আছে**? প্রিমিয়াম সদস্য কি সদস্য **হয়**? ধার দেওয়ার নিয়ম কোথায় থাকবে?

::: details সমাধান
```python
from dataclasses import dataclass, field

class LibraryError(Exception):
    pass

@dataclass(frozen=True)
class Book:
    isbn: str
    title: str

@dataclass
class Member:
    name: str
    books: list = field(default_factory=list)
    limit = 2

class PremiumMember(Member):
    limit = 5

class Library:
    def __init__(self, books):
        self._available = {book.isbn: book for book in books}

    def __len__(self):
        return len(self._available)

    def __contains__(self, isbn):
        return isbn in self._available

    def lend(self, isbn, member):
        if isbn not in self:
            raise LibraryError("বইটি এখন নেই")
        if len(member.books) >= member.limit:
            raise LibraryError(f"{member.name} আর বই নিতে পারবেন না")
        book = self._available.pop(isbn)
        member.books.append(book)
        return book

    def take_back(self, book, member):
        member.books.remove(book)
        self._available[book.isbn] = book

library = Library([Book("1", "পথের পাঁচালী"), Book("2", "লালসালু"), Book("3", "হাজার বছর ধরে")])
rina = Member("রিনা")

library.lend("1", rina)
library.lend("2", rina)
for isbn in ["1", "3"]:
    try:
        library.lend(isbn, rina)
    except LibraryError as error:
        print("না:", error)

library.take_back(rina.books[0], rina)
print(len(library), [b.title for b in rina.books])
```

```text [আউটপুট]
না: বইটি এখন নেই
না: রিনা আর বই নিতে পারবেন না
2 ['লালসালু']
```

খেয়াল করুন: সীমা দেখার কোড একটিই। `PremiumMember` শুধু একটি সংখ্যা বদলেছে, কোনো `if` লাগেনি।
:::

**আরও এগোতে:** ফেরতের শেষ তারিখ ও জরিমানা, অপেক্ষমাণ তালিকা (বই ফিরলে জানানো, কোন প্যাটার্ন?), আর JSON-এ জমা রাখা।

### আরও অনুশীলন

- **তাসের খেলা:** `Card`, `Deck`; `len(deck)`, `deck[0]`, `random.shuffle(deck)` যেন চলে।
- **পার্কিং:** মোটরসাইকেল, গাড়ি, ট্রাক, আলাদা ভাড়া।
- **টেক্সট গেম:** চরিত্র, অস্ত্র (composition), বিশেষ ক্ষমতা (strategy)।

## মিশ্র প্রশ্ন

**১. সব object-এ একই লিস্ট চলে আসছে। কোথায় দেখবেন?**

::: details উত্তর
লিস্টটি `__init__`-এর বাইরে, class-এর গায়ে লেখা। ([ক্লাস](./oop-basics))
:::

**২. dataclass-এ `books: list = []` লিখলে কী হয়?**

::: details উত্তর
`ValueError: mutable default ... use default_factory`। dataclass এই ফাঁদ নিজেই ধরে। ([ক্লাস](./oop-basics))
:::

**৩. `Square(Rectangle)`-এ width বদলালে height-ও বদলাতে হয়। সমস্যা কী?**

::: details উত্তর
Rectangle-এর কথা (দুই বাহু স্বাধীন) ভেঙে যায়, তাই তার জায়গায় বসানো যায় না। আলাদা class রাখুন। ([Inheritance](./oop-intermediate))
:::

**৪. `a == b` সত্য, কিন্তু `{a, b}` এ দুটিই থাকে। কেন?**

::: details উত্তর
`__hash__` সমান নয়। সমান object-এর hash সমান হতে হবে। ([Magic Method](./magic-methods))
:::

**৫. ফাংশনের ভেতরে ১২টি `elif type == ...`। কী করবেন?**

::: details উত্তর
ডিকশনারি দিয়ে Strategy বা Factory, অথবা প্রতিটি টাইপে নিজের method (polymorphism)। ([ডিজাইন প্যাটার্ন](./design-patterns))
:::
