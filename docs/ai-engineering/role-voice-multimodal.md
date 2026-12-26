# Voice ও Multimodal Engineer

> **এক লাইনে:** এমন AI যেটি শোনে, বলে, দেখে আর আঁকে।
>
> **মানাবে যদি:** real-time system, অডিও-ভিডিও আর মানুষের অনুভূতির খুঁটিনাটি ভালো লাগে।
>
> **আগে জানা দরকার:** [সবার ভিত্তি](./roadmap-core), [WebSocket](/backend/websockets)-এর ধারণা

## একদিনের কাজ

রিনার দোকানে ফোন ধরে একটি voice agent। ভোলা কাকা বললেন, "দুই কাপ চা, আর..." একটু ভাবলেন। Agent ভাবল কথা শেষ, বলতে শুরু করল। কাকা বিরক্ত হয়ে ফোন রাখলেন।

লেখা বোঝা ঠিক ছিল, উত্তরও ঠিক। ভুল ছিল **কখন কথা বলবে** তাতে। Voice-এর কঠিন অংশ এটিই।

## দুটি পথ

এই role-এর ভেতরে দুটি আলাদা দিক। প্রথমে একটি বাছুন।

```mermaid
flowchart TB
  C[ভিত্তি] --> V[পথ ক: Voice agent]
  C --> G[পথ খ: ছবি, ভিডিও, multimodal]
  V --> V1[কথা থেকে লেখা] --> V2[পালা বোঝা] --> V3[লেখা থেকে কথা] --> V4[ফোন ও real-time]
  G --> G1[ছবি বোঝা] --> G2[VAE ও diffusion] --> G3[নিয়ন্ত্রণ ও ভিডিও]
```

## পথ ক: Voice agent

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

## পথ খ: ছবি, ভিডিও, multimodal

| কী শিখবেন | পেরেছেন যদি |
| --- | --- |
| CNN, vision transformer | ছবিকে টুকরো করে token বানানো বোঝান |
| Contrastive learning (CLIP) | লেখা দিয়ে ছবি খোঁজার app বানান |
| Multimodal model | চালান, chart আর screenshot থেকে তথ্য, ভুল মেপে |
| Autoencoder, **VAE** | ছবিকে ছোট সংখ্যায় চেপে আবার ফেরান |
| **Diffusion** | ছোট ছবিতে noise যোগ আর সরানো শিখিয়ে নতুন ছবি বানান |
| Autoregressive ছবি ও অডিও | Diffusion-এর সঙ্গে তফাত বলেন |
| নিয়ন্ত্রণ: ControlNet, LoRA, inpainting | "এই ভঙ্গিতেই" ছবি আনেন |
| ভিডিও | কেন এত দামি, আর frame-এর মাঝে মিল রাখা কেন কঠিন |
| Copyright, watermark, deepfake | কী বানাবেন **না**, লিখে রেখেছেন |

## এখন বাদ দিন

- নিজে speech model শূন্য থেকে train করা
- ভিডিও generation দিয়ে শুরু। আগে ছবি।

## তিনটি project

1. **বাংলায় ফোনে অর্ডার নেওয়া agent:** থামানো যায়, না বুঝলে মানুষকে দেয়, P90 দেরি লেখা।
2. **ছবি দিয়ে দোকানের খোঁজ:** লেখা বা ছবি, দুটো দিয়েই।
3. **ছোট diffusion model**, হাতে লেখা সংখ্যার ছবিতে, শূন্য থেকে।

## নিজেকে যাচাই

**১. Voice agent-এ prompt-এর উত্তর ছোট রাখতে বলি কেন?**

::: details উত্তর
মানুষ চোখ দিয়ে লাফিয়ে পড়তে পারেন, কান দিয়ে পারেন না। লম্বা উত্তর মানে মাঝখানে থামানো, আর টাকা নষ্ট।
:::

**২. মানুষ মাঝখানে কথা বললেন। Context-এ কী লেখা থাকবে?**

::: details উত্তর
যতটুকু সত্যিই **শোনানো** হয়েছে ততটুকু, model যা লিখেছিল পুরোটা নয়। নাহলে agent ভাববে এমন কথা বলেছে যা কেউ শোনেনি।
:::

**৩. Diffusion এক লাইনে?**

::: details উত্তর
ছবিতে একটু একটু noise মিশিয়ে, উল্টো পথে সরাতে শেখানো। তারপর শুধু noise দিলে সেটি "পরিষ্কার" করতে করতে নতুন ছবি আসে।
:::

## এরপর

[Agent Engineer](./role-agent-engineer)-এর tool আর memory জুড়লে voice agent সত্যিকারের কাজ করে।
