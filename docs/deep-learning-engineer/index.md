# Deep Learning Engineer

> **এক লাইনে:** Neural network নিজে বানান, শেখান, আর না শিখলে **কেন** শিখছে না তা খুঁজে বের করেন।
>
> **মানাবে যদি:** অঙ্ক, PyTorch আর ধৈর্য, তিনটিই আছে।
>
> **আগে জানা দরকার:** [সবার ভিত্তি](/ai-engineering/roadmap-core)-র ধাপ ১–৩, [ML Engineer](/ml-engineer/)-এর ধাপ ১–৩

::: info বইটি লেখা হচ্ছে
এই role-এর অধ্যায়গুলো এখনো আসেনি। আজ এখানে আছে **পুরো পথটি**: কী শিখবেন, কোন ক্রমে, আর কী করতে পারলে ধাপটি শেষ। সম্পূর্ণ বই: [AI Engineer](/ai-engineer/) ও [AI Agent Engineer](/ai-agent-engineer/)।
:::

## একদিনের কাজ

করিমের model পাতার ছবি দেখে গাছের রোগ ধরে। Loss কমছে না, তিন দিন ধরে। বন্ধু বললেন, "আরও বড় model নাও।" করিম উল্টোটা করলেন: **মাত্র ৮টি ছবি** দিয়ে শেখাতে গেলেন। আটটি ছবি মুখস্থ করতে না পারলে সমস্যা model-এর আকারে নয়। পারল না। খুঁজে দেখা গেল, ছবি এলোমেলো করা হয়েছে, কিন্তু রোগের নামগুলো সেই সঙ্গে নয়।

Deep learning-এ ভুল code প্রায়ই **error দেয় না, শুধু খারাপ শেখে**। তাই এই role-এর আসল দক্ষতা গোয়েন্দাগিরি।

## পথ

**১. Neuron থেকে network** → **২. PyTorch** → **৩. শেখানোর কৌশল** → **৪. ছবি: CNN** → **৫. ক্রম: RNN থেকে Transformer** → **৬. বড় করে শেখানো** → **৭. চালু করা**

### ধাপ ১: Neuron থেকে network

XOR একটি সরল রেখায় ভাগ করা যায় না। মাঝে একটি স্তর বসালে যায়। পুরো network, পেছনে ফেরার অঙ্কসহ:

```python
import math, random

rng = random.Random(1)
data = [((0, 0), 0), ((0, 1), 1), ((1, 0), 1), ((1, 1), 0)]
hidden = [[rng.uniform(-1, 1) for _ in range(3)] for _ in range(4)]
last = [rng.uniform(-1, 1) for _ in range(5)]
sigmoid = lambda x: 1 / (1 + math.exp(-x))

def forward(x):
    h = [math.tanh(w[0] * x[0] + w[1] * x[1] + w[2]) for w in hidden]
    return h, sigmoid(sum(w * v for w, v in zip(last, h)) + last[4])

for step in range(3001):
    if step in (0, 300, 3000):
        print(f"step {step:4}:", [round(forward(x)[1], 2) for x, _ in data])
    for x, y in data:
        h, p = forward(x)
        error = p - y
        for i, w in enumerate(hidden):
            back = error * last[i] * (1 - h[i] ** 2)
            for j, value in enumerate((*x, 1)):
                w[j] -= 0.2 * back * value
        for i, value in enumerate((*h, 1)):
            last[i] -= 0.2 * error * value
```

```text [আউটপুট]
step    0: [0.46, 0.56, 0.4, 0.51]
step  300: [0.01, 0.99, 0.99, 0.01]
step 3000: [0.0, 1.0, 1.0, 0.0]
```

ঠিক উত্তর `0, 1, 1, 0`। প্রথমে এলোমেলো, শেষে প্রায় ঠিক। `back` লাইনটিই **backpropagation**: শেষের ভুলের দায় আগের স্তরে ভাগ করে দেওয়া।

