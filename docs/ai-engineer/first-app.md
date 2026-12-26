# ১. প্রথম AI app, নিজের computer-এ

> **এই অধ্যায় শেষে পারবেন:** নিজের computer-এ একটি language model চালিয়ে Python দিয়ে তাকে কাজ করাতে, এক টাকাও খরচ না করে।
>
> **আগে জানা দরকার:** [Python-এর function আর dictionary](/python/)

## গল্প দিয়ে শুরু

রিনার চায়ের দোকানে এখন প্রতিদিন শখানেক message আসে। "কেক কি আছে?", "আমার চা ঠান্ডা ছিল!!", "ভাই কয়টা পর্যন্ত খোলা"। রিনা রাতে বসে একটি একটি করে পড়েন: কোনটি অভিযোগ, কোনটি প্রশ্ন, কোনটি অর্ডার।

মিতু ভাবলেন, `if "ঠান্ডা" in message` লিখে শুরু করি। তিন দিনে `if` হলো ৭০টি। চতুর্থ দিনে একজন লিখলেন, "চা খেয়ে মনে হলো বরফকল থেকে এসেছে।" কোনো `if`-এ ধরা পড়ল না।

এই ধরনের কাজ, যেখানে মানুষ সহজেই বোঝেন কিন্তু নিয়ম লেখা যায় না, সেখানেই language model।

## সহজ করে ভাবুন: AI Engineer আসলে কী করেন

AI Engineer model **বানান না**। বানানো model-কে একজন নতুন, খুব পড়ুয়া সহকারীর মতো কাজে লাগান। তাঁর কাজ বাকিটা: সহকারীকে ঠিক কাগজ দেওয়া, কাজ বুঝিয়ে বলা, ভুল ধরা, আর টাকার drawer-এর চাবি না দেওয়া।

```mermaid
flowchart LR
  U[মানুষ] --> A[আপনার app]
  A -->|নির্দেশ ও দরকারি তথ্য| M[Model]
  M -->|লেখা| A
  A -->|যাচাই করা উত্তর| U
```

Model মাঝের একটি বাক্স। **বাকি সব তীর আর বাক্স আপনার**, এই বইটিও সেগুলো নিয়ে।

## বসানো, একবারই

