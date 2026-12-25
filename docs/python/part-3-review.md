# 🛠 Part 3: Project ও Revision

এবার আপনার প্রোগ্রাম তথ্য জমা রাখে, ভুল সামলায়, কয়েক ফাইলে ভাগ হয়। এগুলোই ছোট স্ক্রিপ্ট আর সত্যিকারের প্রোগ্রামের পার্থক্য।

## প্রজেক্ট: সার্ভার লগ বিশ্লেষক

নিচের লগ থেকে বের করুন: কোন স্তরের কত বার্তা, প্রতি ঘণ্টায় কত ERROR, আর যে লাইনগুলো পড়া যায়নি।

```python
from pathlib import Path

Path("server.log").write_text("""\
2026-12-25 09:15:02 INFO server started
2026-12-25 09:47:10 ERROR database timeout
ভাঙা লাইন
2026-12-25 10:02:33 ERROR payment failed
2026-12-25 10:05:01 ERROR payment failed
""", encoding="utf-8")
```

**ধাপ:** (১) এক লাইনের regex, group-এর নামসহ। (২) `parse(line)` না মিললে `ValueError` দেবে। (৩) ফাইল লাইন ধরে পড়ুন। (৪) ফল `report.json`-এ রাখুন।

::: details সমাধান
```python
import json
import re
from datetime import datetime

LINE = re.compile(r"(?P<time>\S+ \S+) (?P<level>[A-Z]+) (?P<message>.+)")

def parse(line):
    match = LINE.fullmatch(line.strip())
    if not match:
        raise ValueError(f"পড়া গেল না: {line.strip()!r}")
    time = datetime.strptime(match["time"], "%Y-%m-%d %H:%M:%S")
    return time, match["level"], match["message"]

def analyze(path):
    levels, errors_by_hour, skipped = {}, {}, []
    with open(path, encoding="utf-8") as file:
        for number, line in enumerate(file, start=1):
            try:
                time, level, _ = parse(line)
            except ValueError:
                skipped.append(number)
                continue
            levels[level] = levels.get(level, 0) + 1
            if level == "ERROR":
                hour = f"{time:%H}:00"
                errors_by_hour[hour] = errors_by_hour.get(hour, 0) + 1
    return {"levels": levels, "errors_by_hour": errors_by_hour, "skipped_lines": skipped}

report = analyze("server.log")
Path("report.json").write_text(json.dumps(report, indent=2), encoding="utf-8")
print(report)
```

```text [আউটপুট]
{'levels': {'INFO': 1, 'ERROR': 3}, 'errors_by_hour': {'09:00': 1, '10:00': 2}, 'skipped_lines': [3]}
```
:::

**আরও এগোতে:** কোডটি `parser.py`, `report.py`, `main.py`-তে ভাগ করুন। `python main.py server.log` দিয়ে যেকোনো ফাইল নিন, ফাইল না থাকলে পরিষ্কার বার্তা দিন।

### আরও অনুশীলন

- **ফাইল গোছানো:** Downloads ফোল্ডারের ফাইল ধরন অনুযায়ী আলাদা ফোল্ডারে সরান। (আগে শুধু কী কী করবে তা দেখান, তারপর সত্যিই সরান।)
- **জন্মদিনের খাতা:** JSON-এ জমা, আর কার জন্মদিন কত দিন পরে তা দেখানো।
- **CSV থেকে JSON:** ভুল সারি আলাদা ফাইলে রেখে।

## মিশ্র প্রশ্ন

**১. `import report` করতেই রিপোর্ট ছাপা হয়ে গেল। কী বাদ পড়েছে?**

::: details উত্তর
`if __name__ == "__main__":`। ([মডিউল](./modules-packages))
:::

**২. `except Exception: pass` এর বদলে অন্তত কী করা উচিত?**

::: details উত্তর
নির্দিষ্ট exception ধরা, আর কী ঘটল তা লিখে রাখা। ([Exception](./exceptions))
:::

**৩. বাংলা লেখা ফাইলে গিয়ে `à¦¬` হয়ে গেছে। কী ভুলেছেন?**

::: details উত্তর
পড়ার সময় `encoding="utf-8"`। ([ফাইল](./file-handling))
:::

**৪. সহকর্মীর কম্পিউটারে `ModuleNotFoundError`, আপনারটায় চলে। কেন?**

::: details উত্তর
`requirements.txt`-এ লাইব্রেরিটি লেখা নেই, অথবা তিনি environment চালু করেননি। ([venv](./venv))
:::

**৫. ডেটাবেসে সময় কোন টাইমজোনে রাখবেন?**

::: details উত্তর
UTC। ([তারিখ ও সময়](./datetime))
:::

**৬. `data == "ok"` সবসময় `False`, অথচ ছাপালে `b'ok'` দেখায়। কেন?**

::: details উত্তর
`data` হলো `bytes`, `str` নয়। আগে `data.decode("utf-8")`। ([bytes](./binary-data))
:::
