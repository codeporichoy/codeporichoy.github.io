# ১. প্রথম agent, framework ছাড়া

> **এই অধ্যায় শেষে পারবেন:** ২০ লাইনে একটি agent লিখতে, যে নিজে ঠিক করে কোন কাজটি আগে, আর বুঝতে chatbot-এর সঙ্গে তার তফাত কোথায়।
>
> **আগে জানা দরকার:** Python-এর function, dict আর loop ([Python বই](/python/), প্রথম দুই Part)। আগের বই [AI Engineer](/ai-engineer/) পড়া থাকলে দ্রুত এগোবেন, না থাকলেও চলবে।

## গল্প দিয়ে শুরু

রিনার চায়ের দোকানের chatbot-কে মিতু লিখলেন, "আমার চা কোথায়?" Bot বলল, "আপনার অর্ডার শিগগিরই পৌঁছাবে!" সুন্দর কথা, পুরোটাই বানানো। সে খাতা দেখেনি, কারণ তার **হাত নেই**, শুধু মুখ আছে।

দোকানের ভোলা কাকাকে একই প্রশ্ন করলে তিনি কথা বলেন না। খাতা খোলেন, নম্বর মেলান, delivery-র ছেলেকে ফোন করেন, তারপর বলেন, "আর দশ মিনিট।"

Agent মানে ভোলা কাকা: **যে উত্তর দেওয়ার আগে কাজ করে, আর পরের কাজটি নিজে ঠিক করে।**

## সহজ করে ভাবুন: চিরকুটের খেলা

Model নিজে কিছু চালাতে পারে না। সে একটি বন্ধ ঘরে বসা বুদ্ধিমান মানুষ, দরজার নিচ দিয়ে চিরকুট পাঠায়। চিরকুটে লেখা, "`find_order` চালাও, নাম মিতু।" আপনার code চিরকুট পড়ে কাজটি করে, ফল লিখে ফেরত পাঠায়। তিনি পড়েন, আবার চিরকুট দেন। যেদিন চিরকুটে কাজের কথা না থেকে শুধু উত্তর থাকে, সেদিন খেলা শেষ।

```mermaid
flowchart TB
  A[মানুষের প্রশ্ন] --> B[Model]
  B -->|চিরকুট: tool চালাও| C[আপনার code চালায়]
  C -->|ফল| B
  B -->|শুধু লেখা| D[উত্তর]
```

তিনটি শব্দ মনে রাখুন। **Tool**: যে function model-কে দেওয়া হয়েছে। **Loop**: চিরকুট আর ফলের ঘোরা। **Agent**: model + tool + loop।

## কোডে দেখি

### ১. একটি model, নিজের computer-এ

