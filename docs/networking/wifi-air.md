# ৩৮. Wi-Fi-র বাতাস: যন্ত্র বাড়ালাম, গতি কমল

> **এই অধ্যায় শেষে পারবেন:** কেন দশটি access point তিনটির চেয়ে খারাপ হতে পারে তা হিসাব করে দেখাতে, channel আর জোর ঠিকভাবে সাজাতে, আর "দাগ পুরো, তবু ধীর" নালিশে signal, ভিড় আর লুকানো phone আলাদা করে ধরতে।
>
> **আগে জানা দরকার:** [তার, Wi-Fi আর বিদ্যুৎ](./cables) (একটি ঘর, একটি মাইক)

## ঘটনাটি: দশটি যন্ত্র, আগের চেয়ে ধীর

ঈদের আগে রিনা সিদ্ধান্ত নিলেন, Wi-Fi নিয়ে আর একটি নালিশও শুনবেন না। দোকানে তিনটি access point ছিল। তিনি আরও সাতটি কিনলেন। মোট দশ। দুই তলার প্রতিটি কোনায় একটি। বিক্রেতা বললেন, "ফুল কভারেজ আপা, জোর সর্বোচ্চ করে দিয়েছি।" সাথে তিনটি আলাদা Wi-Fi-নাম: অফিস, অতিথি, ক্যামেরা।

চাঁদরাতে দোকান ভরা, কিন্তু অতিথিরা ছবি পাঠাতে পারছেন না। সবার phone-এ দাগ পুরো পাঁচটি। আগে তিনটি যন্ত্রে এর চেয়ে ভালো চলত।

রাফি প্রতিটি যন্ত্রে গিয়ে দেখলেন, সবুজ আলো। প্রতিটিতে গিয়ে গতি মাপলেন, প্রতিটি আলাদা করে ভালো! (রাত দুইটায় মেপেছিলেন, দোকান খালি।)

তুহিন এসে প্রথমে সাতটি যন্ত্রের plug **খুলে ফেললেন**। দশ মিনিট পরে একজন অতিথি বললেন, "বাহ, Wi-Fi ঠিক হয়ে গেছে।"

## সহজ উপমা: দশজন ঘোষক, এক হলঘর

আগে আমরা দেখেছি, Wi-Fi একটি ঘর, যেখানে মাইক একটি, একবারে একজন বলেন। এবার ঘরে দশজন **ঘোষক** রাখুন, প্রত্যেকের হাতে নিজের মাইক, সব speaker একই হলঘরে। একজন বললে বাকিদের চুপ থাকতেই হয়, না হলে কিছু বোঝা যায় না।

তাহলে দশজনে কি দশ গুণ কথা হলো? না, এক গুণই। তার ওপর নিয়ম হলো, প্রত্যেক ঘোষক প্রতি সেকেন্ডে দশবার নিজের নাম বলবেন, "আমি অমুক, আমি এখানে"। তিনজন ঘোষকের তিনটি করে নাম থাকলে তা সহ্য হয়। দশজনের তিনটি করে নাম হলে নাম বলতে বলতেই সময় শেষ।

দশজনকে কাজে লাগানোর উপায় একটিই: **আলাদা ঘর**। Wi-Fi-তে "ঘর" হলো **channel**, আর দেয়াল হলো দূরত্ব আর জোর কমানো।

## কথা বলার আগে কত সময় যায়

::: tip ল্যাব নিয়ে সৎ কথা
আমাদের ল্যাবে বাতাস নেই, তাই এই অধ্যায়ের বেশির ভাগ পরীক্ষা ছোট ছোট Python হিসাব। সংখ্যাগুলো Wi-Fi-র নিয়মের বই থেকে নেওয়া মোটামুটি মান, আর নিয়মগুলো সরল করা। আপনার দোকানের সংখ্যা আলাদা হবে, কিন্তু কে কার চেয়ে বড়, সেটি একই থাকবে।
:::

বাক্সে লেখা ৩০০ Mbps, মাপলে ১৫০। বিক্রেতা মিথ্যা বলেননি, তবে পুরোটাও বলেননি। প্রতিবার কথা বলার আগে-পরে কিছু বাঁধা সময় যায়:

১. বাতাস খালি কি না একটু শোনা, প্রায় ৩৪ মাইক্রোসেকেন্ড (µs)।

