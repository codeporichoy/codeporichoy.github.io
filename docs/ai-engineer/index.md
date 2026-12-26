# AI Engineer: গল্পে গল্পে শেখা 🤖

"আমাদের app-এ একটু AI বসিয়ে দাও।" Demo বানাতে লাগে এক বিকেল। আসল মানুষের সামনে সেটিকে সত্যি কথা বলানো, না জানলে থামানো, আর বিল হাতের মধ্যে রাখা, এই বই সেটুকু নিয়ে। রিনার চায়ের দোকানের একটি ছোট্ট সহকারী দিয়ে শুরু, শেষে উদ্ধৃতি, eval, tool আর অনুমতিসহ একটি পুরো system।

---

## 📖 আপনার অগ্রগতি

<BookProgress section="/ai-engineer/" />

প্রতিটি অধ্যায়ের শেষে "অধ্যায়টি পড়া শেষ" বোতামে চাপ দিন। ১, ৭ ও ৩০ দিন পরে এখানেই রিভিশনের কথা মনে করিয়ে দেওয়া হবে। হিসাবটি শুধু আপনার এই ব্রাউজারে জমা থাকে।

## 🗺️ সূচিপত্র

৫০টি অধ্যায়, ৮টি Part। প্রথম সাতটি Part-এর শেষে মিশ্র প্রশ্ন ও একটি ছোট project, শেষ Part পুরোটাই project, design ও interview।

| Part | কী শিখবেন | অধ্যায় |
| --- | --- | --- |
| [Part 1: শুরু](./first-app) | প্রথম app, LLM ভেতরে, token ও বিল, streaming, retry, model বাছা | ১–৭ |
| [Part 2: Prompt ও Context](./prompting) | ভালো prompt, উদাহরণ, reasoning, structured output, context engineering | ৮–১৪ |
| [Part 3: খোঁজা](./embeddings) | Embedding, vector search, pgvector, chunking, PDF, hybrid, rerank | ১৫–২১ |
| [Part 4: RAG](./rag) | উদ্ধৃতি, "জানি না", প্রশ্ন গোছানো, তাজা index, advanced RAG | ২২–২৬ |
| [Part 5: Evals](./eval-sets) | Eval set, recall, LLM বিচারক, ভুল পড়া, CI ও A/B | ২৭–৩১ |
| [Part 6: Tool ও Agent](./tool-calling) | Tool calling, agent loop, MCP, memory, workflow, LangGraph | ৩২–৩৭ |
| [Part 7: Production](./api) | API, prompt injection, trace, খরচ, ভিড়, ছবি, fine-tuning, deploy | ৩৮–৪৫ |
| [Part 8: Project ও Interview](./project-support) | তিনটি project, AI system design, ৩৫টি প্রশ্ন | ৪৬–৫০ |

**কোথা থেকে শুরু করবেন?**

- **AI-তে নতুন, Python জানেন:** [অধ্যায় ১](./first-app) থেকে ক্রমে, দিনে একটি। Python নতুন হলে আগে [Python বই](/python/)-এর প্রথম দুই Part।
- **ChatGPT-র API ডেকেছেন, RAG বানাননি:** [Part 2](./prompting) চোখ বুলিয়ে সোজা [Part 3](./embeddings)।
- **RAG আছে, কিন্তু ভালো কি না জানেন না:** [Part 5](./eval-sets)। এটিই সবচেয়ে বেশি বাদ পড়ে, আর সবচেয়ে বেশি কাজে লাগে।
- **Demo আছে, চালু করতে ভয়:** [Part 7](./api), বিশেষ করে [prompt injection](./prompt-injection) আর [চালুর আগের তালিকা](./deploy)।
- **সামনে interview:** [প্রশ্ন ও দুই সপ্তাহের পরিকল্পনা](./interview)।

## 👩‍💻 AI Engineer কী করেন

তৈরি model নিয়ে মানুষের কাজে লাগে এমন জিনিস বানান। Model বানান না, **model-এর চারপাশটা** বানান।

