# 🛠 Part 6: Project ও Revision

"আমার কম্পিউটারে চলে" থেকে "যে কেউ নিশ্চিন্তে চালাতে পারে", এই Part-টি সেই পথ।

## প্রজেক্ট: নোট রাখার কমান্ড লাইন টুল

```bash
notes add "চা কিনতে হবে"
notes list
notes done 1
```

**পেশাদার প্রজেক্টের তালিকা মেনে বানান:**

- [ ] `src/` গঠন, `pyproject.toml`, `[project.scripts]`
- [ ] হিসাবের অংশ pure, ফাইল পড়া-লেখা আলাদা
- [ ] প্রতিটি ফাংশনে type hint, `mypy` পরিষ্কার
- [ ] `ruff format` ও `ruff check` পরিষ্কার
- [ ] pytest: সাধারণ, খালি তালিকা, নেই এমন নম্বর
- [ ] `--verbose` দিলে DEBUG log
- [ ] README-তে ইনস্টল ও ব্যবহার

::: details মূল অংশের সমাধান
```python
from dataclasses import dataclass, replace

@dataclass(frozen=True)
class Note:
    id: int
    text: str
    done: bool = False

def add(notes: list[Note], text: str) -> list[Note]:
    text = text.strip()
    if not text:
        raise ValueError("খালি নোট রাখা যায় না")
    next_id = max((n.id for n in notes), default=0) + 1
    return [*notes, Note(next_id, text)]

def mark_done(notes: list[Note], note_id: int) -> list[Note]:
    if all(n.id != note_id for n in notes):
        raise KeyError(note_id)
    return [replace(n, done=True) if n.id == note_id else n for n in notes]

def test_ids_keep_growing_after_delete():
    assert add([Note(5, "পুরনো")], "নতুন")[-1].id == 6

def test_mark_done_changes_only_that_note():
    notes = add(add([], "এক"), "দুই")
    assert [n.done for n in mark_done(notes, 2)] == [False, True]

test_ids_keep_growing_after_delete()
test_mark_done_changes_only_that_note()
print("সব test পাস")
```

```text [আউটপুট]
সব test পাস
```

কোথাও ফাইল নেই, `print` নেই, তাই test দুই লাইনের। `argparse` ও JSON-এর অংশটি এর চারপাশে পাতলা মোড়ক।
:::

**আরও এগোতে:** GitHub Actions-এ প্রতি push-এ `ruff`, `mypy`, `pytest` চালান। তারপর TestPyPI-তে প্রকাশ করুন।

## মিশ্র প্রশ্ন

**১. একটি বাগ পেলেন। প্রথম কাজ?**

::: details উত্তর
এমন test লেখা যা ওই বাগের জন্য ফেল করে। ([Testing](./testing))
:::

**২. রাতে ব্যর্থ হওয়া কাজের কারণ জানতে কোডে কী থাকা চাই?**

::: details উত্তর
`logger.exception(...)`, কোন অর্ডার বা ব্যবহারকারী তা সহ। ([Logging](./logging))
:::

**৩. `count += 1  # এক বাড়াও` comment-টি কেন বাজে?**

::: details উত্তর
"কী" বলে, "কেন" বলে না। ([কোডের মান](./code-quality))
:::

**৪. নতুন ঐচ্ছিক parameter যোগ করলেন। Version 1.2.3 থেকে কত?**

::: details উত্তর
1.3.0। ([প্যাকেজ](./packaging))
:::

**৫. `f"SELECT * FROM users WHERE id = {user_id}"`, সমস্যা?**

::: details উত্তর
SQL injection। `?` দিয়ে মান পাঠান। ([নিরাপত্তা](./security))
:::
