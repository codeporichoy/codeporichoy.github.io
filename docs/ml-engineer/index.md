# ML Engineer (ও Data Scientist)

> **এক লাইনে:** নিজেদের ডেটা থেকে model বানান, train করেন, আর চালু রাখেন: চাহিদা, জালিয়াতি, পছন্দ, দাম।
>
> **মানাবে যদি:** ডেটা, পরিসংখ্যান আর অঙ্কে আগ্রহ আছে।
>
> **আগে জানা দরকার:** [সবার ভিত্তি](/ai-engineering/roadmap-core)-র ধাপ ১–৩

::: info বইটি লেখা হচ্ছে
এই role-এর অধ্যায়গুলো এখনো আসেনি। আজ এখানে আছে **পুরো পথটি**: কী শিখবেন, কোন ক্রমে, আর কী করতে পারলে ধাপটি শেষ। সম্পূর্ণ বই: [AI Engineer](/ai-engineer/) ও [AI Agent Engineer](/ai-agent-engineer/)।
:::

## একদিনের কাজ

কাল কত সিঙ্গারা ভাজবেন? রিনা আন্দাজে ৩০০ ভাজেন, ৮০টি ফেলে দেন। করিম দুই বছরের বিক্রি, বৃষ্টি আর ছুটির দিন নিয়ে বসলেন। প্রথমে neural network নয়, **"গত সপ্তাহের একই দিন যত"**। তাতেই ভুল অর্ধেক। তারপর gradient boosting, আরও কিছুটা।

LLM এখানে লাগেনি। সারি-কলামের ডেটায় পুরোনো পদ্ধতিই এখনো রাজা।

## পথ

**১. অঙ্ক ও পরিসংখ্যান** → **২. Classic ML** → **৩. ভালো ডেটা, সৎ মাপ** → **৪. Deep learning** → **৫. একটি বিশেষ দিক** → **৬. চালু করা**

### ধাপ ১: অঙ্ক ও পরিসংখ্যান

| কী শিখবেন | পেরেছেন যদি |
| --- | --- |
| Linear algebra: matrix, eigenvalue, SVD | PCA কী করছে ছবি এঁকে বোঝান |
| Calculus: partial derivative, chain rule | দুই স্তরের network-এর gradient হাতে বের করেন |
| Probability, Bayes, distribution | Test পজিটিভ মানেই রোগ নয়, হিসাবসহ দেখান |
| Hypothesis test, confidence interval, A/B test | "তফাতটা সত্যি না ভাগ্য" উত্তর দেন |

### ধাপ ২: Classic machine learning

শেখা মানে ভুলের ঢাল ধরে নামা। পুরো ভাবনাটি দশ লাইনে:

```python
rain = [0, 1, 2, 3, 4]
sold = [300, 262, 218, 181, 139]

base, slope = 0.0, 0.0
for step in range(2001):
    errors = [base + slope * x - y for x, y in zip(rain, sold)]
    if step in (0, 100, 2000):
        print(f"step {step:4}: sold = {base:5.1f} {slope:+6.1f} * rain   mean squared error {sum(e * e for e in errors) / 5:9.1f}")
    base -= 0.05 * 2 * sum(errors) / 5
    slope -= 0.05 * 2 * sum(e * x for e, x in zip(errors, rain)) / 5
```

```text [আউটপুট]
step    0: sold =   0.0   +0.0 * rain   mean squared error   51650.0
step  100: sold = 287.1  -35.5 * rain   mean squared error      63.3
step 2000: sold = 300.6  -40.3 * rain   mean squared error       1.8
```

কেউ বলেনি "বৃষ্টিতে বিক্রি কমে"। সংখ্যা থেকে নিজে শিখেছে। বিশাল LLM-ও ঠিক এভাবেই শেখে, শুধু দুটির বদলে শত শত কোটি সংখ্যা।

| কী শিখবেন | পেরেছেন যদি |
| --- | --- |
| Linear ও logistic regression, gradient descent | ওপরের code logistic-এ বদলান |
| Decision tree, random forest, gradient boosting | কেন টেবিলের ডেটায় এরা এত ভালো, বলেন |
| KNN, SVM, naive Bayes | কখন ব্যবহার করবেন **না**, জানেন |
| Clustering (k-means), PCA | কয়টি দল রাখবেন, কারণ দেখান |
| [scikit-learn](/python/machine-learning), pipeline | প্রস্তুতি আর model এক সুতায় |

### ধাপ ৩: ভালো ডেটা, সৎ মাপ