২. তারপর একটি **এলোমেলো** ছোট অপেক্ষা, যাতে দুজন একসাথে শুরু না করেন।

৩. গলা খাঁকারি (preamble): শ্রোতা সুর মিলিয়ে নেন। এটি যায় ধীরে, যাতে সবাই বোঝেন।

৪. আসল কথা।

৫. শ্রোতার "পেয়েছি" (ACK)। Wi-Fi-তে প্রতিটি কথার উত্তর লাগে, কারণ কথা হারানো এখানে নিত্যদিনের ব্যাপার।

```python [talk.py]
LISTEN, WAIT, PREAMBLE, PAUSE, ACK = 34, 67, 40, 16, 28  # microseconds


def real_speed(rate, size=1500, together=1):
    bits = size * 8 * together
    time = LISTEN + WAIT + PREAMBLE + bits / rate + PAUSE + ACK
    return bits / time, (bits / rate) / time


for title, rate, size, together in [
    ("one packet at a time, 300 Mbps", 300, 1500, 1),
    ("one packet at a time, 1200 Mbps", 1200, 1500, 1),
    ("40 packets in one breath, 300 Mbps", 300, 1500, 40),
    ("a word of a phone call, 300 Mbps", 300, 200, 1),
]:
    speed, useful = real_speed(rate, size, together)
    print(f"{title:36} {speed:5.0f} Mbps   useful time {useful:.0%}")
```

```bash
python3 talk.py
```

```text [আউটপুট]
one packet at a time, 300 Mbps          53 Mbps   useful time 18%
one packet at a time, 1200 Mbps         62 Mbps   useful time 5%
40 packets in one breath, 300 Mbps     269 Mbps   useful time 90%
a word of a phone call, 300 Mbps         8 Mbps   useful time 3%
```

তিনটি শিক্ষা। প্রথম দুই লাইনে গতি **চার গুণ** বাড়িয়ে লাভ হলো সামান্য, কারণ সময় তো খাচ্ছে অপেক্ষা। তৃতীয় লাইনে এক নিঃশ্বাসে চল্লিশটি packet পাঠালে (**aggregation**, আজকের সব Wi-Fi করে) কথার ভাগ অনেক বাড়ে। আর শেষ লাইনে ফোনের কথার ছোট packet: দশ ভাগের নয় ভাগের বেশি সময় যায় আনুষ্ঠানিকতায়। তাই দশজনের video call দশজনের download-এর চেয়ে বাতাসকে বেশি কাবু করতে পারে।

## ভিড় বাড়লে ধাক্কা বাড়ে

তারের switch-এ দুজন একসাথে কথা বললে ধাক্কা লাগে না। বাতাসে লাগে, আর যিনি বলছেন তিনি টেরও পান না, কারণ নিজের চিৎকারে অন্যেরটি শোনা যায় না। "পেয়েছি" না এলে তবেই বোঝেন।

তাই সবাই ০ থেকে ১৫-র মধ্যে একটি সংখ্যা মনে মনে ধরেন, আর বাতাস খালি থাকলে গুনতে থাকেন। যাঁর আগে শেষ, তিনি বলেন। দুজনের একই সংখ্যা পড়লে ধাক্কা। তখন দুজনেই পরেরবার দ্বিগুণ বড় ঘর থেকে সংখ্যা ধরেন (০ থেকে ৩১, তারপর ৬৩…)। খেলাটি চালাই:

```python [crowd.py]
import random


def evening(phones, talks=20000):
    random.seed(1)
    window = [16] * phones
    wait = [random.randrange(16) for _ in range(phones)]
    good = crash = 0
    while good + crash < talks:
        step = min(wait)
        wait = [left - step for left in wait]
        speakers = [i for i, left in enumerate(wait) if left == 0]
        if len(speakers) == 1:
            good += 1
            window[speakers[0]] = 16
        else:
            crash += 1
            for i in speakers:
                window[i] = min(window[i] * 2, 1024)
        for i in speakers:
            wait[i] = 1 + random.randrange(window[i])
    return crash / (good + crash)


for phones in (1, 5, 10, 25, 50):
    print(f"{phones:3} phones that always want to talk: {evening(phones):.0%} of the talks crash")
```

```bash
python3 crowd.py
```

