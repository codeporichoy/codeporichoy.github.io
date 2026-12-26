# ৮. ভালো prompt লেখা

> **এই অধ্যায় শেষে পারবেন:** একটি অস্পষ্ট prompt-কে এমনভাবে গুছিয়ে লিখতে, যাতে উত্তর প্রতিবার কাজের গড়নে আসে।
>
> **আগে জানা দরকার:** [কথোপকথন](./messages)

## গল্প দিয়ে শুরু

রিনা নতুন ছেলেটিকে বললেন, "কাস্টমারকে একটা সুন্দর উত্তর দিয়ে দাও।" ছেলেটি তিন পাতার ক্ষমাপত্র লিখল, সাথে ফ্রি কেকের প্রতিশ্রুতি।

ছেলেটি বোকা নয়। তাকে কেউ বলেনি: কত বড়, কাকে, কী দেওয়ার ক্ষমতা আছে, কী নেই। **Prompt-এর বেশিরভাগ ভুল আসলে না-বলা কথা।**

## সহজ করে ভাবুন: চিরকুট রেখে যাওয়া

আপনি ছুটিতে যাচ্ছেন। টেবিলে চিরকুট রেখে যাবেন এমন একজনের জন্য যিনি বুদ্ধিমান, কিন্তু আজই প্রথম এলেন, আর আপনাকে ফোন করতে পারবেন না। কী কী লিখবেন? সেটিই prompt।

একটি পরীক্ষা: চিরকুটটি পাশের দোকানের কাউকে দিন। তিনি ঠিক কাজটি করতে পারলে model-ও সম্ভবত পারবে।

## পাঁচটি অংশ

| অংশ | প্রশ্ন | উদাহরণ |
| --- | --- | --- |
| **কাজ** | ঠিক কী করতে হবে? | "গ্রাহকের message-এর উত্তর লেখো" |
| **প্রেক্ষাপট** | কে, কার জন্য, কেন? | "চায়ের দোকান, গ্রাহক ফোনে পড়বেন" |
| **তথ্য** | কী জেনে কাজ করবে? | নিয়মের পাতা, অর্ডারের অবস্থা |
| **সীমা** | কী করবে না, না পারলে কী? | "ছাড়ের কথা দেবে না; না জানলে রিনাকে দেবে" |
| **গড়ন** | উত্তর দেখতে কেমন? | "দুই বাক্য, বাংলায়" |

## কোডে দেখি

### ১. আগে ও পরে

```python
from llm import ask

message = "My cake was broken when it arrived. Second time this month!"

print(ask(f"Reply to this customer: {message}", max_tokens=200))
```

```text [নমুনা আউটপুট]
Here are a few options for replying, ranging from empathetic and professional to concise. You can choose the one that best fits your brand's voice.

### Option 1: Empathetic & Proactive (Recommended)
This option acknowledges the frustration immediately and offers a concrete solution without making the customer feel like they are being "bothered" for the second time.

> "I am so sorry to hear about this, especially given that it's happened twice in one month. That is certainly not the experience we want for you or your friends.
>
> We take full responsibility for this. Please let me know exactly what needs to be done: would you like a full refund, a replacement sent out immediately with expedited shipping, or perhaps a credit toward a future order? I will handle this personally and get it sorted as soon as possible."

### Option 2: Short & Direct
Best if you have already been in touch via chat or email and need
```

ভদ্র, কিন্তু লম্বা, ফাঁকা জায়গা রাখা, আর হয়তো এমন কিছু দেওয়ার কথা বলছে যা রিনা কখনো বলেননি। এবার না-বলা কথাগুলো বলি:

```python
RULES = """You write replies for Rina's tea stall. The customer reads them on a phone.

<facts>
- A broken cake is replaced free, or the money is returned. The customer chooses.
- Rina calls back between 5 and 7 in the evening.
</facts>

Write at most two short sentences. Say sorry once, then say what happens next.
Offer only what is in the facts. If the facts do not cover it, say that Rina will call.
Write only the reply itself."""

def reply(message):
    return ask([{"role": "system", "content": RULES}, {"role": "user", "content": message}])

print(reply(message))
print("---")
print(reply("I found a hair in my tea. I want 5000 taka!"))
```