| কী শিখবেন | পেরেছেন যদি |
| --- | --- |
| Feature engineering | তিনটি নতুন কলাম বানিয়ে লাভ মাপেন |
| **Data leakage** | "৯৯% ঠিক!" শুনে খুশি নয়, সন্দেহ হয় |
| Cross-validation, সময় ধরে ভাগ | ভবিষ্যৎ দিয়ে অতীত অনুমান করেন না |
| Precision, recall, F1, ROC-AUC, calibration | ভুলের দাম দেখে মাপ বাছেন |
| Hyperparameter tuning | আগে সরল baseline, তারপর tuning |
| Bias ও fairness | দল ধরে আলাদা করে ভুলের হার দেখান |

### ধাপ ৪: Deep learning

| কী শিখবেন | পেরেছেন যদি |
| --- | --- |
| Neuron, feed-forward network, activation | NumPy-তে ছোট network, শূন্য থেকে |
| **Backpropagation** | হাতে বের করা gradient PyTorch-এর সঙ্গে মেলে |
| Optimizer (SGD, Adam), learning rate | তিনটি learning rate-এর loss রেখা দেখে চিনতে পারেন |
| Dropout, batch norm, layer norm | কোনটি কোথায়, আর test-এর সময় কী বদলায় |
| **PyTorch** | নিজের training loop, GPU, checkpoint |
| TensorFlow, Keras | পুরোনো project পড়তে পারেন; নতুন শুরু PyTorch-এ |
| CNN, RNN, Transformer | কোন ডেটায় কোনটি, আর কেন |
| Transfer, self-supervised, contrastive learning | ৫০০ ছবি দিয়েও ভালো model বানান |

এই ধাপটির নিজের আলাদা বই আছে: [Deep Learning Engineer](/deep-learning-engineer/)।

### ধাপ ৫: একটি দিকে গভীরে

সব নয়, একটি: **recommendation**, **computer vision**, **NLP**, **time series**, বা **reinforcement learning**।

### ধাপ ৬: চালু করা

Model-কে API-তে দেওয়া, training আর চালানোর হিসাব হুবহু এক রাখা, drift দেখা। পুরোটা [MLOps](/mlops-engineer/)-এ।

## Data Scientist হতে চাইলে

ধাপ ১–৩ আরও গভীরে, সাথে: **SQL খুব ভালো করে**, experiment design, causal inference, chart ও গল্প বলা। ধাপ ৪ হালকা। তফাতটা এক লাইনে: Data Scientist **সিদ্ধান্ত** দেন, ML Engineer **system** দেন।

## এখন বাদ দিন

- প্রতিটি algorithm-এর প্রমাণ মুখস্থ
- Kaggle-এ ০.০০১ বাড়াতে ২০টি model জোড়া। একবার করুন, অভ্যাস নয়।

## তিনটি project

1. **দোকানের চাহিদা অনুমান:** সরল baseline-কে হারাতে পারলেন কি না, টাকার হিসাবে।
2. **জালিয়াতি ধরা:** ০.৫% জালিয়াতি, precision-recall-এর দাম কষে সীমা বাছা।
3. **শূন্য থেকে neural network**, তারপর একই জিনিস PyTorch-এ।

## নিজেকে যাচাই

**১. Test-এ ৯৮%, চালু করার পরে ৬১%। তিনটি সন্দেহ?**

::: details উত্তর
Leakage, এলোমেলো ভাগে ভবিষ্যতের ডেটা ঢুকে যাওয়া, আর training ও চালানোর সময় feature আলাদাভাবে বানানো। চতুর্থ: দুনিয়া বদলে গেছে (drift)।
:::

**২. Random forest আর gradient boosting-এর তফাত?**

::: details উত্তর
প্রথমটিতে অনেক গাছ আলাদা আলাদা শেখে, গড় নেওয়া হয়। দ্বিতীয়টিতে প্রতিটি নতুন গাছ আগেরগুলোর ভুল সারায়, সাধারণত একটু ভালো, একটু বেশি tuning লাগে।
:::

**৩. LLM থাকতে ML শেখার দরকার কী?**

::: details উত্তর
টেবিলের ডেটায় ছোট model দ্রুত, সস্তা, ব্যাখ্যা করা যায়, আর প্রায়ই বেশি ঠিক। আর LLM-এর eval বোঝার ভাষাটিও এখান থেকেই আসে।
:::

## এরপর

ভাষার model-এ যেতে চাইলে [LLM Engineer](/llm-engineer/), চালু রাখার দিকে [MLOps Engineer](/mlops-engineer/)।