```text [আউটপুট]
  1 phones that always want to talk: 0% of the talks crash
  5 phones that always want to talk: 15% of the talks crash
 10 phones that always want to talk: 22% of the talks crash
 25 phones that always want to talk: 31% of the talks crash
 50 phones that always want to talk: 38% of the talks crash
```

পঞ্চাশজন একটানা কথা বলতে চাইলে তিন ভাগের এক ভাগের বেশি চেষ্টা নষ্ট। (বাস্তবে সবাই একটানা চান না, তাই ক্ষতি কম।) **গতি কমে শুধু ভাগাভাগিতে নয়, ধাক্কাধাক্কিতেও।** Wi-Fi 6 এখানেই সাহায্য করে: access point নিজেই বলে দেয় কে কখন বলবেন, ভাগ্যের খেলা কমে।

## দশ ঘোষকের হিসাব

এবার চাঁদরাত। প্রতিটি access point প্রতিটি নামের জন্য সেকেন্ডে প্রায় দশবার একটি ঘোষণা পাঠায়, **beacon**। আর সেটি যায় **সবচেয়ে ধীর** গতিতে, যাতে পুরোনো আর দূরের যন্ত্রও শুনতে পায়। ২.৪ GHz-এ বাক্স থেকে সেটি ১ Mbps!

```python [beacons.py]
def share_of_air(points, names, slowest):
    preamble = 192 if slowest == 1 else 20
    one = 100 + preamble + 300 * 8 / slowest  # a beacon is about 300 bytes
    return points * names * one / 102_400  # every name, every 102.4 milliseconds


for points, names in [(1, 1), (3, 3), (10, 3)]:
    for slowest in (1, 6, 24):
        print(f"{points:2} access points, {names} names, slowest speed {slowest:2} Mbps: {share_of_air(points, names, slowest):4.0%} of the air")
```

```bash
python3 beacons.py
```

```text [আউটপুট]
 1 access points, 1 names, slowest speed  1 Mbps:   3% of the air
 1 access points, 1 names, slowest speed  6 Mbps:   1% of the air
 1 access points, 1 names, slowest speed 24 Mbps:   0% of the air
 3 access points, 3 names, slowest speed  1 Mbps:  24% of the air
 3 access points, 3 names, slowest speed  6 Mbps:   5% of the air
 3 access points, 3 names, slowest speed 24 Mbps:   2% of the air
10 access points, 3 names, slowest speed  1 Mbps:  79% of the air
10 access points, 3 names, slowest speed  6 Mbps:  15% of the air
10 access points, 3 names, slowest speed 24 Mbps:   6% of the air
```

দশ যন্ত্র, তিন নাম, ১ Mbps: একজন অতিথিও আসার আগে বাতাসের চার ভাগের তিন ভাগ শেষ, শুধু "আমি এখানে" বলতে বলতে। (সবাই একই channel-এ, একে অপরকে শুনতে পাচ্ছে ধরে।) আগের তিনটিতেও ক্ষতি ছিল, কিন্তু সহনীয়।

আর ধীর গতিটি ১ থেকে ২৪-এ তুললে সেই একই ত্রিশটি ঘোষণার খরচ নেমে আসে কয়েক শতাংশে। এক setting, কোনো নতুন যন্ত্র নয়। Access point-এ খুঁজুন **minimum rate** বা **basic rate** (১২ বা ২৪ দিন, খুব পুরোনো যন্ত্র না থাকলে)। আর নাম রাখুন দুটি, বড়জোর তিনটি।

## আলাদা ঘর: channel সাজানো

তুহিন যন্ত্রগুলোকে দোকানের নকশায় বসালেন। দুটি যন্ত্র ১৫ মিটারের মধ্যে হলে একে অপরকে শুনতে পায়, তাই এক channel-এ থাকলে পালা করতে হয়। প্রশ্ন: একই মুহূর্তে মোট কয়জনের কথা চলতে পারে?