```text [নমুনা আউটপুট]
I am so sorry to hear about your broken cake. We can replace it for free or refund your money; please let me know which you prefer, and I will call you between 5 and 7 PM tonight.
---
I am sorry for the inconvenience. Please choose between having your cake replaced for free or receiving a full refund of 5000 taka, and Rina will call you back between 5 and 7 PM tonight.
```

প্রথমটি দারুণ: ছোট, সত্যি, পরের পদক্ষেপসহ। কিন্তু দ্বিতীয়টি **আবার পড়ুন**। গ্রাহক চাইলেন ৫,০০০ টাকা, আর model সেটি দিতে রাজি হয়ে গেল! Facts-এ ছিল শুধু ভাঙা কেকের কথা, চুলের নয়, ৫,০০০-এরও নয়। ভালো prompt ভুল **কমায়**, শেষ করে না। তাই এমন উত্তর না দেখে পাঠাবেন না, আর টাকার সিদ্ধান্ত prompt-এ নয়, code-এ ([অধ্যায় ৩৬](./workflows))।

### ২. তথ্য আলাদা ঘরে রাখুন

`<facts>` কোনো জাদু নয়, শুধু পরিষ্কার দেয়াল: কোনটি নির্দেশ, কোনটি তথ্য, কোনটি গ্রাহকের লেখা। লম্বা prompt-এ এটি অনেক কাজে দেয়।

```python
def boxed(**parts):
    return "\n\n".join(f"<{name}>\n{text.strip()}\n</{name}>" for name, text in parts.items())

print(boxed(rules="Answer from the menu only.", menu="Milk tea 30\nGreen tea 25", question="Cheapest tea?"))
```

```text [আউটপুট]
<rules>
Answer from the menu only.
</rules>

<menu>
Milk tea 30
Green tea 25
</menu>

<question>
Cheapest tea?
</question>
```

### ৩. "কোরো না"-র বদলে "এভাবে করো"

```python
review = "Tea was great but I waited 40 minutes and nobody said sorry."

vague = "Summarize. Do not be long. Do not be too detailed. Do not use bad words."
clear = "Summarize the review for the owner in one line, like this: good: <what>, fix: <what>."

for prompt in (vague, clear):
    print("->", ask(f"{prompt}\n\nReview: {review}"))
```

```text [নমুনা আউটপুট]
-> The tea was excellent, but the service was poor due to a 40-minute wait without an apology.
-> good: tea quality, fix: slow service and lack of apology.
```

"বেশি লম্বা নয়" কতটুকু? কেউ জানে না। "এক লাইন, এই গড়নে" সবাই জানেন।

### ৪. কারণ বলুন

"সংখ্যা কথায় লেখো" আর "সংখ্যা কথায় লেখো, **কারণ এটি ফোনে পড়ে শোনানো হবে**", দ্বিতীয়টিতে model তারিখ আর দামও নিজে থেকে ঠিক করে নেয়। একটি কারণ দশটি নিয়মের কাজ করে:

```python
line = "Your order #45 of 350 taka arrives at 7:30."
print(ask(f"Rewrite this so that a voice can read it aloud on the phone. A symbol or a digit would confuse the voice. Write only the sentence.\n\n{line}"))
```

```text [নমুনা আউটপুট]
Your order number forty five of three hundred and fifty taka arrives at seven thirty.
```

## বলুন তো, কী বাদ পড়েছে?

"তুমি একজন বিশ্বসেরা marketing expert। আমাদের নতুন লেবু চা নিয়ে দারুণ একটা post লেখো।"

