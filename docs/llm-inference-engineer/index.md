# LLM Inference Engineer

> **এক লাইনে:** একই মান, কম দেরি, কম দাম, বেশি মানুষ। Train করা model-কে চালানোর engineering।
>
> **মানাবে যদি:** performance, hardware আর "সময়টা ঠিক কোথায় যাচ্ছে" খুঁজতে ভালো লাগে।
>
> **আগে জানা দরকার:** [সবার ভিত্তি](/ai-engineering/roadmap-core), Transformer-এর ধারণা ([LLM Engineer](/llm-engineer/), ধাপ ১), Linux ও [Docker](/docker/)

::: info বইটি লেখা হচ্ছে
এই role-এর অধ্যায়গুলো এখনো আসেনি। আজ এখানে আছে **পুরো পথটি**: কী শিখবেন, কোন ক্রমে, আর কী করতে পারলে ধাপটি শেষ। সম্পূর্ণ বই: [AI Engineer](/ai-engineer/) ও [AI Agent Engineer](/ai-agent-engineer/)।
:::

## একদিনের কাজ

"Chat ধীর লাগছে।" করিম মাপলেন: পরের শব্দগুলো দ্রুতই আসছে, কিন্তু **প্রথমটি** আসতে ৪ সেকেন্ড। কারণ প্রতি প্রশ্নে একই ৬ হাজার token-এর নির্দেশ নতুন করে পড়া হচ্ছে। Prefix caching চালু হলো, প্রথম শব্দ আধা সেকেন্ডের নিচে। নতুন GPU লাগেনি।

"ধীর" একটি শব্দ নয়, অন্তত চারটি আলাদা সংখ্যা। কোনটি, সেটি আগে।

## পথ

**১. দুই ধাপ ও মাপ** → **২. Hardware** → **৩. KV cache ও attention** → **৪. Batching** → **৫. Quantization ও speculation** → **৬. অনেক GPU** → **৭. চালু রাখা**

### ধাপ ১: দুটি আলাদা কাজ, আর কী মাপবেন

- **Prefill:** পুরো প্রশ্ন একবারে পড়া। অনেক গুণ একসাথে, তাই **compute** আটকায়।
- **Decode:** একটি একটি করে token লেখা। প্রতিবার পুরো model memory থেকে আনতে হয়, তাই **memory bandwidth** আটকায়।

| মাপ | মানে | কে ভোগেন |
| --- | --- | --- |
| **TTFT** | প্রথম token পর্যন্ত সময় | Chat-এর মানুষ |
| **TPOT** | পরের প্রতিটি token-এর সময় | যিনি পড়ছেন |
| **Throughput** | সেকেন্ডে মোট token | যিনি বিল দেন |
| **P50, P90, P99** | ধীরতম কয়েকজনের অভিজ্ঞতা | অভিযোগকারীরা |
| **Cost per token** | ঘণ্টার GPU ভাড়া ÷ ঘণ্টার token | হিসাবরক্ষক |

**পেরেছেন যদি** একটি chat আর একটি রাতের batch কাজে কোন দুটি সংখ্যা আগে দেখবেন, আলাদা করে বলতে পারেন।

### ধাপ ২: Hardware, যতটুকু জানতেই হবে

| কী শিখবেন | পেরেছেন যদি |
| --- | --- |
| CPU বনাম GPU, tensor core | Matrix গুণ কেন GPU-র ঘরের কাজ, বলেন |
| HBM, DRAM, SRAM | "FLOPS বেশি, তবু decode দ্রুত নয়" কেন হয় |
| Arithmetic intensity, **roofline model** | একটি কাজ compute-bound না memory-bound, এঁকে দেখান |
| NVLink, InfiniBand | এক বাক্সের ভেতর আর বাক্সের মাঝের গতির তফাত |
| CUDA, kernel, kernel fusion, CUDA graph | Profiler-এর ছবি পড়তে পারেন (নিজে kernel লেখা পরে) |
| Groq LPU, TPU, ফোনের chip | কোনটি কোন কাজে জেতে |

### ধাপ ৩: KV cache, আসল নায়ক

Decode-এ আগের সব token-এর K আর V জমা রাখা হয়, নাহলে প্রতিবার সব নতুন করে হিসাব। দাম: memory।

```python
def kv_gb(tokens, layers=32, kv_heads=8, head_size=128, bytes_each=2):
    return 2 * layers * kv_heads * head_size * bytes_each * tokens / 1e9

def users(gpu_gb, model_gb, tokens, spare=0.9, **shape):
    return int((gpu_gb * spare - model_gb) / kv_gb(tokens, **shape))

print(f"one chat of 8,000 tokens: {kv_gb(8_000):.2f} GB")
for name, options in {
    "32 heads (no sharing)": {"kv_heads": 32},
    "8 heads  (GQA)": {},
    "GQA + 8-bit cache": {"bytes_each": 1},
}.items():
    print(f"{name:22} -> {users(24, 16, 8_000, **options)} chats on one 24 GB GPU")
```

```text [আউটপুট]
one chat of 8,000 tokens: 1.05 GB
32 heads (no sharing)  -> 1 chats on one 24 GB GPU
8 heads  (GQA)         -> 5 chats on one 24 GB GPU
GQA + 8-bit cache      -> 10 chats on one 24 GB GPU
```