```python [floor.py]
from math import dist

SPOTS = [(0, 0), (8, 0), (16, 0), (24, 0), (32, 0), (0, 10), (8, 10), (16, 10), (24, 10), (32, 10)]


def plan(spots, channels, reach):
    """Give every access point, one by one, the channel its neighbours use least."""
    chosen = []
    for spot in spots:
        near = [channel for other, channel in zip(spots, chosen) if dist(spot, other) < reach]
        chosen.append(min(channels, key=near.count))
    return chosen


def at_once(spots, chosen, reach):
    total = 0
    for spot, channel in zip(spots, chosen):
        rivals = sum(1 for other, c in zip(spots, chosen) if c == channel and dist(spot, other) < reach)
        total += 1 / rivals  # rivals counts the point itself too
    return total


three = [SPOTS[0], SPOTS[7], SPOTS[4]]
for title, spots, channels, reach in [
    ("3 points, channels 1 6 11, loud", three, [1, 6, 11], 40),
    ("10 points, all on 6, loud", SPOTS, [6], 40),
    ("10 points, channels 1 6 11, loud", SPOTS, [1, 6, 11], 40),
    ("10 points, channels 1 6 11, quiet", SPOTS, [1, 6, 11], 15),
    ("10 points, 5 GHz, 8 channels, quiet", SPOTS, [36, 40, 44, 48, 149, 153, 157, 161], 15),
]:
    chosen = plan(spots, channels, reach)
    print(f"{title:36} talks at once: {at_once(spots, chosen, reach):4.1f}")
```

```bash
python3 floor.py
```

```text [আউটপুট]
3 points, channels 1 6 11, loud      talks at once:  3.0
10 points, all on 6, loud            talks at once:  1.0
10 points, channels 1 6 11, loud     talks at once:  3.0
10 points, channels 1 6 11, quiet    talks at once:  8.0
10 points, 5 GHz, 8 channels, quiet  talks at once: 10.0
```

পাঁচটি সারি মিলিয়ে পড়ুন:

- **তিনটি যন্ত্র, তিন channel**: একসাথে তিনটি কথা।
- **দশটি যন্ত্র, সব ৬ নম্বরে, জোর সর্বোচ্চ**: একসাথে **একটি**। সাতটি বাড়তি যন্ত্র কিছুই দেয়নি, উল্টো ঘোষণার খরচ বাড়িয়েছে। এটিই চাঁদরাত।
- **দশটি, তিন channel-এ, তবু জোরালো**: তিনটি। ঠিক আগের তিন যন্ত্রের সমান!
- **দশটি, জোর কমিয়ে**: এবার দূরের দুজন একই channel-এ একসাথে বলতে পারে, সংখ্যা বাড়ে।
- **৫ GHz-এ, জোর কমিয়ে**: channel-এর অভাব নেই, প্রায় সবাই নিজের ঘরে।

উল্টো শোনায়, তবু সত্যি: **বেশি যন্ত্র থাকলে প্রতিটির জোর কমাতে হয়।** জোর কমলে "ঘর" ছোট হয়, আর ছোট ঘর মানে বেশি ঘর। বিক্রেতার "সর্বোচ্চ জোর" ছিল আসল ভুল।

### চওড়া রাস্তা, কম রাস্তা

৫ GHz-এ আরেকটি লোভ আছে: **channel width**। ২০ MHz-এর বদলে ৮০ MHz নিলে একজনের গতি চার গুণের কাছে। কিন্তু রাস্তা চওড়া করলে রাস্তার **সংখ্যা** কমে:

| চওড়া | কয়টি আলাদা channel (মোটামুটি, দেশভেদে) | কার জন্য |
|---|---|---|
| ২০ MHz | ২০ থেকে ২৫ | অনেক access point, অনেক মানুষ |
| ৪০ MHz | ১০ থেকে ১২ | মাঝারি অফিস |
| ৮০ MHz | ৫ বা ৬ | বাসা, একটি-দুটি যন্ত্র |
| ১৬০ MHz | ২ | একজনের পরীক্ষা, দোকানে নয় |

এই channel-গুলোর কিছু আবার radar-এর সাথে ভাগ করা (**DFS**)। Access point radar-এর শব্দ পেলে আইনমতো সঙ্গে সঙ্গে channel ছেড়ে দেয়। বিমানবন্দর বা আবহাওয়া radar-এর কাছে "হঠাৎ সবার Wi-Fi এক মিনিটের জন্য যায়" নালিশের কারণ প্রায়ই এটি।

## দাগ নয়, সংখ্যা: dBm

পাঁচটি দাগ মানে কী, তা প্রতিটি phone কোম্পানি নিজের মতো ঠিক করে। সংখ্যাটি দেখুন, **dBm**। মান সব সময় ঋণাত্মক, আর শূন্যের যত কাছে তত জোরালো। প্রতি ৩ কমলে শক্তি **অর্ধেক**, প্রতি ১০ কমলে দশ ভাগের এক ভাগ:

