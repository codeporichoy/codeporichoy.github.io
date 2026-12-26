# LLM Engineer

> **এক লাইনে:** Language model-টিকেই বদলান: ডেটা বানান, fine-tune করেন, align করেন, ছোট করেন, আর প্রমাণ করেন যে সত্যিই ভালো হলো।
>
> **মানাবে যদি:** PyTorch, পরীক্ষা-নিরীক্ষা আর একটি সংখ্যা ২% বাড়াতে তিন দিন দিতে আপত্তি নেই।
>
> **আগে জানা দরকার:** [সবার ভিত্তি](/ai-engineering/roadmap-core), আর [ML Engineer](/ml-engineer/)-এর deep learning ধাপ

::: info বইটি লেখা হচ্ছে
এই role-এর অধ্যায়গুলো এখনো আসেনি। আজ এখানে আছে **পুরো পথটি**: কী শিখবেন, কোন ক্রমে, আর কী করতে পারলে ধাপটি শেষ। সম্পূর্ণ বই: [AI Engineer](/ai-engineer/) ও [AI Agent Engineer](/ai-agent-engineer/)।
:::

## একদিনের কাজ

রিনার দোকানের message-এ বাংলা, ইংরেজি আর Banglish মিশে থাকে। বড় model ঠিক বোঝে, কিন্তু দিনে ৫ লাখ message-এ দামি। মিতু বড়টির উত্তর দিয়ে ৮ হাজার উদাহরণ বানালেন, হাতে ৫০০টি দেখে ৬০টি বাদ দিলেন, ছোট একটি open model-কে LoRA দিয়ে শেখালেন। মান প্রায় সমান, খরচ অনেক কম।

দিনের কতটা গেল training-এ? সামান্য। **বাকিটা ডেটা দেখতে আর মাপতে।**

চাকরির বিজ্ঞাপনে "LLM Engineer" কখনো কখনো [AI Engineer](/ai-engineer/)-এরই আরেক নাম। নাম নয়, কাজের বর্ণনা পড়ুন।

## পথ

**১. Transformer** → **২. নিজের ছোট GPT** → **৩. Fine-tuning** → **৪. Alignment ও RL** → **৫. ছোট ও দ্রুত** → **৬. মাপা**

### ধাপ ১: Transformer, হাতে লিখে

| কী শিখবেন | পেরেছেন যদি |
| --- | --- |
| Tokenization (BPE) | নিজের ছোট tokenizer বাংলা লেখা ভেঙে আবার জোড়ে |
| Embedding, positional encoding (RoPE) | ক্রম না জানালে "ভোলা রিনাকে ডাকলেন" আর উল্টোটি কেন এক, দেখান |
| Q, K, V, self-attention, causal mask | NumPy-তে ১৫ লাইনে লেখেন, প্রতিটি আকার (shape) বলে |
| Multi-head, layer norm, residual | কোনটি বাদ দিলে training কেন ভাঙে, চালিয়ে দেখান |
| Encoder, decoder, cross attention | অনুবাদ আর chat-এ গড়ন কেন আলাদা |
| MoE, GQA, sliding window attention | মোট আর সক্রিয় parameter-এর তফাত বোঝান |

### ধাপ ২: নিজের ছোট GPT

ছোট একটি লেখার ওপর কয়েক লাখ parameter-এর model, শূন্য থেকে: tokenizer → training loop → লেখানো। Loss, logits, cross-entropy, optimizer, learning rate schedule এখানেই হাতে আসে।