টাকা বা API key লাগবে না। [Ollama](https://ollama.com) বসিয়ে:

```bash
ollama pull qwen3.5:4b
ollama pull embeddinggemma
pip install openai pydantic
```

`llm.py` নামে রাখুন। পুরো বই এটি import করবে:

```python [llm.py]
from openai import OpenAI

client = OpenAI(base_url="http://localhost:11434/v1", api_key="ollama")
MODEL = "qwen3.5:4b"

def chat(messages, tools=None, **options):
    """Send the whole conversation, get one reply object back."""
    if isinstance(messages, str):
        messages = [{"role": "user", "content": messages}]
    settings = {"model": MODEL, "temperature": 0, "seed": 1, "reasoning_effort": "none"} | options
    if tools:
        settings["tools"] = tools
    return client.chat.completions.create(messages=messages, **settings)

def ask(messages, **options):
    """Same, but only the text."""
    return chat(messages, **options).choices[0].message.content.strip()

def embed(texts):
    """Texts to vectors. We need it from chapter 11."""
    rows = client.embeddings.create(model="embeddinggemma", input=texts)
    return [row.embedding for row in rows.data]
```

অন্য কোনো provider ব্যবহার করলে শুধু ঠিকানা, চাবি আর model-এর নাম বদলান। বাকি বই একই।

### ২. হাত ছাড়া, আর হাতসহ

আগে শুধু মুখ:

```python
from llm import ask, chat

print(ask("I am Mitu. Where is my tea order? Answer in one sentence."))
```

```text [নমুনা আউটপুট]
Hello Mitu, I don't have access to your personal order history or location, so I cannot tell you where your tea is.
```

এবার দুটি হাত। প্রতিটি tool-এর দুটি ভাগ: আসল function, আর model-কে দেখানোর **পরিচয়পত্র** (নাম, কী করে, কী কী লাগে)।

```python
import json

ORDERS = {"mitu": 1042, "karim": 1043}
STATUS = {1042: "left the stall 5 minutes ago, 10 minutes to go", 1043: "delivered"}

def find_order(customer):
    return ORDERS.get(customer.lower(), "no order under this name")

def order_status(order_id):
    return STATUS.get(order_id, "no such order")

def card(name, about, **inputs):
    return {"type": "function", "function": {"name": name, "description": about, "parameters": {
        "type": "object", "properties": {key: {"type": kind} for key, kind in inputs.items()}, "required": list(inputs)}}}

FUNCTIONS = {"find_order": find_order, "order_status": order_status}
CARDS = [card("find_order", "Find the order number. The name of the customer is enough.", customer="string"),
         card("order_status", "Tell where an order is now.", order_id="integer")]
```

### ৩. Loop

```python
RULE = "Use the tools for every fact. Never guess. If a tool gives you a number that another tool needs, call that tool next."

def agent(task):
    messages = [{"role": "system", "content": RULE}, {"role": "user", "content": task}]
    for step in range(1, 7):
        message = chat(messages, tools=CARDS).choices[0].message
        if not message.tool_calls:
            return message.content
        messages.append(message)
        for call in message.tool_calls:
            arguments = json.loads(call.function.arguments)
            result = FUNCTIONS[call.function.name](**arguments)
            print(f"step {step}: {call.function.name}({arguments}) -> {result}")
            messages.append({"role": "tool", "tool_call_id": call.id, "content": str(result)})
    return "I could not finish."

print(agent("I am Mitu. Where is my tea order? Answer in one sentence."))
```

```text [নমুনা আউটপুট]
step 1: find_order({'customer': 'Mitu'}) -> 1042
step 2: order_status({'order_id': 1042}) -> left the stall 5 minutes ago, 10 minutes to go
Your tea order (number 1042) left the stall 5 minutes ago and is 10 minutes away.
```

::: info RULE লাইনটি কেন
প্রথমবার আমরা এই লাইন ছাড়া চালিয়েছিলাম। Model অর্ডার নম্বরটি আনল, তারপর দ্বিতীয় tool না ডেকেই বলে দিল, "Your tea order is currently at the post office." হাত থাকলেও মুখ বানিয়ে বলতে পারে। নির্দেশে কমে, পুরো যায় না, তাই [অধ্যায় ৮](./self-check)-এ যাচাই শিখব।
:::

কোথাও লেখা নেই "আগে নম্বর খোঁজো, তারপর অবস্থা দেখো"। Model দেখল `order_status` চায় একটি নম্বর, নম্বর নেই, নম্বর দেয় `find_order`। ক্রমটি **সে** ঠিক করেছে। এটুকুই agent, বাকি বই এই ২০ লাইনকে ভরসাযোগ্য করার গল্প।

### ৪. কী কী বিপদ লুকিয়ে আছে

ওপরের code চলে, কিন্তু চাকরিতে নেওয়ার মতো নয়। খুঁজে দেখুন তো:

| বিপদ | কোথায় সারাব |
| --- | --- |
| Model এমন tool-এর নাম দিল যা নেই, `KeyError` | [অধ্যায় ৩](./toolkit) |
| Tool ভাঙল, পুরো program বন্ধ | [অধ্যায় ৬](./errors) |
| একই ভুল ছয়বার করল, টাকা গেল | [অধ্যায় ৫](./limits) |
| মিতু সেজে করিমের অর্ডার দেখা গেল | [অধ্যায় ৩৯](./permissions) |
| উত্তরটি ঠিক কি না, কেউ মাপেনি | [Part 6](./fake-world) |

## বলুন তো, কোনটি agent?

(ক) প্রশ্ন নিয়ে document খুঁজে উত্তর লেখা program, যে সবসময় একবারই খোঁজে। (খ) যে program ফল দেখে ঠিক করে আবার খুঁজবে কি না। (গ) প্রতি রাতে report পাঠানো script, যার ভাষাটি model লেখে।

::: details উত্তর দেখুন
শুধু (খ)। (ক) আর (গ)-তে model আছে, কিন্তু **পরের ধাপ code-এ লেখা**। ওগুলো workflow। তাতে লজ্জার কিছু নেই, বেশিরভাগ কাজে সেটিই ভালো। [পরের অধ্যায়](./when-agent) এই বাছাই নিয়ে।
:::

## সাধারণ ভুল

**১. Framework দিয়ে শুরু।** তখন ভুল হলে মনে হয় জাদু ভেঙেছে। ২০ লাইনের loop চেনা থাকলে যেকোনো framework-এর ভেতরে কী হচ্ছে ধরতে পারবেন।

**২. Model function চালায় ভাবা।** সে শুধু চায়। চালান আপনি, তাই **না বলার** ক্ষমতাও আপনার।

**৩. Assistant-এর চিরকুটটি আলোচনায় না জোড়া।** শুধু ফল জুড়লে model বোঝে না ফলটি কিসের, বেশিরভাগ API error দেয়।

## পাঁচ লাইনে সারাংশ

1. Agent = model + tool + loop।
2. Model চিরকুট লেখে, কাজ চালায় আপনার code।
3. Tool-এর দুই ভাগ: function আর পরিচয়পত্র।
4. চিরকুট থাকলে ঘোরো, না থাকলে উত্তর।
5. পরের ধাপ কে ঠিক করে, সেটিই agent আর workflow-এর তফাত।

## নিজেকে যাচাই করুন

**১. `messages.append(message)` লাইনটি মুছে দিলে কী হবে?**

::: details উত্তর
আলোচনায় একটি উত্তর থাকবে যার প্রশ্ন নেই। Provider-ভেদে error আসবে, নয়তো model একই tool আবার ডাকবে, কারণ সে যে ডেকেছিল তার চিহ্নই নেই।
:::

**২. দুটি tool-কে জুড়ে `my_order_status(customer)` একটিই বানালে ভালো, না খারাপ?**

::: details উত্তর
এই কাজের জন্য ভালো। এক ধাপ কম, ভুলের সুযোগ কম, টাকাও কম। যে দুটি tool **সবসময়** পরপর ডাকা হয়, সেগুলো জুড়ে দেওয়াই নিয়ম ([অধ্যায় ৯](./tool-design))। এখানে আলাদা রেখেছি যাতে loop-টি দেখা যায়।
:::

## হাতে-কলমে

Agent-এর একটি পালায় দুটি চিরকুট একসাথে আসতে পারে। Model ছাড়াই, শুধু চিরকুটের তালিকা নিয়ে সব চালিয়ে ফল ফেরানোর function `answer_slips` লিখুন। অচেনা tool-এ যেন program না ভাঙে।

::: details সমাধান
```python
def answer_slips(slips, functions):
    results = []
    for name, arguments in slips:
        function = functions.get(name)
        results.append(function(**arguments) if function else f"no tool called {name}")
    return results

print(answer_slips([("find_order", {"customer": "Karim"}), ("order_status", {"order_id": 1042}), ("fly", {})], FUNCTIONS))
```

```text [আউটপুট]
[1043, 'left the stall 5 minutes ago, 10 minutes to go', 'no tool called fly']
```
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- Agent-এর সূত্রটি?
- চিরকুটের খেলায় কে কী করে?
- Chatbot, workflow, agent: এক লাইনে তফাত।