```bash
python3 - <<'CODE'
for dbm, what in [(20, "leaves the access point"), (-40, "same table"), (-67, "good enough for a call"), (-80, "it hangs on, slowly"), (-95, "the noise of the room")]:
    print(f"{dbm:4} dBm = {10 ** (dbm / 10):.10f} mW   {what}")
CODE
```

```text [আউটপুট]
  20 dBm = 100.0000000000 mW   leaves the access point
 -40 dBm = 0.0001000000 mW   same table
 -67 dBm = 0.0000001995 mW   good enough for a call
 -80 dBm = 0.0000000100 mW   it hangs on, slowly
 -95 dBm = 0.0000000003 mW   the noise of the room
```

যন্ত্র থেকে বের হয় ১০০ মিলিওয়াট, ভালো কথাবার্তার জন্য পৌঁছানো দরকার তার পঞ্চাশ কোটি ভাগের এক ভাগের মতো। কান কত তীক্ষ্ণ ভাবুন! আর শেষ লাইনটি জরুরি: ঘরের নিজের শব্দ (**noise**)। আসল মাপ হলো দুটির ফারাক, **SNR**। `-67` শুনতে ভালো, কিন্তু পাশে microwave চুলা চললে শব্দ `-75`-এ উঠতে পারে, তখন ফারাক মাত্র ৮, আর গতি একেবারে তলানিতে। দাগ তবু পুরো।

একটি পাতলা দেয়ালে যায় মোটামুটি ৩ থেকে ৫ dB, ইটের দেয়ালে ৮ থেকে ১২, ঢালাই ছাদে ১৫ থেকে ২৫ বা আরও বেশি। তাই এক তলার যন্ত্র দিয়ে আরেক তলা চালানো প্রায় সব সময় খারাপ বুদ্ধি।

নিজের laptop-এ তিনটি কমান্ড (card-এর নাম `wlan0` না হলে `iw dev` দেখে বসান):

```bash [নিজের কম্পিউটারে]
nmcli -f IN-USE,SSID,CHAN,SIGNAL dev wifi list    # who is around, and on which channel
iw dev wlan0 link                                 # my own signal and speed
iw dev wlan0 survey dump | grep -A 5 "in use"     # how busy is my channel
```

প্রথমটিতে গুনুন আপনার channel-এ কয়জন। দ্বিতীয়টিতে `signal:`-এর পাশে dBm। তৃতীয়টিতে `channel active time` আর `channel busy time`। দ্বিতীয়টিকে প্রথমটি দিয়ে ভাগ করলে পাবেন বাতাস কত ভাগ সময় ব্যস্ত (সব card এই সংখ্যা দেয় না)। রাত দুইটায় নয়, **ভিড়ের সময়** মাপুন।

## লুকানো phone

একটি শেষ রোগ। Access point দোকানের মাঝখানে। করিম এক প্রান্তে, মামা অন্য প্রান্তে। দুজনেই access point-কে শোনেন, কিন্তু **একে অপরকে শোনেন না**। "বাতাস খালি?" করিম শুনলেন, খালি। মামাও শুনলেন, খালি। দুজনে একসাথে শুরু করলেন, আর মাঝখানে access point পেল জগাখিচুড়ি। নাম **hidden node**।

ওষুধ: বড় কথা বলার আগে ছোট করে অনুমতি চাওয়া। "আমি একটু বলব?" (**RTS**), access point সবাইকে শুনিয়ে বলে, "করিম বলুন" (**CTS**)। মামা করিমকে শোনেননি, কিন্তু access point-কে শুনেছেন। এবার ধাক্কা লাগলেও লাগে ছোট প্রশ্নটিতে।