তিনটি জিনিস লাগবে। প্রথমে [Ollama](https://ollama.com/download) বসান, এটি model নামায় আর চালায়। তারপর:

```bash
ollama pull qwen3.5:4b        # কথা বলার model, ৩.৩ GB
ollama pull embeddinggemma    # পরে খোঁজার কাজে লাগবে, ০.৬ GB

mkdir ai-book && cd ai-book
python3 -m venv .venv && source .venv/bin/activate   # Windows: .venv\Scripts\activate
pip install openai pydantic numpy
```

RAM ৮ GB হলে চলবে, ১৬ হলে আরামে। Computer দুর্বল? যেকোনো provider-এর API key দিয়েও পুরো বই চলে, নিচে দেখবেন মাত্র তিনটি লাইন বদলাতে হয়। একদম ছোট `qwen3.5:0.8b`-ও আছে, কিন্তু সে সহজ কাজেও প্রায়ই ভুল করে।

## কোডে দেখি

### ১. ছোট একটি সাহায্যকারী ফাইল

পুরো বইয়ে আমরা এই ফাইলটি ব্যবহার করব। `ai-book` folder-এ `llm.py` নামে রাখুন:

```python [llm.py]
from openai import OpenAI

client = OpenAI(base_url="http://localhost:11434/v1", api_key="ollama")
MODEL = "qwen3.5:4b"
EMBED = "embeddinggemma"

def chat(messages, **options):
    """Send messages, get the whole reply object back."""
    if isinstance(messages, str):
        messages = [{"role": "user", "content": messages}]
    settings = {"model": MODEL, "temperature": 0, "seed": 1, "reasoning_effort": "none"} | options
    return client.chat.completions.create(messages=messages, **settings)

def ask(messages, **options):
    """Send messages, get only the text back."""
    return chat(messages, **options).choices[0].message.content.strip()

def embed(texts, query=False):
    """Turn a list of texts into a list of vectors (chapter 15)."""
    start = "task: search result | query: " if query else "title: none | text: "
    rows = client.embeddings.create(model=EMBED, input=[start + text for text in texts])
    return [row.embedding for row in rows.data]
```

`openai` library-টি শুধু OpenAI-এর জন্য নয়। এই ধরনের API এখন অনেকটা সাধারণ ভাষা: Ollama, vLLM আর বহু provider একই গড়নে কথা বলে। তাই `base_url`, `api_key` আর `MODEL` বদলালেই অন্য জায়গায়। `temperature`, `seed` আর `reasoning_effort`-এর মানে সামনের অধ্যায়গুলোতে; কিছু provider এগুলোর কোনো কোনোটি নেয় না, তখন সেটি তুলে দিন।

### ২. প্রথম কথা

```python
from llm import ask

print(ask("What is a tea stall? Answer in one short sentence."))
```

```text [নমুনা আউটপুট]
A tea stall is a small, often temporary shop or cart that sells hot beverages like tea and snacks to the public.
```

এটুকুই। একটি লেখা গেল, একটি লেখা এলো। **"নমুনা আউটপুট"** মানে এটি সত্যিই চালিয়ে পাওয়া, কিন্তু আপনার computer-এ শব্দ একটু আলাদা হতে পারে। Model-এর স্বভাবই এমন, পরের অধ্যায়ে কারণ দেখবেন।

### ৩. রিনার message ভাগ করা

```python
MESSAGES = [
    "Do you have chocolate cake today?",
    "The tea felt like it came from an ice factory.",
    "Two milk teas and one samosa, deliver to Road 5 please",
    "vai koyta porjonto khola?",
]

def sort_message(text):
    return ask(f"""You sort messages for a tea stall.
Answer with exactly one word: question, complaint or order.

Message: {text}""")

for text in MESSAGES:
    print(f"{sort_message(text):10} {text}")
```

```text [নমুনা আউটপুট]
question   Do you have chocolate cake today?
complaint  The tea felt like it came from an ice factory.
order      Two milk teas and one samosa, deliver to Road 5 please
question   vai koyta porjonto khola?
```

"বরফকল" ধরা পড়ল, এমনকি ইংরেজি অক্ষরে লেখা বাংলাও। ৭০টি `if` লাগেনি। লাগল **স্পষ্ট করে বলা**: কী কাজ, আর উত্তর কেমন হবে।

### ৪. কিন্তু উত্তরকে বিশ্বাস করবেন না

Model যদি কোনোদিন "Complaint." লেখে, বা "This is a complaint"? আপনার code ভাঙবে। তাই যাচাই:

```python
KINDS = {"question", "complaint", "order"}

def clean(answer):
    word = answer.strip().strip(".").lower()
    return word if word in KINDS else "unknown"

for answer in ("Complaint.", " order\n", "I think this is a question!"):
    print(clean(answer))
```

```text [আউটপুট]
complaint
order
unknown
```

`unknown` হলে সেটি রিনার কাছে যাবে। এই অভ্যাসটি, **model-এর উত্তরকে বাইরের মানুষের লেখার মতো যাচাই করা**, পুরো বইয়ের মেরুদণ্ড।

## বলুন তো, কোনটিতে LLM লাগবে?

রিনার চারটি কাজ: (ক) আজকের মোট বিক্রি, (খ) review পড়ে মানুষ কী নিয়ে বিরক্ত তা বের করা, (গ) ফোন নম্বর ঠিক ১১ অঙ্কের কি না, (ঘ) অগোছালো message থেকে অর্ডার বের করা।

::: details উত্তর দেখুন
শুধু (খ) আর (ঘ)। (ক) একটি `sum`, (গ) একটি সাধারণ যাচাই: দ্রুত, ফ্রি আর কখনো ভুল নয়। নিয়ম লেখা গেলে নিয়ম লিখুন।
:::

## সাধারণ ভুল

**১. `Connection refused`।** Ollama চলছে না। `ollama serve` দিন, বা app-টি খুলুন।

**২. `model not found`।** নাম হুবহু মেলেনি। `ollama list` দেখুন।

**৩. API key code-এ লিখে Git-এ তোলা।** `ollama` শব্দটি গোপন কিছু নয়, কিন্তু আসল key সব সময় [`.env`](/python/)-এ, আর `.env` থাকবে `.gitignore`-এ।

## পাঁচ লাইনে সারাংশ

1. AI Engineer model বানান না, model-এর চারপাশের app বানান।
2. LLM লাগে যেখানে মানুষ বোঝেন, কিন্তু নিয়ম লেখা যায় না।
3. একই code Ollama বা অন্য provider-এ চলে, বদলায় ঠিকানা আর নাম।
4. কী কাজ আর উত্তর কেমন হবে, স্পষ্ট বলুন।
5. উত্তর যাচাই না করে ব্যবহার নয়।

## নিজেকে যাচাই করুন

**১. নিজের computer-এ চালানোর লাভ-ক্ষতি?**

::: details উত্তর
লাভ: ফ্রি, internet লাগে না, তথ্য বাইরে যায় না। ক্ষতি: ছোট model বড়গুলোর চেয়ে কাঁচা, আর গতি আপনার যন্ত্রের ওপর।
:::

**২. `clean` না থাকলে কী হতো?**

::: details উত্তর
একদিন "Complaint." এসে কোনো দলেই পড়ত না, আর অভিযোগটি চুপচাপ হারিয়ে যেত। Error-ও দেখতেন না।
:::

## হাতে-কলমে

`urgent(text)` লিখুন যেটি `True` বা `False` দেয়: message-টি এখনই দেখা দরকার কি না। যাচাইসহ, আর বুঝতে না পারলে `True`।

::: details সমাধান
```python
def urgent(text):
    answer = ask(f"""A customer wrote to a tea stall. Does someone need to act within minutes?
Answer with exactly one word: yes or no.

Message: {text}""")
    return clean_yes(answer)

def clean_yes(answer):
    return answer.strip().strip(".").lower() != "no"

print(urgent("My child is allergic to nuts and just ate your cake!"))
print(urgent("Your new sign looks nice"))
```

```text [নমুনা আউটপুট]
True
False
```

বুঝতে না পারলে `True`, কারণ এখানে দুই ভুলের দাম আলাদা: বাড়তি একবার দেখা সস্তা, জরুরি কিছু বাদ পড়া নয়।
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- কোন কাজে LLM লাগে, কোনটিতে নয়?
- অন্য provider-এ যেতে কী কী বদলায়?
- Model-এর উত্তরকে কেন যাচাই করি?
