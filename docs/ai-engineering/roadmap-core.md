# সবার ভিত্তি: যে role-ই নিন

> **এই পাতা শেষে পারবেন:** একটি ছোট AI app বানাতে, সেটি ভালো কাজ করছে কি না মাপতে, আর কোন role আপনার জন্য তা নিজেই বুঝতে।
>
> **আগে জানা দরকার:** কিছুই না। Programming জানলে ধাপ ২ থেকে শুরু করুন।

মিতু AI Agent Engineer হতে চান, করিম ML Engineer। দুজনের তালিকা পাশাপাশি রাখতেই দেখা গেল **প্রথম অর্ধেক হুবহু এক**। তাই আলাদা আলাদা শুরু নয়, একসাথে এই সাতটি ধাপ, তারপর যে যার পথে।

**১. Programming** → **২. ডেটা ও অঙ্ক** → **৩. ML-এর মূল কথা** → **৪. LLM ভেতরে** → **৫. LLM দিয়ে বানানো** → **৬. মাপা: eval** → **৭. নিরাপদে চালু করা** → **Role বাছুন**

প্রতিটি ধাপে দুটি ঘর: **কী শিখবেন**, আর **পেরেছেন যদি**। দ্বিতীয় ঘরের কাজটি না দেখে করতে পারলে এগিয়ে যান, ভিডিও শেষ হওয়ার অপেক্ষা করবেন না।

## ধাপ ১: Programming

| কী শিখবেন | পেরেছেন যদি |
| --- | --- |
| [Python](/python/): function, class, type hint, exception, `async` | ১০টি API একসাথে ডেকে একটি ব্যর্থ হলেও বাকি নয়টির ফল দেখাতে পারেন |
| [Git](/git/) ও terminal | Branch, PR, আর ভুল commit ফেরানো ভয় ছাড়াই করেন |
| [HTTP ও REST API](/backend/) | `curl` দিয়ে একটি API ডেকে status code ব্যাখ্যা করতে পারেন |
| [SQL](/backend/sql-queries) | দুটি টেবিল জুড়ে "মাসে কত বিক্রি" বের করেন |
| Virtual environment, [test](/python/testing) | নতুন computer-এ পাঁচ মিনিটে project চালু হয় |

**TypeScript** জানলে সেটি দিয়েও AI app বানানো যায়। কিন্তু ML, fine-tuning আর inference-এর জগৎ Python-এর।

## ধাপ ২: ডেটা ও অঙ্ক, যতটুকু লাগে

| কী শিখবেন | পেরেছেন যদি |
| --- | --- |
| [NumPy ও Pandas](/python/data-processing) | নোংরা একটি CSV পরিষ্কার করে তিনটি প্রশ্নের উত্তর দেন |
| [Matplotlib](/python/matplotlib), Seaborn | কোন প্রশ্নে কোন chart, কারণসহ বলেন |
| Vector, dot product, matrix multiplication | কাগজে ২×২ গুণ করেন, আর "দুটি vector কতটা একদিকে" বোঝান |
| Probability, গড়, ছড়ানো | কেন ১০০টি পরীক্ষায় ৯২ আর ৯৪-এর তফাত হয়তো শুধু ভাগ্য, বলতে পারেন |
| Derivative-এর **ধারণা** | "ঢাল কোন দিকে, সেদিকের উল্টো হাঁটো" নিজের ভাষায় বোঝান |

পুরো calculus বই আগে শেষ করতে যাবেন না। যেখানে আটকাবেন, সেখানে ফিরে শিখুন। ML ও LLM Engineer হলে পরে আরও লাগবে।

## ধাপ ৩: Machine Learning-এর মূল কথা

| কী শিখবেন | পেরেছেন যদি |
| --- | --- |
| Supervised, unsupervised, self-supervised | প্রতিটির একটি করে নিজের উদাহরণ দেন |
| [Train/test ভাগ, overfitting](/python/machine-learning) | "মুখস্থ করা" model ধরার উপায় দেখান |
| Accuracy, precision, recall | ১০০০-এ ৫ জন রোগী হলে ৯৯.৫% accuracy কেন অর্থহীন, বলেন |
| Loss, gradient descent, epoch, batch | ২০ লাইনে একটি সরল রেখা fit করান |
| Embedding | "চা" আর "কফি" কেন কাছাকাছি, "চা" আর "গাড়ি" কেন দূরে, বোঝান |