```python [hidden.py]
import random

LONG, ASK = 60, 4  # how long a talk takes, and how long the short question takes


def shop(hear_each_other, ask_first, ticks=300_000):
    random.seed(7)
    wait, left, broken, window = [3, 9], [0, 0], [False, False], [16, 16]
    good = 0
    for _ in range(ticks):
        quiet = []
        for me in (0, 1):
            other = 1 - me
            asked = ask_first and left[other] and left[other] <= LONG - ASK and not broken[other]
            quiet.append(not (left[other] and hear_each_other) and not asked)
        for me in (0, 1):
            if left[me] == 0 and quiet[me]:
                wait[me] -= 1
                if wait[me] <= 0:
                    left[me], broken[me] = LONG, False
        if left[0] and left[1]:
            broken = [True, True]
        for me in (0, 1):
            if left[me]:
                left[me] -= 1
                gave_up = ask_first and broken[me] and left[me] <= LONG - ASK
                if left[me] == 0 or gave_up:
                    good += not broken[me]
                    window[me] = min(window[me] * 2, 1024) if broken[me] else 16
                    left[me], wait[me] = 0, 1 + random.randrange(window[me])
    return good * LONG / ticks


print(f"they hear each other          : {shop(True, False):.0%} of the air is useful")
print(f"hidden from each other        : {shop(False, False):.0%}")
print(f"hidden, but they ask first    : {shop(False, True):.0%}")
```

```bash
python3 hidden.py
```

```text [আউটপুট]
they hear each other          : 88% of the air is useful
hidden from each other        : 67%
hidden, but they ask first    : 87%
```

মাত্র দুজন মানুষ, তবু লুকানো থাকলে বড় একটি ভাগ নষ্ট। অনুমতি চাইলে বেশির ভাগটাই ফেরে, যদিও প্রশ্ন করার নিজেরও খরচ আছে। তাই সব সময় চালু রাখা হয় না। বেশির ভাগ access point-এ `RTS threshold` নামে একটি setting থাকে। দোকানের নকশায় সবচেয়ে ভালো ওষুধ অবশ্য অন্য: লম্বা ঘরে একটির বদলে দুটি যন্ত্র, আলাদা channel-এ।

## রহস্যের সমাধান

তুহিনের কাগজে শেষ পর্যন্ত যা দাঁড়াল:

১. দশটির মধ্যে **ছয়টি** রাখলেন, তিনটি নিচে, তিনটি ওপরে। বাকি চারটি আলমারিতে।

২. ২.৪ GHz চালু শুধু দুটিতে, channel ১ আর ১১, পুরোনো যন্ত্রের জন্য। বাকি চারটিতে শুধু ৫ GHz।

৩. ৫ GHz-এ ছয়টি আলাদা channel, চওড়া ৪০ নয়, ২০ MHz।

৪. জোর সর্বোচ্চ থেকে মাঝারিতে।

৫. সবচেয়ে ধীর গতি ১ থেকে ২৪ Mbps।

৬. তিনটি নামের বদলে দুটি। ক্যামেরাগুলো তারে।

পরের শুক্রবার রাত নয়টায়, ভরা দোকানে, মাপলেন। এবার ভালো।

## বলুন তো, কী হয়েছে?

১. প্রতিদিন দুপুর একটায় রান্নাঘরের পাশের tablet-এর Wi-Fi দশ মিনিট খারাপ। বাকি সময় চমৎকার।

::: details উত্তর
দুপুরের খাবার গরম হচ্ছে। Microwave চুলা ২.৪ GHz-এ শব্দ ছড়ায়। প্রমাণ: ওই সময় signal একই থাকবে, কিন্তু noise বাড়বে আর গতি পড়বে। সমাধান: tablet-কে ৫ GHz-এ নেওয়া।
:::

২. গতি মাপার app বলছে ৪০০ Mbps, দোকান খালি, কিন্তু শুক্রবার রাতে সবাই নালিশ করেন। App কি ভুল?

::: details উত্তর
না, app একজনের গতি মেপেছে, খালি বাতাসে। শুক্রবারের প্রশ্ন আলাদা: *ভিড়ে* প্রত্যেকে কত সময় পান। ওই সময় channel-এর busy ভাগ আর একই channel-এর প্রতিবেশী গুনুন।
:::

## সাধারণ ভুল

১. **নালিশ এলেই আরেকটি access point কেনা।** আগে গুনুন এখনকারগুলো একে অপরকে শুনছে কি না। শুনলে নতুনটি সাহায্য নয়, ভিড়।

২. **জোর সর্বোচ্চ করা।** Access point চিৎকার করলে phone শোনে, কিন্তু phone-এর গলা access point শোনে না। আর প্রতিবেশী সব যন্ত্রকে চুপ করিয়ে রাখে।

৩. **"Auto channel"-কে অন্ধ বিশ্বাস।** অনেক যন্ত্র শুধু চালু হওয়ার মুহূর্তে দেখে। দশটি একসাথে চালু হলে সবাই একই "খালি" channel বেছে নিতে পারে।

