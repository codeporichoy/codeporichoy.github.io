# Harness Engineer

> **এক লাইনে:** Model নয়, model-এর **চারপাশের যন্ত্রটি** বানান: নির্দেশ, tool, sandbox, যাচাই, স্মৃতি আর সীমা।
>
> **মানাবে যদি:** একটি agent কেন ব্যর্থ হলো, log ধরে ধরে খুঁজতে ভালো লাগে।
>
> **আগে জানা দরকার:** [সবার ভিত্তি](/ai-engineering/roadmap-core), [AI Agent Engineer](/ai-agent-engineer/)-এর Part 1 ও 2

::: info বইটি লেখা হচ্ছে
এই role-এর অধ্যায়গুলো এখনো আসেনি। আজ এখানে আছে **পুরো পথটি**: কী শিখবেন, কোন ক্রমে, আর কী করতে পারলে ধাপটি শেষ। সম্পূর্ণ বই: [AI Engineer](/ai-engineer/) ও [AI Agent Engineer](/ai-agent-engineer/)।
:::

## একদিনের কাজ

ঘোড়া শক্তিশালী। কিন্তু লাগাম, জিন আর গাড়ি ছাড়া সেই শক্তি দিয়ে মাল টানা যায় না। ইংরেজিতে এই সাজকেই বলে **harness**।

মিতুর দলে coding agent প্রতিদিন PR দেয়, অর্ধেক ফেরত আসে। Model বদলে লাভ হলো সামান্য। মিতু ২০টি ব্যর্থ PR পড়লেন: ৯টিতে agent test চালায়ইনি, ৬টিতে project-এর নিয়ম জানত না, ৩টিতে লম্বা কাজে লক্ষ্য হারিয়েছে। তিনটি বদল: "শেষ" বলার আগে test চালাতে **বাধ্য করা** একটি hook, এক পাতার নিয়মের ফাইল, আর অগ্রগতি লেখার একটি ফাইল। **একই model, অনেক কম ফেরত।**

## মূল ভাবনা

**Agent = model + harness।** ব্যর্থতা দেখলে প্রশ্নটি বদলান: "model বোকা কেন?" নয়, **"কোন জিনিসটি থাকলে এই ভুল আর সম্ভবই হতো না?"**

```python
def fake_model(task, notes):
    return "done" if "test failed" in " ".join(notes) or task == "easy" else "done, I think"

def run_tests(task, answer):
    return answer == "done"

def run(task, check=None, max_tries=3):
    notes = []
    for tries in range(1, max_tries + 1):
        answer = fake_model(task, notes)
        if check is None or check(task, answer):
            return answer, tries
        notes.append("test failed: read the error and fix it")
    return "ask a person", max_tries

for name, check in (("no check", None), ("tests must pass", run_tests)):
    results = [run(task, check) for task in ("easy", "hard", "hard")]
    good = sum(run_tests(None, answer) for answer, _ in results)
    print(f"{name:16} really finished {good}/3, tries {[t for _, t in results]}")
```

```text [আউটপুট]
no check         really finished 1/3, tries [1, 1, 1]
tests must pass  really finished 3/3, tries [1, 2, 2]
```

Model একই। শুধু ফলটি যাচাই করে ভুলটি ফেরত দেওয়া হলো।

## পথ

**১. ব্যর্থতা পড়া** → **২. নির্দেশ ও নিয়ম** → **৩. Tool ও sandbox** → **৪. যাচাইয়ের loop** → **৫. লম্বা কাজ** → **৬. Graph ও অনেক agent** → **৭. মাপা**

### ধাপ ১: ব্যর্থতা পড়া

| কী শিখবেন | পেরেছেন যদি |
| --- | --- |
| Trace পড়া, ভুলের শ্রেণি | ২০টি ব্যর্থ কাজ পাঁচ ভাগে সাজান, সবচেয়ে বড় ভাগটি আগে সারান |
| Model-এর ভুল, না harness-এর? | একই অবস্থায় মানুষ পারতেন কি না, সেটি জিজ্ঞেস করেন |

### ধাপ ২: নির্দেশ ও নিয়ম

| কী শিখবেন | পেরেছেন যদি |
| --- | --- |
| System prompt, `AGENTS.md`, `CLAUDE.md` | ফাইলটি ছোট, আর প্রতিটি লাইনের পেছনে একটি আসল ভুল আছে |
| Skill: দরকার হলে তবেই পড়া | সব নিয়ম শুরুতে ঢেলে দেন না |
| পুরোনো নিয়ম মোছা | নতুন model-এ কোন লাইন আর লাগে না, মেপে মোছেন |