শুধু API ব্যবহার করলেও এই ধাপ লাগে। Train/test-এর নিয়ম না বুঝলে ধাপ ৬-এ নিজেকেই ঠকাবেন।

## ধাপ ৪: LLM ভেতরে

LLM একটাই কাজ করে: এ পর্যন্ত লেখা দেখে **পরের token**-এর সম্ভাবনা দেয়। একটি বাছা হয়, জোড়া হয়, আবার।

```python
import math, random

scores = {"tea": 3.0, "coffee": 2.0, "water": 1.0, "car": -2.0}

def chances(scores, temperature):
    raw = {word: math.exp(s / temperature) for word, s in scores.items()}
    total = sum(raw.values())
    return {word: round(r / total, 2) for word, r in raw.items()}

for t in (0.2, 1.0, 3.0):
    print(f"temperature {t}: {chances(scores, t)}")

rng = random.Random(1)
p = chances(scores, 1.0)
print("I drink", [rng.choices(list(p), p.values())[0] for _ in range(6)])
```

```text [আউটপুট]
temperature 0.2: {'tea': 0.99, 'coffee': 0.01, 'water': 0.0, 'car': 0.0}
temperature 1.0: {'tea': 0.66, 'coffee': 0.24, 'water': 0.09, 'car': 0.0}
temperature 3.0: {'tea': 0.41, 'coffee': 0.3, 'water': 0.21, 'car': 0.08}
I drink ['tea', 'coffee', 'coffee', 'tea', 'tea', 'tea']
```

`scores`-এর আসল নাম **logits**, আর সম্ভাবনায় বদলানোর এই নিয়মের নাম **softmax**। Temperature কম মানে প্রায় একই উত্তর, বেশি মানে বৈচিত্র্য, আর ভুলও। **Top-k** আর **top-p** লেজের আজব শব্দগুলো ছেঁটে ফেলে।

| কী শিখবেন | পেরেছেন যদি |
| --- | --- |
| [Token](./02-llm-core-prompting), context window | বাংলায় একই কথায় কেন বেশি token, আর তাতে বিলের কী হয়, বলেন |
| Transformer ও attention-এর ধারণা | "প্রতিটি শব্দ বাকিদের দেখে নিজের অর্থ ঠিক করে" ছবি এঁকে বোঝান |
| Pre-training → instruction tuning → RL | কোন ধাপে model "ভদ্রভাবে উত্তর দিতে" শেখে, জানেন |
| Reasoning model | কখন বেশি ভাবানো কাজে লাগে, কখন শুধু টাকা আর সময় নষ্ট |
| Closed আর open-weight model, licence | একটি কাজের জন্য তিনটি model তুলনা করে কারণসহ একটি বাছেন |
| কেন বানিয়ে বলে (hallucination) | "সম্ভাব্য শোনায়" আর "সত্যি" আলাদা, উদাহরণ দেন |

## ধাপ ৫: LLM দিয়ে বানানো

| কী শিখবেন | পেরেছেন যদি |
| --- | --- |
| [LLM API](./02-llm-core-prompting), streaming, timeout, retry | Provider এক মিনিট বন্ধ থাকলেও app ভেঙে পড়ে না |
| Prompt: পরিষ্কার কাজ, উদাহরণ, ধাপে ভাগ (prompt chaining) | একটি prompt তিনবার বদলেছেন, আর **মেপে** দেখিয়েছেন কোনটি ভালো |
| Structured output, [Pydantic](./01-python-async) | উত্তর সব সময় একই JSON গড়নে আসে, না এলে ধরা পড়ে |
| Tool calling | Model আপনার function চায়, **আপনার code** সেটি চালায় |
| **Context engineering** | Model-এর সামনে কী থাকবে আর কী থাকবে না, কারণসহ ঠিক করেন |
| [Ollama](./02-llm-core-prompting) দিয়ে নিজের computer-এ | Internet ছাড়া একটি ছোট model চালান |

**Prompt engineering** মানে কথাটি কীভাবে বলব। **Context engineering** মানে কথা বলার সময় টেবিলে কোন কাগজগুলো থাকবে: নিয়ম, দরকারি document, আগের কথার সারাংশ, tool-এর ফল। বেশিরভাগ খারাপ উত্তরের কারণ খারাপ কাগজ, খারাপ model নয়।

