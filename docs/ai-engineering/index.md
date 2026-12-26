# AI Roadmap: আপনার role, আপনার পথ 🧭

"AI শিখব" আর "রান্না শিখব" একই রকম কথা। চা বানাবেন, নাকি বিয়েবাড়ির বিরিয়ানি? দুটোর শুরু এক: চুলা, ছুরি, লবণ। তারপর পথ আলাদা। এই roadmap-ও তাই: **সবার জন্য একটি ভিত্তি, তারপর ১২টি role, প্রতিটির আলাদা বই।**

---

## 📖 আপনার অগ্রগতি

<BookProgress section="/ai-engineering/" />

সব পাতা পড়ার দরকার নেই। **ভিত্তি + একটি role-এর বই + তার project**, এটিই একটি পূর্ণ পথ।

## 🗺️ এক নজরে

সবার শুরু [ভিত্তি](./roadmap-core) দিয়ে, তারপর তিন দিকে তিন পথ:

- **জিনিস বানান:** AI Engineer → AI Agent Engineer → Harness Engineer। পাশের পথ: Voice AI, আর Forward Deployed → AI Architect।
- **Model বানান:** ML Engineer → Deep Learning Engineer → LLM Engineer বা Gen AI Engineer।
- **চালু রাখেন:** MLOps Engineer → LLM Inference Engineer।

## 👥 বারোটি role, বারোটি বই

| বই | এক লাইনে | অঙ্ক | শুরুর জন্য |
| --- | --- | --- | --- |
| [AI Engineer](/ai-engineer/) | তৈরি model দিয়ে মানুষের কাজের app | কম | ✅ সবচেয়ে সহজ দরজা |
| [AI Agent Engineer](/ai-agent-engineer/) | নিজে কয়েক ধাপের কাজ করা system | কম | AI Engineer-এর পরে |
| [Harness Engineer](/harness-engineer/) | Agent-এর চারপাশের যন্ত্র, যাচাই আর সীমা | কম | Agent-এর পরে |
| [Voice AI Engineer](/voice-ai-engineer/) | কথা বলা agent, ফোনে আর app-এ | কম | AI Engineer-এর পরে |
| [AI Architect](/ai-architect/) | কী বানাব, কেন, কত দামে | কম | অভিজ্ঞতার পরে |
| [LLM Engineer](/llm-engineer/) | Model-কে fine-tune, align, ছোট করা | বেশি | Deep Learning-এর পরে |
| [LLM Inference Engineer](/llm-inference-engineer/) | একই model, দ্রুত আর সস্তায় | মাঝারি | Backend বা system জানা থাকলে |
| [Gen AI Engineer](/genai-engineer/) | ছবি, অডিও আর ভিডিও তৈরি | মাঝারি | Deep Learning-এর পরে |
| [MLOps Engineer](/mlops-engineer/) | ছাড়া, পাহারা, ফেরানো | কম | ✅ DevOps জানা থাকলে |
| [Forward Deployed Engineer](/forward-deployed-engineer/) | গ্রাহকের পাশে বসে চালু করা | কম | AI Engineer-এর পরে |
| [ML Engineer](/ml-engineer/) | নিজের ডেটা থেকে model | বেশি | ✅ অঙ্ক ভালো লাগলে |
| [Deep Learning Engineer](/deep-learning-engineer/) | Neural network বানানো আর শেখানো | বেশি | ML-এর পরে |

বইগুলো একটি একটি করে লেখা হচ্ছে। **[AI Engineer](/ai-engineer/) আর [AI Agent Engineer](/ai-agent-engineer/) সম্পূর্ণ**; বাকিগুলোতে এখন পুরো পথটি আছে, অধ্যায় আসছে। সাথে সব role-এর জন্য দরকারি একটি পাতা: [AI Security ও Red Team](./role-ai-security)।

::: warning নামে ভুলবেন না
একই কাজকে এক কোম্পানি বলে "LLM Engineer", আরেকটি "AI Engineer", তৃতীয়টি "GenAI Developer"। বিজ্ঞাপনের **নাম নয়, দায়িত্বের তালিকা** পড়ুন। "Train" আর "PyTorch" বেশি থাকলে model-এর দিক, "API", "RAG", "product" বেশি থাকলে app-এর দিক।
:::

## 🚪 আপনি এখন কোথায়?