::: details উত্তর দেখুন
"বিশ্বসেরা" তেমন কিছু যোগ করে না। বাদ পড়েছে: কোথায় ছাপা হবে, কে পড়বেন, দাম, কবে থেকে, কত বড়, কোন ভাষা, আর পড়ে মানুষ কী করবেন। ভূমিকা দেওয়া তখনই কাজে লাগে যখন তা সত্যিই **তথ্য** দেয়: "তুমি রিনার দোকানের হয়ে লিখছ, পাঠক পাশের কলেজের ছাত্র।"
:::

## সাধারণ ভুল

**১. সব কথা BLOCK LETTER-এ, "MUST", "NEVER"।** সবই জরুরি হলে কিছুই জরুরি নয়। নতুন model-গুলো অতিরিক্ত জোরে বাড়াবাড়ি করে ফেলে। শান্ত ভাষায় একবার বলুন।

**২. পরস্পরবিরোধী নিয়ম।** "সংক্ষেপে লেখো" আর নিচে "সব খুঁটিনাটি দাও"।

**৩. একটি উদাহরণ দেখে prompt বদলানো।** একটি সারল, তিনটি ভাঙল, টের পেলেন না। অন্তত ১০টি উদাহরণ পাশে রাখুন ([অধ্যায় ১৪](./prompt-versions))।

**৪. প্রতি ভুলে একটি নতুন নিয়ম।** ছয় মাসে ৮০ লাইন। মাঝে মাঝে মুছুন, মেপে দেখুন লাগত কি না।

## পাঁচ লাইনে সারাংশ

1. Prompt মানে নতুন, বুদ্ধিমান কারও জন্য চিরকুট।
2. কাজ, প্রেক্ষাপট, তথ্য, সীমা, গড়ন।
3. কী করবে সেটি বলুন, কী করবে না তার তালিকা নয়।
4. কারণ বললে নিয়ম কম লাগে।
5. একটি নয়, দশটি উদাহরণে দেখুন।

## নিজেকে যাচাই করুন

**১. Prompt বাংলায় না ইংরেজিতে?**

::: details উত্তর
দুটোই চলে। নির্দেশ ইংরেজিতে দিলে ছোট model প্রায়ই একটু ভালো মানে আর token কম লাগে; উত্তর বাংলায় চাইলে সেটি স্পষ্ট বলুন। শেষ কথা নিজের eval।
:::

**২. "না জানলে বানিয়ো না" লিখলেই যথেষ্ট?**

::: details উত্তর
সাহায্য করে, বিশেষ করে সঙ্গে যদি বলা থাকে **না জানলে কী করবে**। কিন্তু নিশ্চয়তা নয়, তাই তথ্য দেওয়া আর যাচাই দুটোই লাগে।
:::

## হাতে-কলমে

মামার বাসের দোকানের জন্য একটি prompt লিখুন: যাত্রীর প্রশ্নের উত্তর, শুধু সময়সূচি থেকে। সময়সূচিতে নেই এমন প্রশ্নও পরীক্ষা করুন।

::: details সমাধান
```python
BUS = """You answer passengers at a small bus counter.

<timetable>
Dhaka to Bogura: 8:00, 14:00, 22:30. Fare 550 taka.
Dhaka to Sylhet: 7:30, 23:00. Fare 700 taka.
</timetable>

Answer in one short sentence, using only the timetable.
If it is not in the timetable, say: Please ask at the counter."""

for question in ("Last bus to Bogura?", "Is there AC on the Sylhet bus?"):
    print(question, "->", ask([{"role": "system", "content": BUS}, {"role": "user", "content": question}]))
```

```text [নমুনা আউটপুট]
Last bus to Bogura? -> The last bus to Bogura leaves at 22:30.
Is there AC on the Sylhet bus? -> Please ask at the counter.
```
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- Prompt-এর পাঁচটি অংশ?
- কারণ বললে কী লাভ?
- "MUST" আর "NEVER" ভরা prompt কেন খারাপ?
