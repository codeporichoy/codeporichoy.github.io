# Voice AI Engineer

> **এক লাইনে:** এমন AI বানান যার সঙ্গে মানুষ **কথা বলতে** পারেন, ফোনে বা app-এ।
>
> **মানাবে যদি:** real-time system, অডিও আর মানুষের অনুভূতির খুঁটিনাটি ভালো লাগে।
>
> **আগে জানা দরকার:** [সবার ভিত্তি](/ai-engineering/roadmap-core), [WebSocket](/backend/websockets)-এর ধারণা

::: info বইটি লেখা হচ্ছে
এই role-এর অধ্যায়গুলো এখনো আসেনি। আজ এখানে আছে **পুরো পথটি**: কী শিখবেন, কোন ক্রমে, আর কী করতে পারলে ধাপটি শেষ। সম্পূর্ণ বই: [AI Engineer](/ai-engineer/) ও [AI Agent Engineer](/ai-agent-engineer/)।
:::

## একদিনের কাজ

রিনার দোকানে ফোন ধরে একটি voice agent। ভোলা কাকা বললেন, "দুই কাপ চা, আর..." একটু ভাবলেন। Agent ভাবল কথা শেষ, বলতে শুরু করল। কাকা বিরক্ত হয়ে ফোন রাখলেন।

লেখা বোঝা ঠিক ছিল, উত্তরও ঠিক। ভুল ছিল **কখন কথা বলবে** তাতে। Voice-এর কঠিন অংশ এটিই।

## পথ

**১. কথা থেকে লেখা** → **২. পালা বোঝা** → **৩. লেখা থেকে কথা** → **৪. ফোন ও real-time** → **৫. মাপা**

মানুষ এক সেকেন্ডের কম নীরবতা আশা করেন। প্রতিটি অংশ সেই সময়ের ভাগ নেয়:

```python
one_by_one = {"end of speech": 500, "speech to text": 300, "model, full answer": 1400, "text to speech": 600, "network": 100}
streaming = {"end of speech": 250, "speech to text (already running)": 50, "model, first words": 350, "speech, first sound": 150, "network": 60}

for name, parts in (("one after another", one_by_one), ("streaming", streaming)):
    slowest = max(parts, key=parts.get)
    print(f"{name:17} {sum(parts.values()):5} ms before the first sound, slowest: {slowest}")
```

```text [আউটপুট]
one after another  2900 ms before the first sound, slowest: model, full answer
streaming           860 ms before the first sound, slowest: model, first words
```

(সংখ্যাগুলো বোঝানোর জন্য, নিজের system-এ মেপে বসান।) শিক্ষা: কেউ পুরোটা শেষ হওয়ার অপেক্ষা করে না, **সবাই একসাথে চলে**।

| কী শিখবেন | পেরেছেন যদি |
| --- | --- |
| অডিওর ভিত্তি: sample rate, codec | ফোনের ৮ kHz অডিওতে ভুল কেন বাড়ে, বলেন |
| Streaming speech-to-text | বাংলা, নাম আর সংখ্যায় ভুলের হার আলাদা মাপেন |
| **Turn detection**, barge-in | মানুষ মাঝখানে কথা বললে agent চুপ করে, আর কতটুকু বলেছিল মনে রাখে |
| Text-to-speech | প্রথম শব্দ দ্রুত, সংখ্যা আর টাকার উচ্চারণ ঠিক |
| WebRTC, SIP ও telephony | দুর্বল নেটেও কথা চলে |
| Pipeline বনাম speech-to-speech model | একটিতে নিয়ন্ত্রণ বেশি, অন্যটিতে স্বাভাবিকতা |
| Framework (LiveKit, Pipecat) | একটি দিয়ে চলমান agent |
| সম্মতি, voice cloning-এর নৈতিকতা | AI কথা বলছে, তা জানানো হয়; অনুমতি ছাড়া কারও গলা নয় |

### মাপা

| কী শিখবেন | পেরেছেন যদি |
| --- | --- |
| P50 ও P90 দেরি, অংশ ধরে | কোন অংশ ধীর, এক নজরে দেখান |
| কাজ শেষের হার | "ভালো শোনায়" নয়, "১০০ ফোনে ৮৭টি অর্ডার ঠিক" |
| কঠিন অডিও: হর্ন, আঞ্চলিক টান, ভাঙা নেট | পরীক্ষার ফোনগুলো আসল রাস্তার শব্দসহ |

## এখন বাদ দিন

- নিজে speech model শূন্য থেকে train করা
- শুরুতেই দশ ভাষা। একটি ভাষায়, এক রকম কাজে আগে ভালো করুন।

## তিনটি project

1. **বাংলায় ফোনে অর্ডার নেওয়া agent:** থামানো যায়, না বুঝলে মানুষকে দেয়, P90 দেরি লেখা।
2. **ডাক্তারের সময় নেওয়ার সহকারী:** calendar tool, নাম-সময় আবার বলে মিলিয়ে নেওয়া।
3. **দেরির report:** একই agent, পুরো-শেষ-করে বনাম streaming, প্রতিটি অংশের সময়সহ।

## নিজেকে যাচাই

**১. Voice agent-এ prompt-এর উত্তর ছোট রাখতে বলি কেন?**

::: details উত্তর
মানুষ চোখ দিয়ে লাফিয়ে পড়তে পারেন, কান দিয়ে পারেন না। লম্বা উত্তর মানে মাঝখানে থামানো, আর টাকা নষ্ট।
:::

**২. মানুষ মাঝখানে কথা বললেন। Context-এ কী লেখা থাকবে?**

::: details উত্তর
যতটুকু সত্যিই **শোনানো** হয়েছে ততটুকু, model যা লিখেছিল পুরোটা নয়। নাহলে agent ভাববে এমন কথা বলেছে যা কেউ শোনেনি।
:::

**৩. নাম আর ফোন নম্বর বারবার ভুল। কী করবেন?**

::: details উত্তর
নম্বর আবার বলে মিলিয়ে নিন, সম্ভব হলে keypad-এ চাপতে দিন, আর পরিচিত নামের তালিকা speech model-কে আগে জানিয়ে রাখুন।
:::

## এরপর

[Agent Engineer](/ai-agent-engineer/)-এর tool আর memory জুড়লে voice agent সত্যিকারের কাজ করে।
