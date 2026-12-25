# ৪৬. Machine Learning: scikit-learn

> **এই অধ্যায় শেষে পারবেন:** ডেটা থেকে একটি model-কে শেখাতে, সে সত্যিই শিখেছে না মুখস্থ করেছে তা ধরতে, আর নতুন ডেটায় ব্যবহার করতে।
>
> **আগে জানা দরকার:** [NumPy ও Pandas](./data-processing)

## গল্প দিয়ে শুরু

একটি বাসার ভাড়া কত হওয়া উচিত? মাপ, তলা, রাস্তা থেকে দূরত্ব ধরে নিয়ম লিখতে বসলেন: `if size > 1000 and floor < 3...`। ৪০টি `if` পরেও ঠিক হয় না। অথচ পাড়ার দালাল এক নজরে বলে দেন। তিনি নিয়ম মুখস্থ করেননি, **শত শত বাসা দেখে** শিখেছেন। Machine learning-এও তাই: নিয়ম লেখেন না, উদাহরণ দেন।

## সহজ করে ভাবুন: পরীক্ষার প্রস্তুতি

একজন ছাত্রকে ১০০টি অঙ্ক উত্তরসহ দিলেন। শিখল কি না বুঝবেন কীভাবে? ওই ১০০টিই পরীক্ষায় দিলে মুখস্থ করেও পুরো নম্বর পাবে। তাই ২০টি **লুকিয়ে রাখুন**, পরীক্ষা নিন সেগুলো দিয়ে।

| কথা | মানে |
| --- | --- |
| **Feature** (`X`) | যা জানি: মাপ, তলা |
| **Target** (`y`) | যা জানতে চাই: ভাড়া |
| **fit** | উত্তরসহ অনুশীলন |
| **predict** | নতুন প্রশ্নের উত্তর |
| **Overfitting** | মুখস্থ: চেনা প্রশ্নে সেরা, নতুনে ফেল |

## কোডে দেখি

```bash
python -m pip install scikit-learn
```

### ১. প্রথম model: সংখ্যা অনুমান

```python
from sklearn.linear_model import LinearRegression

sizes = [[500], [800], [1000], [1500]]     # বর্গফুট
rents = [10_000, 16_000, 20_000, 30_000]

model = LinearRegression()
model.fit(sizes, rents)
print(round(model.predict([[1200]])[0]))
print(round(model.coef_[0], 2))
```

```text [আউটপুট]
24000
20.0
```

Model নিজেই বের করেছে প্রতি বর্গফুট ২০ টাকা। `X` সবসময় টেবিল: প্রতি সারি একটি বাসা, তাই `[[1200]]`।

### ২. লুকানো প্রশ্ন দিয়ে পরীক্ষা

সাথে আসা একটি ডেটা নিই: ১৭৯৭টি হাতে লেখা অঙ্ক (০-৯), প্রতিটি ৮×৮ ঘরের ছবি।

```python
from sklearn.datasets import load_digits
from sklearn.model_selection import train_test_split
from sklearn.tree import DecisionTreeClassifier

X, y = load_digits(return_X_y=True)
X_train, X_test, y_train, y_test = train_test_split(
    X, y, test_size=0.2, random_state=42, stratify=y
)
print(X_train.shape, X_test.shape)

tree = DecisionTreeClassifier(random_state=42).fit(X_train, y_train)
print("চেনা প্রশ্নে:", round(tree.score(X_train, y_train), 2))
print("নতুন প্রশ্নে কম:", tree.score(X_test, y_test) < 0.95)
```

```text [আউটপুট]
(1437, 64) (360, 64)
চেনা প্রশ্নে: 1.0
নতুন প্রশ্নে কম: True
```

চেনা ছবিতে ১০০%, নতুন ছবিতে বেশ কম। এই ফারাকটিই মুখস্থের চিহ্ন। `random_state` দিলে প্রতিবার একই ভাগ হয়, `stratify=y` দুই ভাগেই সব অঙ্ক সমান হারে রাখে।

### ৩. একা নয়, দল: random forest

একজনের বদলে ১০০ জনের ভোট নিন, প্রত্যেকে ডেটার একটু আলাদা অংশ দেখে শিখেছে:

