# AI Agent Engineer

> **এক লাইনে:** এমন system বানান যেটি নিজে কয়েক ধাপ ভাবে, tool চালায়, ফল দেখে, আবার চেষ্টা করে, আর **থামতে জানে**।
>
> **মানাবে যদি:** distributed system, workflow আর "ভুল হলে কী হবে" ভাবতে ভালো লাগে।
>
> **আগে জানা দরকার:** [সবার ভিত্তি](/ai-engineering/roadmap-core), সাথে [AI Engineer](/ai-engineer/)-এর ধাপ ১ ও ২

::: info বইটি লেখা হচ্ছে
এই role-এর অধ্যায়গুলো এখনো আসেনি। আজ এখানে আছে **পুরো পথটি**: কী শিখবেন, কোন ক্রমে, আর কী করতে পারলে ধাপটি শেষ। প্রথম সম্পূর্ণ বই [AI Engineer](/ai-engineer/)।
:::

## একদিনের কাজ

করিমের agent রাতে ৪০টি test ঠিক করার কথা। সকালে দেখলেন ৩৮টি সবুজ, আর বিল তিন গুণ। দুটি test-এ agent একই ভুল ৬০ বার করেছে। করিম model বদলালেন না। একই error তিনবার এলে থামার নিয়ম, আর বদলের পরে শুধু **ওই** test চালানোর tool যোগ করলেন। পরের রাতে ৪০টিই, অর্ধেক খরচে।

Model নয়, model-এর **চারপাশের যন্ত্রটি** (harness) বদলেছে। এই role-এর হৃৎপিণ্ড এটিই।

## পথ

**১. Loop নিজে লেখা** → **২. Tool ও MCP** → **৩. Context ও memory** → **৪. Harness** → **৫. অনেক agent** → **৬. মাপা ও সীমা**

### ধাপ ১: Loop নিজে লিখুন

কোনো framework-এর আগে। একটি agent আসলে এতটুকু:

```python
def fake_model(history):
    seen = [text for role, text in history if role == "tool"]
    if not seen:
        return {"tool": "find_order", "args": {"user": "mitu"}}
    if "order 7" in seen[-1]:
        return {"tool": "status", "args": {"order": 7}}
    return {"answer": f"Your order is {seen[-1]}."}

TOOLS = {"find_order": lambda user: "order 7", "status": lambda order: "on the way"}

def run(question, model, max_steps=5):
    history = [("user", question)]
    for step in range(1, max_steps + 1):
        move = model(history)
        if "answer" in move:
            return move["answer"], step
        tool = TOOLS.get(move["tool"])
        try:
            result = tool(**move["args"]) if tool else "error: no such tool"
        except Exception as error:
            result = f"error: {error}"
        history.append(("tool", result))
    return "I could not finish, a person will help you.", max_steps

print(run("where is my tea?", fake_model))
print(run("where is my tea?", lambda history: {"tool": "fly", "args": {}}))
```

```text [আউটপুট]
('Your order is on the way.', 3)
('I could not finish, a person will help you.', 5)
```

ভাবা, কাজ, দেখা, আবার। এর নাম **ReAct**। আর `max_steps` ছাড়া দ্বিতীয়টি কখনো থামত না।

| কী শিখবেন | পেরেছেন যদি |
| --- | --- |
| ReAct, planning, নিজের ভুল শুধরানো | ওপরের loop আসল model দিয়ে চালান, framework ছাড়া |
| Workflow আর agent-এর তফাত | পাঁচটি কাজ দিলে কোনটিতে agent লাগে না, বলেন |
| Error-কে তথ্য হিসেবে ফেরানো | Tool ভাঙলে agent অন্য পথ নেয় |

### ধাপ ২: Tool ও protocol