সকালে মিতু দেখলেন, support bot গতকাল ১২টি প্রশ্নে ভুল উত্তর দিয়েছে। Model বদলালেন না। উত্তরগুলো পড়লেন, দেখলেন ৯টিতে ঠিক পাতাটিই আসেনি। টুকরো করার নিয়ম বদলালেন, eval চালালেন, ৭১ থেকে ৮৮। বিকেলে সহজ প্রশ্নগুলো ছোট model-এ পাঠিয়ে বিল কমালেন। Training শূন্য, লাভ অনেক।

| কাছাকাছি পেশা | তফাত |
| --- | --- |
| [AI Agent Engineer](/ai-agent-engineer/) | নিজে সিদ্ধান্ত নেওয়া, লম্বা কাজের system |
| [LLM Engineer](/llm-engineer/) | Model-এর ভেতর: training, fine-tuning |
| [ML Engineer](/ml-engineer/) | নিজের data থেকে শেখা model, শুধু ভাষা নয় |

বাকি পেশাগুলো ওপরের মেনুর **AI**-তে, আর কোনটি আপনার, তা মেলাতে [AI Roadmap](/ai-engineering/)।

## 🧠 প্রতিটি অধ্যায় যেভাবে সাজানো

গল্প → সহজ উপমা → কোডে দেখি → "বলুন তো" → সাধারণ ভুল → পাঁচ লাইনে সারাংশ → যাচাই → হাতে-কলমে → রিভিশন।

**Framework দিয়ে শুরু করিনি, ইচ্ছা করেই।** RAG, agent loop, tracer, cache, সব আগে নিজে ২০-৩০ লাইনে বানাবেন। LangGraph আসবে [অধ্যায় ৩৭-এ](./frameworks), তখন সেটি শুধু চেনা জিনিসের নতুন নাম।

## 💻 কোডগুলো যেভাবে চালাবেন

- **টাকা বা API key লাগে না।** সব model আপনার নিজের computer-এ, [Ollama](https://ollama.com) দিয়ে। বসানো [অধ্যায় ১-এ](./first-app)।

```bash
ollama pull qwen3.5:4b
ollama pull embeddinggemma
```

- **লাগবে:** Python 3.12 বা নতুন (আমরা 3.14), প্রায় ৪ GB খালি জায়গা, আর ৮ GB RAM। GPU থাকলে দ্রুত, না থাকলেও চলে। Computer দুর্বল হলে কোনো provider-এর একটি সস্তা model নেওয়াই ভালো। `qwen3.5:0.8b`-ও চলে, কিন্তু সে সহজ কাজেও হোঁচট খায় ([অধ্যায় ৭-এ](./choosing-models) দেখবেন কতটা)।
- **Provider বদলাতে চান?** `llm.py`-তে তিনটি লাইন: ঠিকানা, চাবি, model-এর নাম। বেশিরভাগ provider একই ধরনের API দেয়, তাই বাকি বই একই থাকে।
- **ফাইলের নাম লেখা block** (যেমন `llm.py`, `docs.py`, `search.py`) সেই নামে রাখুন, পরের অধ্যায়গুলো import করে। নাম না থাকলে এক অধ্যায়ের কোডগুলো **ওপর থেকে নিচে** একই ফাইলে চালান।
- **"আউটপুট"** মানে আপনারও একই আসবে। **"নমুনা আউটপুট"** মানে সেখানে model বা ঘড়ি আছে: আমরা সত্যিই চালিয়ে এটি পেয়েছি, আপনার কথা একটু আলাদা হতে পারে।
- **ছোট model ভুল করবে, আর সেটি ভালো।** যেখানে ভুল করেছে আমরা লুকাইনি। ভুল ধরা আর সামলানোই এই পেশা।
- [pgvector অধ্যায়ে](./pgvector) শুধু Docker লাগে, এক কমান্ডে।

Library-গুলো (`openai`, `mcp`, `langgraph`...) দ্রুত বদলায়। এখানকার code ডিসেম্বর ২০২৬-এর version-এ চালানো। না চললে আগে সেই library-র চলতি docs দেখুন।

---

**প্রস্তুত?** [অধ্যায় ১](./first-app) দিয়ে শুরু করুন।
