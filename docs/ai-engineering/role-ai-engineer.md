# AI Engineer

> **এক লাইনে:** তৈরি model নিয়ে মানুষের কাজে লাগে এমন জিনিস বানান। Model বানান না, **model-এর চারপাশটা** বানান।
>
> **মানাবে যদি:** backend বা full-stack জানেন, আর ব্যবহারকারীর সমস্যা মেটাতে ভালো লাগে।
>
> **আগে জানা দরকার:** [সবার ভিত্তি](./roadmap-core)

## একদিনের কাজ

সকালে মিতু দেখলেন, support bot গতকাল ১২টি প্রশ্নে ভুল পাতা এনেছে। Model বদলালেন না। ভুলগুলো পড়ে বুঝলেন, পণ্যের code (`TX-204`) খুঁজতে গিয়ে অর্থ-ধরে-খোঁজা হোঁচট খাচ্ছে। শব্দ-ধরে-খোঁজা জুড়লেন, eval চালালেন, ৭১ থেকে ৮৮। বিকেলে খরচ কমাতে সহজ প্রশ্ন ছোট model-এ পাঠালেন। **Training শূন্য, লাভ অনেক।**

## পথ

**১. RAG ঠিকঠাক** → **২. মাপা** → **৩. Tool ও ছোট agent** → **৪. Production** → **৫. খরচ ও গতি**

### ধাপ ১: RAG, সরল থেকে শক্ত

| কী শিখবেন | পেরেছেন যদি |
| --- | --- |
| [Chunking, embedding, vector database](./04-advanced-rag) | টুকরোর আকার বদলে ফল কত বদলায়, সংখ্যায় দেখান |
| Hybrid search: অর্থ + শব্দ (BM25) | পণ্যের code আর সাধারণ প্রশ্ন, দুটোই খুঁজে পায় |
| Reranking, metadata filter | প্রথম ৫০টি থেকে সেরা ৫টি বাছেন, অনুমতি দেখে |
| উদ্ধৃতি, "জানি না" বলা | প্রতিটি দাবির পাশে সূত্র, আর সেটি সত্যিই মেলে |
| PDF, টেবিল, ছবি থেকে লেখা বের করা | আসল অফিসের নোংরা PDF সামলান |
| Agentic RAG, GraphRAG | কখন **লাগে না**, সেটিও বলেন |

শুরুতে আলাদা vector database কেনার দরকার নেই। PostgreSQL-এর `pgvector` অনেক দূর যায়।

### ধাপ ২: মাপা, খোঁজা আর লেখা আলাদা করে

উত্তর ভুল হলে দুটি সন্দেহভাজন: ভুল পাতা এসেছে, নাকি ঠিক পাতা থেকে ভুল লিখেছে। আলাদা না মাপলে ভুল জায়গায় ওষুধ দেবেন।

```python
found = {
    "refund rule?":   ["refund", "delivery", "menu"],
    "price of TX-204?": ["menu", "tea-guide", "refund"],
    "do you open friday?": ["hours", "menu", "refund"],
    "who is the owner?": ["menu", "hours", "delivery"],
}
right_page = {"refund rule?": "refund", "price of TX-204?": "stock", "do you open friday?": "hours", "who is the owner?": "about"}

def hit_rate(k):
    return sum(right_page[q] in pages[:k] for q, pages in found.items()) / len(found)

for k in (1, 3):
    print(f"right page in the top {k}: {hit_rate(k):.0%}")
print("fix search for:", [q for q in found if right_page[q] not in found[q][:3]])
```

```text [আউটপুট]
right page in the top 1: 50%
right page in the top 3: 50%
fix search for: ['price of TX-204?', 'who is the owner?']
```

অর্ধেক প্রশ্নে ঠিক পাতাটিই model দেখেনি। এখন prompt সাজানো মানে সময় নষ্ট, আগে খোঁজা সারাতে হবে।

| কী শিখবেন | পেরেছেন যদি |
| --- | --- |
| Hit rate, MRR | ওপরের হিসাবটি নিজের app-এ চলে |
| উত্তর সূত্রে আছে কি না (faithfulness) | বানানো তথ্য নিজে নিজে ধরা পড়ে |
| CI-তে eval | নম্বর কমলে PR আটকে যায় |
| A/B test, মানুষের 👍/👎 | "ভালো মনে হচ্ছে"-র বদলে সংখ্যা দেখান |