- **একদম নতুন:** [Python বই](/python/) দিয়ে শুরু, সাথে [Git](/git/)। তারপর [সবার ভিত্তি](./roadmap-core), ধাপ ২ থেকে।
- **Web বা backend developer:** [সবার ভিত্তি](./roadmap-core)-র ধাপ ৩–৭, তারপর [AI Engineer](/ai-engineer/)। আপনি অর্ধেক পথ এগিয়েই আছেন।
- **Data analyst বা অঙ্কের মানুষ:** ভিত্তি, তারপর [ML Engineer](/ml-engineer/)।
- **DevOps বা cloud:** ভিত্তি, তারপর [MLOps](/mlops-engineer/) বা [Inference](/llm-inference-engineer/)।
- **এখনো ঠিক করতে পারছেন না:** ভিত্তির project-টি বানান। কোন অংশে সময় ভুলে গিয়েছিলেন, সেটিই উত্তর।

## 📚 এই অংশের পাতাগুলো

**পথ:** [সবার ভিত্তি](./roadmap-core) → ওপরের একটি বই → [Project-এর সিঁড়ি](./roadmap-projects) → [ফ্রি কোর্স, paper ও সূত্র](./roadmap-resources)

**হাতে-কলমে guide:**

| Guide | কাজে লাগে |
| --- | --- |
| [Python for AI ও async](./01-python-async) | ভিত্তি, ধাপ ১ ও ৫ |
| [LLM Core ও Prompting](./02-llm-core-prompting) | ভিত্তি, ধাপ ৪ ও ৫ |
| [LangChain ও LlamaIndex](./03-langchain-llamaindex) | AI Engineer |
| [Advanced RAG](./04-advanced-rag) | AI Engineer |
| [Fine-tuning ও local LLM](./05-finetuning-local-llms) | LLM Engineer |
| [Agentic AI ও LangGraph](./06-agentic-langgraph) | AI Agent Engineer |
| [Enterprise AI Automation](./07-enterprise-automation) | AI Agent Engineer |
| [Production ও LLMOps](./08-production-llmops) | AI Engineer, MLOps |

এই আটটি guide আগের লেখা, তাই কিছু model-এর নাম পুরোনো। ভাবনা আর code-এর গড়ন কাজে লাগবে, model-এর নাম provider-এর এখনকার তালিকা থেকে নিন। Roadmap-এর যে বিষয়গুলোর নিজস্ব পাতা এখানে নেই, সেগুলোর জন্য [বাইরের ফ্রি কোর্স](./roadmap-resources) দেওয়া আছে।

## 🧠 যেভাবে ব্যবহার করবেন

1. **"পেরেছেন যদি" ঘরটিই আসল।** পড়া নয়, করতে পারা। পারলে সেই ধাপ না পড়েই এগিয়ে যান।
2. **প্রতি ধাপে কিছু একটা বানান**, ছোট হলেও, Git-এ রাখুন।
3. **"এখন বাদ দিন" মেনে চলুন।** AI-তে মানুষ আটকান কম শিখে নয়, একসাথে সব শিখতে গিয়ে।
4. **Tool বদলাবে, ভিত্তি থাকবে।** Attention, retrieval, eval, নিরাপত্তা কয়েক বছর টেকে। Framework-এর নাম টেকে কয়েক মাস।

কত সময় লাগবে, ইচ্ছা করেই লিখিনি। যত roadmap দেখেছি, একেকটি একেক কথা বলে, আর আপনার শুরুর জায়গা কেউ জানে না। "পেরেছেন যদি"-ই আপনার ঘড়ি।

## 💼 বাজার কী বলছে

- যুক্তরাষ্ট্রের ২০২৬-এর বিজ্ঞাপনে [AI Engineer ৪৩,৪৮০টি, ML Engineer ১৩,৭৭৬টি](https://www.dataquest.io/blog/ai-engineer-vs-machine-learning-engineer/)। Python দুটোতেই সবার আগে।
- ৩৯০টি AI Engineer বিজ্ঞাপনে [evaluation ৫৬%, agent ৫০%, RAG ২৬%](https://www.kdnuggets.com/the-ai-skills-that-actually-show-up-in-job-postings-right-now)।
- একটি job board-এর ৩,৪৪৯টি বিজ্ঞাপনে [একদম নতুনদের জন্য মাত্র ৬%](https://dev.to/gnana_6392e836fd500a957dc/ai-engineer-skills-companies-want-in-2026-3449-posting-analysis-5f9l)। তাই certificate-এর চেয়ে **চালু project** বেশি কথা বলে।

হিসাবগুলো আলাদা উৎসের, আলাদা নিয়মে গোনা, বেশিরভাগই বাইরের দেশের। দিক বুঝতে কাজে লাগান, বাংলাদেশের বাজারের মাপ হিসেবে নয়।

---

তৈরি? **[সবার ভিত্তি দিয়ে শুরু করুন →](./roadmap-core)**