৮০০ কোটি parameter-এর model (১৬-bit, ১৬ GB) একটি ২৪ GB GPU-তে। **মানুষের সংখ্যা ঠিক করছে KV cache, model-এর বুদ্ধি নয়।** (হিসাবটি সরল: আসলে engine-এর নিজেরও কিছু memory লাগে।)

| কী শিখবেন | পেরেছেন যদি |
| --- | --- |
| MQA, **GQA**, sliding window, attention sink | ওপরের হিসাবে কোন সংখ্যা বদলায়, দেখান |
| **PagedAttention**, FlashAttention | একটি memory-র অপচয় কমায়, অন্যটি attention-এর হিসাব দ্রুত করে, গুলিয়ে ফেলেন না |
| **Prefix caching**, prompt সাজানো | যা বদলায় না তা সামনে রাখেন |
| KV offloading, cache quantization | লম্বা কথোপকথন কোথায় সরাবেন |

### ধাপ ৪: Batching

Static batch-এ সবচেয়ে লম্বা উত্তরের জন্য সবাই বসে থাকেন। **Continuous batching**-এ একজন শেষ হলেই নতুন একজন ওঠেন, বাসের মতো। **Chunked prefill** লম্বা প্রশ্নকে টুকরো করে, যাতে একজনের ৫০ পাতার PDF সবার লেখা আটকে না দেয়।

**পেরেছেন যদি** batch size বাড়িয়ে throughput আর TTFT-এর রেখা আঁকেন, আর কোথায় থামবেন বলেন।

### ধাপ ৫: Quantization ও speculative decoding

| কী শিখবেন | পেরেছেন যদি |
| --- | --- |
| FP16, FP8, INT8, INT4, post-training quantization | W4A16 আর W8A8 নাম দেখেই মানে বলেন |
| মানের ক্ষতি মাপা | নিজের eval-এ আগে-পরে দেখান, শুধু perplexity নয় |
| **Speculative decoding**, acceptance rate | ছোট model আন্দাজ করে, বড়টি একবারে কয়েকটি যাচাই করে; ভিড় বেশি হলে লাভ কেন কমে, বলেন |
| N-gram speculation | Code সম্পাদনায় কেন এত ভালো চলে |

### ধাপ ৬: অনেক GPU

| কী শিখবেন | পেরেছেন যদি |
| --- | --- |
| Data, tensor, pipeline parallelism | Model ধরে না, আর model ধরে কিন্তু ভিড় বেশি, দুটির ওষুধ আলাদা জানেন |
| Communication overhead | ২ GPU-তে কেন ২ গুণ হয় না |
| Prefill-decode disaggregation | কখন আলাদা যন্ত্রে, আর KV পাঠানোর দাম কত |
| MoE চালানো | সক্রিয় parameter কম, তবু memory কেন কমে না |

### ধাপ ৭: চালু রাখা

| কী শিখবেন | পেরেছেন যদি |
| --- | --- |
| [vLLM](https://docs.vllm.ai/), SGLang, OpenAI-ধাঁচের API | একটি engine-এর পাঁচটি setting বদলে ফল বোঝান |
| Load test, আসল ভিড়ের নকল | গড় নয়, P99 দেখান, আসল দৈর্ঘ্যের প্রশ্ন দিয়ে |
| Cache-aware routing, LLM routing | একই মানুষ একই replica-য় গেলে কী লাভ |
| Autoscaling, cold start | ৩০ GB model নামাতে যত সময়, সেটি হিসাবে ধরা |
| Kubernetes, GPU monitoring | KV cache ভরার আগেই alert |
| ফোনে ও laptop-এ (edge) | Ollama, llama.cpp; কখন cloud-এর চেয়ে ভালো |

## এখন বাদ দিন

- নিজে CUDA kernel লেখা। আগে তৈরি engine ভালো করে tune করুন।
- দামি GPU কেনা। ছোট model, ভাড়া করা GPU এক-দুই ঘণ্টা, আর কাগজের হিসাবে অনেক দূর যায়।

## তিনটি project

1. **ছোট inference server:** KV cache আর continuous batching নিজে লিখে, ছোট model-এ, cache সহ ও ছাড়া মাপা।
2. **vLLM-এর benchmark report:** তিনটি batch setting, দুটি quantization, P99 আর cost per token।
3. **Prefix cache সচেতন router:** দুই replica-র সামনে, hit rate-সহ।

## নিজেকে যাচাই

**১. TTFT খারাপ, TPOT ভালো। কোথায় দেখবেন?**

::: details উত্তর
লাইনে দাঁড়ানোর সময় আর prefill: লম্বা prompt, prefix cache বন্ধ, অন্যের বড় prefill। Decode-এর ওষুধ (speculation) এখানে কাজে লাগবে না।
:::

**২. ৪-bit করলে chat কেন দ্রুত হয়, অথচ হিসাব তো একই?**

::: details উত্তর
Decode আটকায় memory থেকে আনার গতিতে। এক-চতুর্থাংশ byte মানে প্রতি token-এ কম আনা।
:::

**৩. Batch দ্বিগুণ করলে throughput দ্বিগুণ হলো না।**

::: details উত্তর
হয়তো আর memory-bound নেই, compute-এ পৌঁছে গেছে, বা KV cache ভরে কাউকে বের করে আবার হিসাব করতে হচ্ছে। Roofline আর cache-এর ব্যবহার দেখুন।
:::

## এরপর

[MLOps ও AI Platform](/mlops-engineer/) এই দক্ষতাকে পুরো কোম্পানির সেবা বানায়।