### ধাপ ৩: Tool ও ছোট agent

| কী শিখবেন | পেরেছেন যদি |
| --- | --- |
| Tool-এর নাম, বর্ণনা, error বার্তা | Model ভুল argument দিলে error পড়ে নিজেই ঠিক করে |
| **MCP** দিয়ে tool জোড়া | একটি MCP server বানিয়ে দুটি আলাদা app থেকে ব্যবহার করেন |
| Workflow, না agent? | ধাপ আগে থেকে জানা থাকলে সাধারণ code লেখেন |
| [LangChain, LangGraph, LlamaIndex](./03-langchain-llamaindex) | একটি ভালো করে জানেন, আর framework ছাড়াও পারেন |

### ধাপ ৪: Production

| কী শিখবেন | পেরেছেন যদি |
| --- | --- |
| [Streaming API](./08-production-llmops), queue, idempotency | দুবার চাপলে দুবার কাজ হয় না |
| Trace, prompt-এর version | প্রতিটি উত্তরের model, prompt আর খরচ জানা |
| [Guardrail](./role-ai-security), PII ঢাকা | নিরাপত্তার নিয়ম code-এ, শুধু prompt-এ নয় |
| Cloud-এ একটি জায়গা ভালো করে | AWS, Azure বা GCP, **একটি** |

### ধাপ ৫: খরচ ও গতি

Model routing (সহজ প্রশ্ন ছোট model-এ), prompt caching, উত্তর cache, batch API, প্রথম token-এর সময়। **পেরেছেন যদি** একই মান রেখে বিল অর্ধেক করতে পারেন, আর eval দিয়ে সেটি প্রমাণ করেন।

## এখন বাদ দিন

- নিজে GPT train করা, CUDA, RLHF-এর অঙ্ক
- পাঁচটি agent framework পাশাপাশি
- "সেরা vector database কোনটি" নিয়ে সপ্তাহ কাটানো

আগ্রহ জাগলে পরে [LLM Engineer](./role-llm-engineer)-এর পথে ফিরে আসবেন।

## তিনটি project

1. **Support সহকারী:** উদ্ধৃতি, "জানি না", মানুষের কাছে পাঠানো, ৫০ প্রশ্নের eval।
2. **চালান পড়ার যন্ত্র:** ছবি বা PDF থেকে structured data, সন্দেহ হলে মানুষকে দেখানো।
3. **নিজের database-কে বাংলায় প্রশ্ন:** শুধু পড়ার অনুমতি, query দেখানো, ভুল মাপা।

প্রতিটির README-তে একটি টেবিল রাখুন: কী বদলেছি, eval কত থেকে কত। এটিই আপনার আসল CV।

## নিজেকে যাচাই

**১. RAG-এর উত্তর ভুল। প্রথম কোথায় দেখবেন?**

::: details উত্তর
Model কী কী পাতা পেয়েছিল। ঠিক পাতা না থাকলে সমস্যা খোঁজায়, থাকলে prompt, model বা অতিরিক্ত অদরকারি পাতায়।
:::

**২. RAG না fine-tuning?**

::: details উত্তর
নতুন বা বদলানো **তথ্য**: RAG। ধরন, ভঙ্গি, বা একটি ছোট কাজে ছোট model-কে দক্ষ করা: fine-tuning। আগে prompt, তারপর RAG, তারপরও না হলে fine-tuning।
:::

**৩. Context window ১০ লাখ token। RAG কি শেষ?**

::: details উত্তর
না। প্রতি প্রশ্নে সব পাঠানো ধীর ও দামি, অনুমতি আলাদা করা যায় না, আর অদরকারি লেখার ভিড়ে মানও কমতে পারে। ছোট, স্থির document হলে পুরোটা দেওয়াই সবচেয়ে সহজ।
:::

**৪. নতুন model বেরোলো। বদলাবেন?**

::: details উত্তর
আগে নিজের eval চালান: মান, দেরি, খরচ। Public benchmark আপনার গ্রাহকের প্রশ্ন জানে না।
:::

## এরপর

বেশি স্বাধীন system চাইলে [AI Agent Engineer](./role-agent-engineer), পুরো ছবি চাইলে [AI Architect](./role-ai-architect)।