| কী শিখবেন | পেরেছেন যদি |
| --- | --- |
| ভালো tool: কম সংখ্যা, স্পষ্ট নাম, ছোট ফল | ২০টি tool কমিয়ে ৬টি করেছেন, আর ফল ভালো হয়েছে |
| [MCP](https://modelcontextprotocol.io/) server ও client | নিজের server লিখেছেন, login-সহ |
| Agent থেকে agent (A2A) | MCP-র সঙ্গে তফাত বলেন |
| Browser ও computer ব্যবহার | API থাকলে browser ব্যবহার **করেন না** |
| Code চালানোর sandbox | Agent-এর লেখা code আপনার আসল computer ছোঁয় না |

### ধাপ ৩: Context ও memory

লম্বা কাজে সমস্যা বুদ্ধির নয়, **ভিড়ের**। ৫০ ধাপ পরে দরকারি কথাটি পুরোনো log-এর নিচে চাপা।

| কী শিখবেন | পেরেছেন যদি |
| --- | --- |
| Compaction: পুরোনো কথার সারাংশ | ১০০ ধাপের কাজেও লক্ষ্য হারায় না |
| স্বল্প আর দীর্ঘমেয়াদি memory | কী মনে রাখবে, কী ভুলবে, আর মানুষ কীভাবে মুছবেন, ঠিক করা |
| দরকারে পড়া (skill, ফাইল) | সব নিয়ম শুরুতেই ঢেলে দেন না |
| ফাইলে অগ্রগতি লেখা | মাঝপথে মরলে সেখান থেকেই শুরু হয় |

### ধাপ ৪: Harness, loop আর graph

২০২৬-এ সবচেয়ে বেশি আলোচিত দক্ষতা। **Agent = model + harness।** একই model, ভালো harness, অনেক ভালো ফল।

| ভাবনা | মানে | পেরেছেন যদি |
| --- | --- | --- |
| **Harness engineering** | নির্দেশ, tool, sandbox, hook, log, সীমা: model-এর চারপাশের সব | [ছয়টি অংশ](https://addyosmani.com/blog/agent-harness-engineering/) নিজের agent-এ দেখাতে পারেন |
| **Loop engineering** | বদলাও, **যাচাই করো**, ভুল পড়ো, আবার; আর কখন থামবে | Agent "হয়ে গেছে" বললে test সেটি প্রমাণ করে |
| **Graph engineering** | কাজকে ধাপ ও শাখায় আঁকা, মাঝে জমা রাখা | [LangGraph](/ai-engineering/06-agentic-langgraph)-এ মানুষের অনুমতির জায়গায় থেমে পরদিন চলে |
| **Coding agent ব্যবহার** | Claude Code, Codex-এর মতো tool-কে নিয়ম, test আর ছোট কাজ দেওয়া | Agent-এর PR নিজে পড়ে ভুল ধরেন |

এই ধাপটির নিজের আলাদা বই আছে: [Harness Engineer](/harness-engineer/)।

### ধাপ ৫: একাধিক agent

| কী শিখবেন | পেরেছেন যদি |
| --- | --- |
| Subagent: আলাদা context-এ আলাদা কাজ | খোঁজার হাজার লাইন মূল agent-এর সামনে আসে না |
| Orchestration, routing, handoff | কে কাকে কী দেয়, এক ছবিতে আঁকেন |
| কখন **একটিই** যথেষ্ট | দুটি agent-এর লাভ খরচের সঙ্গে মেপে দেখান |

### ধাপ ৬: মাপা, সীমা, মানুষ

| কী শিখবেন | পেরেছেন যদি |
| --- | --- |
| শেষ ফল **ও** পথ, দুটোই মাপা | "সফল, কিন্তু ১৪ ধাপ বেশি" ধরা পড়ে |
| একই কাজ বহুবার | ১০ বারে ৭ বার পারে, একবার দেখে খুশি হন না |
| ধাপ, টাকা, সময়ের সীমা | সীমা code-এ, prompt-এ নয় |
| ফেরানো যায় না এমন কাজে অনুমতি | Email, টাকা, মোছা: মানুষের হ্যাঁ |

## এখন বাদ দিন

- দশটি agent-এর "company" বানানো। আগে একটিকে নির্ভরযোগ্য করুন।
- Framework-এর যুদ্ধ। Loop বুঝলে যেকোনোটি এক সপ্তাহে ধরা যায়।

## তিনটি project

1. **ছোট coding agent:** ফাইল পড়ে, বদলায়, test চালায়, sandbox-এ, খরচের সীমাসহ।
2. **গবেষণা agent:** প্রশ্ন ভাঙে, খোঁজে, পড়ে, উদ্ধৃতিসহ লেখে, আর উদ্ধৃতি নিজে মেলায়।
3. **স্মৃতিওয়ালা সহকারী:** মাসখানেকের কথা মনে রাখে, পুরোনো তথ্য বদলায়, "ভুলে যাও" মানে।

## নিজেকে যাচাই

**১. প্রতি ধাপে ৯৫% ঠিক, ১০ ধাপের কাজ। সফলতা?**

::: details উত্তর
০.৯৫¹⁰, প্রায় ৬০%। তাই মাঝে যাচাই, আর ভুল হলে ফেরার পথ, বড় model-এর চেয়েও বেশি কাজে লাগে।
:::

**২. Agent একই ভুল বারবার করছে। তিনটি ওষুধ?**

::: details উত্তর
একই কাজ N বার হলে থামা, error বার্তায় কী করা উচিত তা লেখা, আর নতুন context-এ সারাংশ দিয়ে আবার শুরু।
:::

**৩. Prompt-এ লিখলাম "কখনো database মুছবে না"। যথেষ্ট?**

::: details উত্তর
না। মোছার tool-ই দেবেন না, বা database-এর user-এর সেই অনুমতিই থাকবে না।
:::

## এরপর

নিরাপত্তা এই role-এর অর্ধেক, তাই [AI Security](/ai-engineering/role-ai-security) পড়ুন। কথা বলা agent চাইলে [Voice AI Engineer](/voice-ai-engineer/)।