## ধাপ ৬: মাপা (evals)

এই ধাপটি বেশিরভাগ মানুষ বাদ দেন, আর চাকরিদাতারা এটিই খোঁজেন: ২০২৬-এর একটি হিসাবে ৩৯০টি AI Engineer বিজ্ঞাপনের [৫৬% evaluation চেয়েছে, RAG ২৬%](https://www.kdnuggets.com/the-ai-skills-that-actually-show-up-in-job-postings-right-now)।

| কী শিখবেন | পেরেছেন যদি |
| --- | --- |
| আসল প্রশ্ন দিয়ে test set | ৩০টি প্রশ্ন আর প্রত্যাশিত উত্তর, এক ফাইলে |
| Code দিয়ে মাপা | সংখ্যা, JSON, উদ্ধৃতি ঠিক কি না, নিজে নিজে দেখা হয় |
| **LLM as a judge**, আর তার সীমা | Judge-কে আগে মানুষের নম্বরের সঙ্গে মিলিয়েছেন |
| ভুলের তালিকা (error analysis) | ২০টি ভুল পড়ে তিন ভাগে সাজিয়েছেন, আগে কোনটি সারাবেন জানেন |

## ধাপ ৭: নিরাপদে চালু করা

| কী শিখবেন | পেরেছেন যদি |
| --- | --- |
| [FastAPI](/fastapi/), [Docker](/docker/) | এক কমান্ডে পুরো app চলে |
| Prompt injection, গোপন তথ্য | কেউ "আগের নির্দেশ ভুলে যাও" লিখলেও ক্ষতি করতে পারে না |
| খরচের সীমা, rate limit | একজন মানুষ আপনার মাসের বিল এক রাতে পোড়াতে পারে না |
| [Log ও trace](./08-production-llmops) | গতকালের একটি খারাপ উত্তরের পুরো পথ খুঁজে বের করেন |

## ভিত্তির project: নিজের নোটের সঙ্গে কথা

আপনার ২০–৩০টি নোট থেকে উত্তর দেয় এমন একটি ছোট app:

1. প্রশ্ন এলে মিলে যাওয়া নোট খুঁজে model-এর সামনে দেয়, উত্তরে নোটের নাম থাকে।
2. নোটে না থাকলে বলে **"জানি না"**।
3. ৩০টি প্রশ্নের eval, এক কমান্ডে নম্বর।
4. Docker-এ চলে, প্রতি প্রশ্নের খরচ log-এ।

এটি শেষ হলে আপনি "AI নিয়ে পড়েছেন" নন, "AI app বানিয়েছেন"। তফাতটা interview-তে প্রথম পাঁচ মিনিটেই বোঝা যায়।

## কোন role আপনার?

::: details নিচের কোন কাজটি শুনে মন টানে?
- **"মানুষ যেন সত্যিই ব্যবহার করতে পারে"** → [AI Engineer](/ai-engineer/)
- **"এটি নিজে নিজে দশ ধাপের কাজ শেষ করুক"** → [AI Agent Engineer](/ai-agent-engineer/), তারপর [Harness Engineer](/harness-engineer/)
- **"Model-টিকেই আমার কাজে আরও ভালো বানাব"** → [LLM Engineer](/llm-engineer/)
- **"একই GPU-তে দশগুণ মানুষ"** → [Inference Engineer](/llm-inference-engineer/)
- **"ডেটা থেকে ভবিষ্যৎ অনুমান"** → [ML Engineer](/ml-engineer/), তারপর [Deep Learning Engineer](/deep-learning-engineer/)
- **"রাত তিনটায়ও যেন চলে"** → [MLOps Engineer](/mlops-engineer/)
- **"কথা বলুক, দেখুক, আঁকুক"** → [Voice AI Engineer](/voice-ai-engineer/) বা [Gen AI Engineer](/genai-engineer/)
- **"আমি এটিকে ভাঙতে পারি"** → [AI Security Engineer](./role-ai-security)
- **"পুরো ছবিটা আর গ্রাহকের আসল সমস্যা"** → [AI Architect](/ai-architect/) বা [Forward Deployed Engineer](/forward-deployed-engineer/)
:::

নিশ্চিত নন? **AI Engineer** দিয়ে শুরু করুন। বাকি প্রায় সব role-এর দরজা ওখান থেকে খোলে।