```python
from sklearn.ensemble import RandomForestClassifier

forest = RandomForestClassifier(n_estimators=100, random_state=42).fit(X_train, y_train)
print(forest.score(X_test, y_test) > 0.95)
print(forest.score(X_test, y_test) > tree.score(X_test, y_test))
```

```text [আউটপুট]
True
True
```

সব model-এর ব্যবহার একই: `fit`, `predict`, `score`। তাই বদলে দেখা এক লাইনের কাজ।

### ৪. "কত ভাগ ঠিক" যথেষ্ট নয়

১০০০ লেনদেনে ১০টি জালিয়াতি। যে model সবাইকে "ঠিক আছে" বলে, সে-ও ৯৯% সঠিক, অথচ একটিও ধরেনি!

```python
from sklearn.metrics import accuracy_score, precision_score, recall_score

truth = [0] * 990 + [1] * 10
lazy = [0] * 1000
useful = [0] * 985 + [1] * 5 + [1] * 8 + [0] * 2

for name, guess in [("অলস", lazy), ("কাজের", useful)]:
    print(
        name,
        accuracy_score(truth, guess),
        round(precision_score(truth, guess, zero_division=0), 2),
        recall_score(truth, guess),
    )
```

```text [আউটপুট]
অলস 0.99 0.0 0.0
কাজের 0.993 0.62 0.8
```

- **Precision:** যাদের ধরেছি, তাদের কত ভাগ সত্যিই অপরাধী? (নির্দোষকে বিরক্ত করছি কি?)
- **Recall:** সব অপরাধীর কত ভাগ ধরেছি? (কেউ পালাল কি?)

### ৫. প্রস্তুতি আর model এক সুতায়: Pipeline

সত্যিকারের ডেটায় ফাঁকা ঘর থাকে, লেখা থাকে, মাপও নানা রকম:

```python
import pandas as pd
from sklearn.compose import make_column_transformer
from sklearn.impute import SimpleImputer
from sklearn.linear_model import LogisticRegression
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import OneHotEncoder, StandardScaler

data = pd.DataFrame({
    "age": [22, 45, None, 51, 19, 38, 60, 25],
    "city": ["ঢাকা", "সিলেট", "ঢাকা", "সিলেট", "ঢাকা", "সিলেট", "সিলেট", "ঢাকা"],
    "bought": [0, 1, 0, 1, 0, 1, 1, 0],
})

prepare = make_column_transformer(
    (make_pipeline(SimpleImputer(strategy="median"), StandardScaler()), ["age"]),
    (OneHotEncoder(handle_unknown="ignore"), ["city"]),
)
pipe = make_pipeline(prepare, LogisticRegression())
pipe.fit(data[["age", "city"]], data["bought"])

new = pd.DataFrame({"age": [55, 20], "city": ["সিলেট", "ঢাকা"]})
print(pipe.predict(new))
```

```text [আউটপুট]
[1 0]
```

ফাঁকা বয়স মাঝামাঝি মান দিয়ে ভরল, বয়স এক মাপে আনল, শহরকে সংখ্যা বানাল, তারপর শিখল। সবচেয়ে বড় লাভ: নতুন ডেটাও হুবহু একই ধাপ দিয়ে যায়।

### ৬. একবার নয়, পাঁচবার পরীক্ষা: cross-validation

```python
from sklearn.model_selection import cross_val_score

scores = cross_val_score(LogisticRegression(max_iter=5000), X[:600], y[:600], cv=5)
print(len(scores), scores.mean() > 0.85)
```

```text [আউটপুট]
5 True
```

ডেটা পাঁচ ভাগ করে প্রতিবার আলাদা ভাগ লুকানো হয়। একবারের ভাগ্যের উপর ভরসা করতে হয় না।

### ৭. উত্তর ছাড়াই দল খোঁজা: clustering

```python
from sklearn.cluster import KMeans

customers = [[2, 300], [3, 350], [2, 280], [20, 5000], [22, 5200]]   # মাসে কতবার, কত টাকা
groups = KMeans(n_clusters=2, random_state=0, n_init=10).fit_predict(customers)
print(groups[0] == groups[1] == groups[2], groups[3] == groups[4], groups[0] != groups[3])
```

```text [আউটপুট]
True True True
```