| কী শিখবেন | পেরেছেন যদি |
| --- | --- |
| Neuron, activation, loss | Activation বাদ দিলে গভীর network কেন এক স্তরের সমান, বোঝান |
| Chain rule, backpropagation | হাতে বের করা gradient PyTorch-এর সঙ্গে মেলে |
| Shape | প্রতিটি লাইনে tensor-এর আকার আগেই বলেন |

### ধাপ ২: PyTorch

Tensor, autograd, `nn.Module`, Dataset ও DataLoader, GPU, checkpoint। **পেরেছেন যদি** না দেখে নিজের training loop লেখেন। TensorFlow আর Keras পড়তে পারাই যথেষ্ট।

### ধাপ ৩: শেখানোর কৌশল

| কী শিখবেন | পেরেছেন যদি |
| --- | --- |
| Optimizer, learning rate schedule, warmup | Loss-এর রেখা দেখে "বেশি" বা "কম" চেনেন |
| Batch norm, layer norm, residual, শুরুর মান | গভীর network-এ gradient কেন হারায়, কে বাঁচায় |
| Dropout, weight decay, augmentation | Overfitting-এর ওষুধ একটি একটি করে মাপেন |
| **Debug:** ৮টি উদাহরণ মুখস্থ করানো | শেখা শুরুর আগে এই পরীক্ষাটি অভ্যাস |

### ধাপ ৪: ছবি

Convolution, ResNet, transfer learning, detection, segmentation, vision transformer। **পেরেছেন যদি** ৫০০ ছবি দিয়ে কাজের একটি classifier বানান, আর কোন ছবিতে কেন ভুল করে দেখান।

### ধাপ ৫: ক্রম

RNN, LSTM, attention, **Transformer**। **পেরেছেন যদি** attention শূন্য থেকে লেখেন, আর RNN-এর কোন সমস্যা সেটি মেটাল বলেন। এর পরের গভীরতা [LLM Engineer](/llm-engineer/)-এ।

### ধাপ ৬: বড় করে শেখানো

Mixed precision, gradient accumulation, একাধিক GPU, experiment tracking, আবার চালালে একই ফল। **পেরেছেন যদি** GPU কত সময় বসে থাকে তা মেপে DataLoader সারান।

### ধাপ ৭: চালু করা

Export (ONNX), quantization, ফোনে চালানো, মান পড়লে টের পাওয়া। বাকিটা [MLOps](/mlops-engineer/)-এ।

## এখন বাদ দিন

- প্রতিটি নতুন architecture। ResNet আর Transformer ভালো করে জানলে বাকি পড়া সহজ।
- দামি GPU কেনা। শেখার জন্য ফ্রি notebook আর ছোট data যথেষ্ট।

## তিনটি project

1. **শূন্য থেকে network**, তারপর একই জিনিস PyTorch-এ, gradient মিলিয়ে।
2. **গাছের রোগ বা দেশি ফল চেনা**, নিজের তোলা ছবিতে, transfer learning দিয়ে।
3. **ভাঙা training সারানো:** ইচ্ছা করে পাঁচটি bug ঢোকান, বন্ধুকে দিন, তাঁরটি নিজে সারান।

## নিজেকে যাচাই

**১. Loss প্রথম ধাপেই `nan`। তিনটি সন্দেহ?**

::: details উত্তর
Learning rate বেশি, `log(0)` বা শূন্য দিয়ে ভাগ, আর ডেটাতেই `nan`। আগে ডেটা দেখুন, সেটি সবচেয়ে সস্তা।
:::

**২. `model.eval()` ভুলে গেলে?**

::: details উত্তর
Dropout তখনও এলোমেলো neuron বন্ধ করছে, batch norm batch দেখে বদলাচ্ছে। একই ছবিতে বারবার আলাদা উত্তর আসে।
:::

## এরপর

ফ্রি বই: [Dive into Deep Learning](https://d2l.ai/)। ফ্রি কোর্স: [fast.ai](https://course.fast.ai/)।