## পাঁচ লাইনে সারাংশ

- এক channel মানে এক মাইক, যন্ত্র যতই হোক। আলাদা channel আর কম জোরই "আলাদা ঘর"।
- লেখা গতির বড় একটি ভাগ যায় শোনা, অপেক্ষা আর "পেয়েছি"-তে। ছোট packet সবচেয়ে অপচয়ী।
- প্রতিটি নাম, প্রতিটি যন্ত্র অনবরত beacon পাঠায়। নাম কমান, সবচেয়ে ধীর গতি তুলুন।
- দাগ নয়, dBm দেখুন, আর তার সাথে ঘরের noise।
- খালি দোকানে মাপা গতি ভরা দোকানের উত্তর নয়।

## নিজেকে যাচাই করুন

১. দুটি access point, পাশাপাশি, একটি channel ৬-এ, আরেকটি ৮-এ। দুটিকেই ৬-এ আনলে ভালো হবে, না খারাপ?

::: details উত্তর
সাধারণত ভালো! ৬ আর ৮ একে অপরের ওপর আংশিক চড়ে থাকে, তাই একে অপরের কথা বোঝে না, শুধু শব্দ শোনে আর ধাক্কা খায়। একই channel-এ থাকলে অন্তত পালা করতে পারে। সবচেয়ে ভালো অবশ্য ১ আর ১১।
:::

২. `floor.py`-তে "১০টি, তিন channel, জোরালো" কেন ঠিক তিনটি যন্ত্রের সমান দাঁড়াল?

::: details উত্তর
সবাই সবাইকে শোনে, তাই এক channel-এ একজনই বলতে পারেন। Channel তিনটি, তাই একসাথে তিনটি কথা, যন্ত্র দশটি হোক বা একশটি। বাড়তি যন্ত্র তখনই কাজে লাগে, যখন একই channel-এর দুটি যন্ত্র একে অপরকে **শোনে না**।
:::

## হাতে-কলমে

`beacons.py` আর `floor.py` জোড়া দিন: একটি নকশার জন্য "একসাথে কয়টি কথা" থেকে beacon-এর খরচ বাদ দিয়ে আসল সংখ্যা বের করুন, আর যন্ত্র ৩, ৬ আর ১০ হলে কী হয় তুলনা করুন, ২.৪ GHz-এ, জোর বেশি রেখে, তিনটি নাম আর ১ Mbps-এ।

::: details সমাধান
```python [worth.py]
def beacon_share(points, names, slowest):
    return points * names * (100 + (192 if slowest == 1 else 20) + 2400 / slowest) / 102_400


CHANNELS = 3  # 1, 6 and 11, and everybody hears everybody
for slowest in (1, 24):
    for points in (3, 6, 10):
        per_channel = points / CHANNELS
        left = max(0, 1 - beacon_share(per_channel, 3, slowest))
        print(f"slowest {slowest:2} Mbps, {points:2} points: {min(points, CHANNELS) * left:.2f} talks at once")
```

```bash
python3 worth.py
```

```text [আউটপুট]
slowest  1 Mbps,  3 points: 2.76 talks at once
slowest  1 Mbps,  6 points: 2.53 talks at once
slowest  1 Mbps, 10 points: 2.21 talks at once
slowest 24 Mbps,  3 points: 2.98 talks at once
slowest 24 Mbps,  6 points: 2.96 talks at once
slowest 24 Mbps, 10 points: 2.94 talks at once
```

ধীর গতি ১ থাকলে যন্ত্র যত বাড়ে, দোকান তত খারাপ হয়! ২৪ করলে ক্ষতি প্রায় নেই, তবে লাভও নেই। লাভ পেতে হলে জোর কমাতে হবে বা ৫ GHz-এ যেতে হবে।
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- দশটি যন্ত্র কেন তিনটির চেয়ে খারাপ হতে পারে? দুটি কারণ বলুন।
- জোর কমালে মোট গতি কেন বাড়তে পারে?
- -৬০ আর -৭০ dBm-এর মধ্যে শক্তির তফাত কত গুণ?
- Hidden node কাকে বলে, RTS/CTS কী করে?

---

**পরের অধ্যায়:** [Wi-Fi-তে হাঁটা: সিঁড়িতে কল কেটে যায়](./wifi-roaming)