**পেরেছেন যদি** loss না কমলে কোথায় দেখবেন, তিনটি জায়গা বলতে পারেন। পথ দেখাবে Karpathy-র [Zero to Hero](https://karpathy.ai/zero-to-hero.html) আর পুরো ছবির জন্য [nanochat](https://github.com/karpathy/nanochat)।

### ধাপ ৩: Fine-tuning

পুরো model বদলানো দামি। **LoRA** পাশে ছোট দুটি matrix জোড়ে, শুধু সেগুলো শেখে:

```python
def lora_share(rows, cols, rank):
    full = rows * cols
    small = rank * (rows + cols)
    return full, small, small / full

for rank in (4, 16, 64):
    full, small, share = lora_share(4096, 4096, rank)
    print(f"rank {rank:2}: train {small:>9,} instead of {full:,} numbers ({share:.1%})")
```

```text [আউটপুট]
rank  4: train    32,768 instead of 16,777,216 numbers (0.2%)
rank 16: train   131,072 instead of 16,777,216 numbers (0.8%)
rank 64: train   524,288 instead of 16,777,216 numbers (3.1%)
```

| কী শিখবেন | পেরেছেন যদি |
| --- | --- |
| কখন fine-tune **নয়** | আগে prompt আর RAG চেষ্টা করে সংখ্যা রেখেছেন |
| ডেটা: পরিষ্কার, বৈচিত্র্য, chat template | ৫০টি উদাহরণ নিজে পড়ে তবে training চালান |
| Synthetic data | Teacher-এর ভুলও যে শেখা হচ্ছে, তা ধরেন, আর licence পড়েছেন |
| [LoRA, QLoRA, PEFT](/ai-engineering/05-finetuning-local-llms) | Rank বদলে ফল তুলনা করেন |
| Hugging Face Transformers, TRL, Unsloth | একটি tool ভালো করে |
| Catastrophic forgetting | পুরোনো দক্ষতা কমল কি না, আলাদা test-এ দেখেন |

### ধাপ ৪: Alignment ও reinforcement learning

| কী শিখবেন | এক লাইনে |
| --- | --- |
| Exploration বনাম exploitation | চেনা ভালো দোকান, না নতুন একটি? |
| Reward model, **RLHF**, **PPO** | মানুষ দুটির একটি বাছেন, সেই পছন্দ থেকে নম্বর দেওয়া শেখা, তারপর সাবধানে ছোট ছোট বদল |
| **DPO** | আলাদা reward model ছাড়াই পছন্দের জোড়া থেকে সরাসরি শেখা |
| **GRPO** | একই প্রশ্নের কয়েকটি উত্তর নিজেদের মধ্যে তুলনা; অঙ্ক আর code-এ, যেখানে ঠিক-ভুল নিজে যাচাই করা যায় |
| Reward hacking | নম্বর বাড়ছে, কাজ খারাপ হচ্ছে |

**পেরেছেন যদি** একটি ছোট model-কে DPO দিয়ে শিখিয়ে দেখান কোথায় ভালো হলো, **আর কোথায় খারাপ**।

### ধাপ ৫: ছোট ও দ্রুত

| কী শিখবেন | পেরেছেন যদি |
| --- | --- |
| Quantization (GGUF, GPTQ, AWQ) | ৪-bit আর ১৬-bit-এ আকার, গতি, মান, তিনটিই মাপেন |
| Knowledge distillation, SLM | বড়টির "প্রায় ঠিক" উত্তর থেকেও ছোটটি কেন শেখে, বলেন |
| Pruning, model merging | কখন কাজে লাগে, কখন জুয়া |

চালানোর দিকটা পুরো আলাদা জগৎ: [Inference Engineer](/llm-inference-engineer/)।

### ধাপ ৬: মাপা

Benchmark-এর ফাঁদ (প্রশ্ন আগেই training-এ ছিল), মানুষের পছন্দ, LLM as a judge, নিজের কাজের test set। **পেরেছেন যদি** "২% ভালো" দাবিটি ভাগ্য কি না পরীক্ষা করেন।

## পড়ার মতো paper

একবারে সব বুঝতে হবে না। আগে ছবি আর ফল, তারপর পদ্ধতি:

1. [Attention Is All You Need](https://arxiv.org/abs/1706.03762): Transformer
2. [Distilling the Knowledge in a Neural Network](https://arxiv.org/abs/1503.02531): বড় থেকে ছোট
3. [LoRA](https://arxiv.org/abs/2106.09685)
4. [InstructGPT](https://arxiv.org/abs/2203.02155): RLHF
5. [DPO](https://arxiv.org/abs/2305.18290)
6. [DeepSeekMath](https://arxiv.org/abs/2402.03300): GRPO এখান থেকে

## এখন বাদ দিন

- শত GPU-তে pre-training। ধারণা জানুন, চর্চা ছোট model-এ।
- প্রতি সপ্তাহের নতুন architecture। ভিত্তি একই থাকে।

## তিনটি project

1. **শূন্য থেকে ছোট GPT**, বাংলা লেখায়।
2. **Banglish বোঝা ছোট model:** ডেটা, LoRA, eval, আর বড় model-এর সঙ্গে দাম-মানের টেবিল।
3. **DPO দিয়ে ভঙ্গি বদল**, আগে-পরে ১০০টি উত্তর অন্ধভাবে তুলনা।

## নিজেকে যাচাই

**১. Training loss কমছে, validation loss বাড়ছে। মানে?**

::: details উত্তর
Overfitting, মুখস্থ করছে। আগে থামুন, ডেটা বাড়ান বা বৈচিত্র্য আনুন, rank বা epoch কমান।
:::

**২. Attention-কে √d দিয়ে ভাগ কেন?**

::: details উত্তর
আকার বড় হলে dot product বড় হয়, softmax প্রায় একটিতেই ১ দেয়, gradient শুকিয়ে যায়। ভাগ করলে মাপ ঠিক থাকে।
:::

**৩. PPO আর DPO-র বড় তফাত?**

::: details উত্তর
PPO চালিয়ে উত্তর বানায়, reward model নম্বর দেয়, অনেক চলমান অংশ। DPO আগে থেকে থাকা পছন্দের জোড়া দিয়ে সাধারণ training-এর মতো চলে, সহজ, তবে সেই ডেটার বাইরে কম শেখে।
:::

## এরপর

[Inference Engineer](/llm-inference-engineer/) হলে নিজের model সস্তায় চালাতে পারবেন, গবেষণায় যেতে চাইলে paper ধরে ধরে ফল মেলান।
