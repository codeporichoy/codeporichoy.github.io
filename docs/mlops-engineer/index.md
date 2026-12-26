# MLOps ও AI Platform Engineer

> **এক লাইনে:** একজনের laptop-এ চলা model-কে এমন কারখানায় বদলান, যেখানে যে কেউ নিরাপদে নতুন version ছাড়তে পারেন।
>
> **মানাবে যদি:** DevOps, cloud আর automation ভালো লাগে।
>
> **আগে জানা দরকার:** [সবার ভিত্তি](/ai-engineering/roadmap-core), [Docker](/docker/), [Git ও CI/CD](/git/)

::: info বইটি লেখা হচ্ছে
এই role-এর অধ্যায়গুলো এখনো আসেনি। আজ এখানে আছে **পুরো পথটি**: কী শিখবেন, কোন ক্রমে, আর কী করতে পারলে ধাপটি শেষ। সম্পূর্ণ বই: [AI Engineer](/ai-engineer/) ও [AI Agent Engineer](/ai-agent-engineer/)।
:::

## একদিনের কাজ

"আগের model-টাই ভালো ছিল, ফেরাও।" প্রশ্ন: আগেরটি কোনটি? কোন ডেটায় train? কোন code? একজনের ফোল্ডারে পাওয়া গেল `model_final_v2_NEW.pkl`।

মিতুর কাজ এই দৃশ্য যেন আর না ঘটে। এখন প্রতিটি model-এর পাশে লেখা থাকে code, ডেটা, নম্বর, আর এক কমান্ডে ফেরা যায়।

সাধারণ software শুধু code বদলালে বদলায়। ML system **তিন কারণে** বদলায়: code, ডেটা, আর বাইরের দুনিয়া।

## পথ

**১. DevOps ভিত্তি** → **২. ডেটার পথ** → **৩. Training কারখানা** → **৪. ছাড়া ও ফেরানো** → **৫. পাহারা** → **৬. LLMOps**

### ধাপ ১: DevOps ভিত্তি

Linux, Bash, Docker, Kubernetes, একটি cloud, Terraform (infrastructure as code), CI/CD। **পেরেছেন যদি** একটি সাধারণ web app পুরোপুরি code থেকে তুলতে আর নামাতে পারেন।

### ধাপ ২: ডেটার পথ

| কী শিখবেন | পেরেছেন যদি |
| --- | --- |
| Pipeline ও orchestration (Airflow বা Dagster) | মাঝপথে ব্যর্থ হলে সেখান থেকেই শুরু, দুবার চললেও ক্ষতি নেই |
| Batch ও stream ([Kafka](/kafka/), Spark, Flink) | কখন কোনটি, কারণসহ |
| ডেটা ও schema পরীক্ষা | খারাপ ডেটা training-এ ঢোকার আগে আটকায় |
| Data version, lineage, feature store | "এই অনুমান কোন ডেটা থেকে" উত্তর আছে |

### ধাপ ৩: Training কারখানা

Experiment tracking (MLflow, Weights & Biases), model registry, আবার-চালালে-একই-ফল, GPU ভাগাভাগি। **পেরেছেন যদি** তিন মাস আগের একটি ফল আজ আবার বানাতে পারেন।

### ধাপ ৪: ছাড়া ও ফেরানো

| কী শিখবেন | পেরেছেন যদি |
| --- | --- |
| Batch, online, edge serving | দেরি আর খরচ দেখে বাছেন |
| Shadow, canary, A/B | নতুনটি আগে চুপচাপ পাশে চলে |
| Automatic rollback | নম্বর পড়লে মানুষ জাগার আগেই ফেরে |
| Continuous training | কখন নতুন করে train **করা উচিত নয়**, সেটিও জানেন |

### ধাপ ৫: পাহারা

Server সুস্থ, error শূন্য, অথচ উত্তর ভুল, কারণ মানুষ বদলে গেছে। এর নাম **drift**। একটি সহজ মাপ (PSI):

```python
import math

def psi(before, now):
    return sum((n - b) * math.log(n / b) for b, n in zip(before, now))

trained_on = [0.50, 0.30, 0.20]
weeks = {"week 1": [0.49, 0.31, 0.20], "week 6": [0.35, 0.32, 0.33], "after Eid": [0.20, 0.30, 0.50]}
for name, now in weeks.items():
    value = psi(trained_on, now)
    print(f"{name:9} PSI {value:.3f}", "ALARM" if value > 0.25 else "watch" if value > 0.1 else "ok")
```

```text [আউটপুট]
week 1    PSI 0.001 ok
week 6    PSI 0.120 watch
after Eid PSI 0.550 ALARM
```

সংখ্যাগুলো চা, কফি আর মিষ্টির অর্ডারের ভাগ। ০.১ আর ০.২৫ প্রচলিত সীমা, আইন নয়, নিজের ডেটায় মিলিয়ে নিন। মূল কথা: **আসল উত্তর জানার আগেই** ডেটা দেখে সন্দেহ করা যায়।

### ধাপ ৬: LLMOps ও AI platform

| কী শিখবেন | পেরেছেন যদি |
| --- | --- |
| LLM gateway: চাবি, সীমা, বিকল্প, হিসাব | কোন দল কত খরচ করছে, এক পাতায় |
| Prompt ও model-এর version, CI-তে eval | Prompt বদলও code-এর মতো review হয় |
| [Trace (Langfuse), OpenTelemetry](/ai-engineering/08-production-llmops) | Agent-এর ৩০ ধাপ এক ছবিতে |
| [vLLM](/llm-inference-engineer/), GPU autoscaling | নিজের model চালানো লাভজনক কি না, হিসাব আছে |
| Governance: কে, কী ডেটা, কতদিন | Audit-এ খাতা খুলে দেখাতে পারেন |

## এখন বাদ দিন

- তিনজনের দলে Kubeflow, feature store, সব একসাথে। একটি registry, একটি scheduler, CI: এতেই ৮০%।

## তিনটি project

1. **এক কমান্ডে পুরো পথ:** ডেটা → train → পরীক্ষা → registry → API → rollback।
2. **Drift পাহারা:** ইচ্ছা করে ডেটা বদলে দেখান alert আসে।
3. **ছোট LLM gateway:** দুই provider, দলপ্রতি সীমা, খরচের পাতা।

## নিজেকে যাচাই

**১. CI-তে সাধারণ test আর model test-এর তফাত?**

::: details উত্তর
সাধারণ test ঠিক/ভুল। Model test একটি সীমা: নম্বর আগেরটির চেয়ে X-এর বেশি কমলে আটকাও, আর গুরুত্বপূর্ণ দলগুলোতে আলাদা করে দেখো।
:::

**২. Training-serving skew কী?**

::: details উত্তর
একই feature দুই জায়গায় দুইভাবে হিসাব, যেমন train-এ গত ৭ দিন, চালু অবস্থায় গত ৬। এক জায়গার code দুই জায়গায় ব্যবহার করুন।
:::

**৩. Drift alarm এল। সঙ্গে সঙ্গে retrain?**

::: details উত্তর
না। আগে দেখুন ডেটার পথ ভেঙেছে কি না, সেটিই বেশি হয়। ভাঙা ডেটায় retrain করলে ভুলটি পাকা হয়ে যায়।
:::

## এরপর

গতি ও GPU-র দিকে [Inference Engineer](/llm-inference-engineer/), বড় ছবিতে [AI Architect](/ai-architect/)।