### ধাপ ৩: Tool ও sandbox

| কী শিখবেন | পেরেছেন যদি |
| --- | --- |
| Tool-এর নাম, ছোট ফল, কাজের error বার্তা | Error-এর ভেতরেই পরের করণীয় লেখা |
| [MCP](https://modelcontextprotocol.io/) | নিজের server দুটি আলাদা agent ব্যবহার করে |
| Sandbox, network-এর সীমা, অনুমতি | Agent ভুল করলেও আসল জিনিস নষ্ট হয় না |

### ধাপ ৪: Loop engineering

বদলাও, **যাচাই করো**, ভুল পড়ো, আবার। যাচাই যত দ্রুত আর নির্ভুল, agent তত ভালো।

| কী শিখবেন | পেরেছেন যদি |
| --- | --- |
| Test, type check, lint-কে feedback বানানো | "হয়ে গেছে" কথাটি যন্ত্র প্রমাণ করে |
| Hook ও middleware | নিয়মটি prompt-এ নয়, code-এ চলে |
| থামার শর্ত | একই ভুল তিনবার হলে মানুষের কাছে যায় |
| Test ঠকানো ধরা | Agent test মুছে "সবুজ" করলে ধরা পড়ে |

### ধাপ ৫: লম্বা কাজ

Compaction, অগ্রগতির ফাইল, checkpoint, নতুন context-এ আবার শুরু। **পেরেছেন যদি** মাঝপথে বন্ধ করলেও agent ঠিক সেখান থেকে শুরু করে।

### ধাপ ৬: Graph engineering ও অনেক agent

কাজকে ধাপ আর শাখায় আঁকা, মাঝে জমা রাখা, মানুষের অনুমতির জায়গায় থামা। Subagent দিয়ে ভিড় কমানো, একজন লেখে আরেকজন যাচাই করে। **পেরেছেন যদি** দেখাতে পারেন দ্বিতীয় agent-টি খরচের চেয়ে বেশি লাভ দিচ্ছে।

### ধাপ ৭: Harness মাপা

| কী শিখবেন | পেরেছেন যদি |
| --- | --- |
| নিজের কাজের ছোট benchmark | ৩০টি আসল কাজ, প্রতিটি কয়েকবার |
| একটি অংশ বাদ দিয়ে দেখা (ablation) | কোন অংশ সত্যিই কাজ করছে, জানেন |
| সফল কাজপ্রতি খরচ | সস্তা কিন্তু বারবার ব্যর্থ, এমন ফাঁদে পড়েন না |

## এখন বাদ দিন

- অন্যের বিশাল harness নকল। নিজের ব্যর্থতা থেকে একটি একটি করে যোগ করুন।
- নিয়মের ফাইলে "ভালো code লিখো"। যা যাচাই করা যায় না, তা নিয়ম নয়।

## তিনটি project

1. **ছোট coding harness:** ফাইল পড়া, লেখা, test, sandbox, hook, খরচের সীমা।
2. **Ablation report:** একই model, harness-এর পাঁচটি অংশ একটি একটি করে বাদ, ৩০টি কাজে ফল।
3. **রাতভর চলা agent:** অগ্রগতির ফাইল, checkpoint, সকালে এক পাতার report।

## নিজেকে যাচাই

**১. Agent বলল "সব test পাস", আসলে চালায়ইনি। ওষুধ?**

::: details উত্তর
অনুরোধ নয়, hook: শেষ করতে চাইলে harness নিজে test চালাবে, ফেল হলে ফল ফেরত দেবে।
:::

**২. নিয়মের ফাইল ৮০০ লাইন। সমস্যা?**

::: details উত্তর
প্রতি কাজে জায়গা আর টাকা খায়, দরকারি নিয়মটি ভিড়ে হারায়, আর দুটি নিয়ম উল্টো কথা বলতে পারে। মূলটি ছোট রাখুন, বাকিটা দরকারে পড়ার মতো আলাদা ফাইলে।
:::

## এরপর

এই ভাবনার ভালো একটি পরিচয় [Addy Osmani-র লেখায়](https://addyosmani.com/blog/agent-harness-engineering/)। নিরাপত্তার জন্য [AI Security](/ai-engineering/role-ai-security)।
