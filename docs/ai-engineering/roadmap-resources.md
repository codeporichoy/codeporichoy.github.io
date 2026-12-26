# ফ্রি কোর্স, paper ও সূত্র

> **এই পাতা শেষে পারবেন:** নিজের role-এর জন্য **একটি** কোর্স বাছতে, আর জানতে এই roadmap কোথা থেকে এলো।

নিয়ম একটাই: **একসাথে একটি কোর্স, সাথে একটি project।** পাঁচটি bookmark শেখা নয়।

## Role ধরে কোথা থেকে শিখবেন

| Role | প্রথমে | তারপর |
| --- | --- | --- |
| ভিত্তি | [Google ML Crash Course](https://developers.google.com/machine-learning/crash-course) | [Generative AI for Beginners](https://github.com/microsoft/generative-ai-for-beginners) |
| AI Engineer | [LLM Zoomcamp](https://github.com/DataTalksClub/llm-zoomcamp) | [DeepLearning.AI-এর ছোট কোর্স](https://www.deeplearning.ai/courses/) |
| Agent Engineer | [Hugging Face Agents Course](https://huggingface.co/learn/agents-course) | [AI Agents for Beginners](https://github.com/microsoft/ai-agents-for-beginners), [MCP-র docs](https://modelcontextprotocol.io/) |
| LLM Engineer | [Zero to Hero](https://karpathy.ai/zero-to-hero.html) | [LLM Course](https://github.com/mlabonne/llm-course), [smol course](https://huggingface.co/learn/smol-course), [Stanford CS336](https://cs336.stanford.edu/) |
| Inference Engineer | [vLLM docs](https://docs.vllm.ai/) | [SGLang docs](https://docs.sglang.io/), CS336-এর systems অংশ |
| ML ও Deep Learning Engineer | [fast.ai](https://course.fast.ai/) | [Dive into Deep Learning](https://d2l.ai/) |
| MLOps | [MLOps Zoomcamp](https://github.com/DataTalksClub/mlops-zoomcamp) | [MLflow docs](https://mlflow.org/) |
| Harness Engineer | [Agent harness-এর পরিচয়](https://addyosmani.com/blog/agent-harness-engineering/) | Agent Engineer-এর কোর্সগুলো |
| Voice AI | [Voice stack-এর পরিচয়](https://www.assemblyai.com/blog/the-voice-ai-stack-for-building-agents) | [LiveKit](https://docs.livekit.io/agents/), [Pipecat](https://docs.pipecat.ai/) |
| Gen AI | [Diffusion Course](https://huggingface.co/learn/diffusion-course) | [Dive into Deep Learning](https://d2l.ai/) |
| AI Security | [OWASP GenAI](https://genai.owasp.org/) | [PyRIT](https://github.com/microsoft/PyRIT), [garak](https://github.com/NVIDIA/garak) |
| Reinforcement learning | [Deep RL Course](https://huggingface.co/learn/deep-rl-course) | [Spinning Up](https://spinningup.openai.com/) |

বেশিরভাগই ফ্রি; কোথাও certificate বা বাড়তি অংশের জন্য টাকা লাগতে পারে, শুরুর আগে দেখে নিন।

## দশটি paper, যেগুলো বারবার আসে

| Paper | কেন |
| --- | --- |
| [Attention Is All You Need](https://arxiv.org/abs/1706.03762) | Transformer, সবকিছুর শুরু |
| [RAG](https://arxiv.org/abs/2005.11401) | খুঁজে এনে তারপর লেখা |
| [Chain-of-Thought](https://arxiv.org/abs/2201.11903) | ধাপে ধাপে ভাবলে ফল ভালো |
| [ReAct](https://arxiv.org/abs/2210.03629) | ভাবা আর কাজ একসাথে, agent-এর বীজ |
| [LoRA](https://arxiv.org/abs/2106.09685) | কম দামে fine-tuning |
| [Knowledge Distillation](https://arxiv.org/abs/1503.02531) | বড় থেকে ছোট |
| [InstructGPT](https://arxiv.org/abs/2203.02155) | মানুষের পছন্দ থেকে শেখা |
| [DPO](https://arxiv.org/abs/2305.18290) | সেটির সহজ পথ |
| [PagedAttention (vLLM)](https://arxiv.org/abs/2309.06180) | একই GPU-তে বেশি মানুষ |
| [DDPM](https://arxiv.org/abs/2006.11239) | Diffusion দিয়ে ছবি |

**পড়ার উপায়:** প্রথমবার শুধু abstract, ছবি আর ফলের টেবিল। দ্বিতীয়বার পদ্ধতি। তারপর একটি প্রশ্ন: "এটি **না** থাকলে কী সমস্যা হতো?"

## এই roadmap কোথা থেকে এলো

অনেকগুলো roadmap আর চাকরির হিসাব পাশাপাশি রেখে মিলিয়েছি (ডিসেম্বর ২০২৬)। কার কোন ভাবনা কাজে লেগেছে, আর কোথায় সরে এসেছি:

| উৎস | যা নিয়েছি | যেখানে আলাদা |
| --- | --- | --- |
| [Outcome School-এর AI program](https://outcomeschool.com/program/ai-and-machine-learning) | বিষয়ের বিস্তার: inference, harness, শূন্য থেকে বানানো, system design | ML-এর মূল কথা আগে এনেছি; overfitting, precision-recall, decision tree যোগ করেছি |
| [roadmap.sh](https://roadmap.sh/ai-engineer): AI Engineer, Agents, ML, Data Scientist, MLOps, Red Teaming | Role ধরে ভাগ করার ভাবনা | ছয়টি আলাদা মানচিত্রের মিল থাকা অংশ এক ভিত্তিতে |
| [LLM Course (mlabonne)](https://github.com/mlabonne/llm-course) | Model বানানো আর app বানানো, দুটি আলাদা পথ | প্রতিটি ধাপে "পেরেছেন যদি" |
| [KDnuggets: তিন role-এর তফাত](https://www.kdnuggets.com/ml-engineer-ai-engineer-or-llm-engineer-which-role-actually-builds-what-in-2026) ও [LLM Engineer roadmap](https://www.kdnuggets.com/the-roadmap-to-becoming-an-llm-engineer-in-2026) | কে কী বানায়; আগে prompt ও RAG, পরে fine-tuning | |
| [Masai](https://www.masaischool.com/resources/ai-engineer-roadmap), [DataTalks.Club](https://datatalks.club/wiki/ai-engineering-roadmap) | RAG আগে, eval বাধ্যতামূলক | |
| [Tim Roller-এর skill tree](https://timroller.github.io/2026/04/08/ai-engineer-skill-tree.html) | "এখন বাদ দিন" ঘরের ভাবনা | |
| [Addy Osmani: agent harness](https://addyosmani.com/blog/agent-harness-engineering/) | Agent-এর চারপাশের যন্ত্রের অংশগুলো | |
| [Invicti: OWASP LLM Top 10 2026](https://www.invicti.com/blog/web-security/owasp-llm-top-10-2026-whats-new) | ঝুঁকির তালিকা | |

বিষয়ের তালিকা মিলিয়ে নেওয়া; গল্প, ব্যাখ্যা, code আর ক্রম আমাদের নিজের। Outcome School-এর program একটি আলাদা, টাকা দিয়ে করার কোর্স; তাদের সঙ্গে আমাদের কোনো সম্পর্ক নেই।

**বেশিরভাগ যেখানে একমত:** Python আগে, prompt আর RAG fine-tuning-এর আগে, eval বাদ দেওয়া যাবে না, আর শেখা মানে কিছু বানানো।

**যেখানে মতভেদ:** কতটা অঙ্ক লাগবে, LangChain শেখা জরুরি কি না, আর মোট কত সময়। এই তিনটিতে role দেখে উত্তর দিয়েছি, একটি সংখ্যা চাপিয়ে নয়।

## এরপর

ফিরে যান [AI Roadmap](/ai-engineering/)-এ, আর আজই একটি ধাপ শুরু করুন।