কাউকে বলিনি কে "নিয়মিত ক্রেতা"। Model নিজেই দুটি দল আলাদা করেছে। উত্তরসহ শেখা হলো **supervised**, উত্তর ছাড়া **unsupervised**।

## বলুন তো, সমস্যা কোথায়?

```python [চালাবেন না]
X_scaled = StandardScaler().fit_transform(X)
X_train, X_test, y_train, y_test = train_test_split(X_scaled, y)
```

::: details উত্তর দেখুন
**Data leakage।** গড় আর মাপ বের করার সময় লুকানো প্রশ্নগুলোও দেখা হয়ে গেছে! আগে ভাগ, তারপর শুধু `X_train`-এ `fit`। Pipeline ব্যবহার করলে এই ভুল হওয়ার সুযোগই থাকে না।
:::

## সাধারণ ভুল

**১. চেনা ডেটায় নম্বর দেখে খুশি হওয়া।** আসল নম্বর `X_test`-এ।

**২. ভবিষ্যতের তথ্য feature-এ রাখা।** "অর্ডার বাতিল হবে কি না" অনুমানে `refund_date` থাকলে নম্বর হবে অবিশ্বাস্য রকম ভালো, আর কাজে লাগবে শূন্য।

**৩. আগে জটিল model।** সবসময় "গড়টাই বলো" ধরনের একটি সরল উত্তর দিয়ে শুরু করুন। জটিলটি তাকে হারাতে না পারলে লাভ কী?

**৪. অচেনা জায়গার model ফাইল খোলা।** `joblib` ও `pickle` ফাইল খুললে ভেতরের কোড চলতে পারে। শুধু নিজের বা বিশ্বস্ত ফাইল।

## পাঁচ লাইনে সারাংশ

1. নিয়ম নয়, উদাহরণ দিন: `fit(X, y)`, তারপর `predict`।
2. কিছু ডেটা লুকিয়ে রাখুন, নম্বর দেখুন সেখানে।
3. চেনায় ভালো, নতুনে খারাপ মানে overfitting।
4. বিরল ঘটনায় accuracy নয়, precision ও recall।
5. প্রস্তুতির ধাপ `Pipeline`-এ রাখুন।

## নিজেকে যাচাই করুন

**১. ক্যান্সার ধরার model-এ precision না recall, কোনটি বেশি জরুরি?**

::: details উত্তর
সাধারণত recall। একজন রোগী বাদ পড়ার দাম অনেক বেশি; ভুল করে ধরা পড়লে আরেকটি পরীক্ষায় ঠিক হয়ে যায়।
:::

**২. ChatGPT-র মতো জিনিসও কি এভাবে তৈরি?**

::: details উত্তর
মূল কথা একই, উদাহরণ থেকে শেখা। তবে সেগুলো বিশাল neural network, বানাতে লাগে PyTorch-এর মতো টুল আর অনেক GPU। তৈরি LLM দিয়ে অ্যাপ বানানো শিখতে [AI Engineering](/ai-engineering/)।
:::

## হাতে-কলমে

`load_digits`-এ `RandomForestClassifier` কোন অঙ্কগুলো সবচেয়ে বেশি গুলিয়ে ফেলে? `confusion_matrix` দিয়ে খুঁজুন।

::: details সমাধান
```python
from sklearn.metrics import confusion_matrix

matrix = confusion_matrix(y_test, forest.predict(X_test))
print(matrix.shape, matrix.sum() == len(y_test))

mistakes = [
    (int(matrix[real, guess]), real, guess)
    for real in range(10) for guess in range(10)
    if real != guess and matrix[real, guess]
]
print("ভুল আছে:", len(mistakes) > 0)
# print(sorted(mistakes, reverse=True)[:3])  নিজে চালিয়ে দেখুন
```

```text [আউটপুট]
(10, 10) True
ভুল আছে: True
```
সারি হলো আসল অঙ্ক, কলাম হলো model-এর উত্তর। কোনাকুনি ঘরগুলো ঠিক উত্তর, বাকি সব ভুল।
:::

## রিভিশন

- ২০টি অঙ্ক লুকিয়ে রাখার কারণ কী?
- ৯৯% accuracy কখন অর্থহীন?
- Data leakage একটি উদাহরণ দিয়ে বলুন।
