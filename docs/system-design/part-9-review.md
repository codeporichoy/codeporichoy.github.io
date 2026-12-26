# 🛠 Part 9: Project ও Revision

নয়টি বিখ্যাত design পড়লেন। এবার এমন একটি, যেটি এই বইয়ে নেই। তিনটি অধ্যায়ের টুকরো জুড়তে হবে।

## Project: ২৪ ঘণ্টার Story

> "Instagram-এর Story বানান। মানুষ ছবি বা ছোট ভিডিও দেন, ২৪ ঘণ্টা পরে উধাও। ওপরে গোল গোল মুখ, যাঁর নতুন story আছে তাঁর চারপাশে রঙিন দাগ। লেখক দেখতে পান কে কে দেখেছেন।"

### ধাপ ১: ২০ মিনিট, কাগজে

[চার ধাপ](./interview-framework) ধরে আঁকুন। সমাধান না দেখে তিনটি প্রশ্নের উত্তর লিখুন:

1. কঠিন জায়গা কোনটি?
2. Push, না pull?
3. "২৪ ঘণ্টা পরে উধাও" কে করে?

::: details আমার উত্তর
**মাপ:** ধরলাম ১ কোটি দৈনিক মানুষ, দিনে ৩০ লাখ story, প্রত্যেকে দিনে ৫ বার খোলেন, একেকবারে ৩০ জনের দাগ দেখেন।

**১. কঠিন জায়গা:** ওপরের গোল মুখের সারি। প্রতিবার খুললে ৩০০ জন follow করা মানুষের কার নতুন story আছে, আর আমি কোনটি দেখেছি। ছবি রাখা চেনা কাজ ([blob + CDN](./video-streaming))।

**২.** Story বদলায় ধীরে, আর প্রতি লেখকের জন্য দরকার মাত্র একটি তথ্য: **শেষ story কখন**। ৩০০টি ছোট key একবারে আনা (`MGET`) সস্তা। তাই pull। Feed-এর মতো কোটি তালিকা বানানো লাগে না।

**৩.** কেউ না। পড়ার সময় `expires_at > now` দেখা (lazy), Redis-এ TTL, আর blob storage-এর lifecycle নিয়ম রাতে ফাইল মোছে।
:::

### ধাপ ২: হৃৎপিণ্ডটুকু চালান

```python
import bisect
from collections import defaultdict

DAY = 24

class Stories:
    def __init__(self):
        self.by_author = defaultdict(list)
        self.seen = defaultdict(int)
        self.viewers = defaultdict(set)
        self.number = 0

    def post(self, author, now, media):
        self.number += 1
        self.by_author[author].append((now, self.number, media))
        return self.number

    def alive(self, author, now):
        rows = self.by_author[author]
        return rows[bisect.bisect_right(rows, now - DAY, key=lambda r: r[0]):]

    def bar(self, reader, following, now):
        row = []
        for author in following:
            stories = self.alive(author, now)
            if stories:
                fresh = stories[-1][1] > self.seen[reader, author]
                row.append((not fresh, -stories[-1][0], author, "new" if fresh else "seen"))
        return [(author, mark) for _, _, author, mark in sorted(row)]

    def view(self, reader, author, now):
        shown = []
        for _, number, media in self.alive(author, now):
            shown.append(media)
            self.viewers[number].add(reader)
            self.seen[reader, author] = number
        return shown

s = Stories()
first = s.post("rina", 0, "tea.jpg")
s.post("rina", 10, "samosa.mp4")
s.post("bhola", 5, "moon.jpg")
friends = ["rina", "bhola", "karim"]

print("hour 11:", s.bar("mitu", friends, 11))
print("mitu watches:", s.view("mitu", "rina", 11))
print("hour 12:", s.bar("mitu", friends, 12))
print("hour 26:", s.bar("mitu", friends, 26), s.view("mitu", "rina", 26))
print("hour 40:", s.bar("mitu", friends, 40))
print("who saw the first one:", s.viewers[first])
```

```text [আউটপুট]
hour 11: [('rina', 'new'), ('bhola', 'new')]
mitu watches: ['tea.jpg', 'samosa.mp4']
hour 12: [('bhola', 'new'), ('rina', 'seen')]
hour 26: [('bhola', 'new'), ('rina', 'seen')] ['samosa.mp4']
hour 40: []
who saw the first one: {'mitu'}
```

- প্রতি (পাঠক, লেখক) জোড়ায় **একটি সংখ্যা**: "এই পর্যন্ত দেখেছি"। [Chat-এর](./chat) `delivered`-এর যমজ।
- কেউ কিছু মোছেনি, তবু ৪০ ঘণ্টায় সব উধাও।
- "কে কে দেখেছেন" তালিকাটি বড় তারকার জন্য কোটি নাম। সেখানে সংখ্যাটি [HyperLogLog](./probabilistic), আর নাম শুধু প্রথম কয়েকজনের।

### ধাপ ৩: ভাঙুন

প্রতিটির উত্তর এক বাক্যে লিখুন:

1. এক তারকার story, ৫০ লাখ মানুষ এক মিনিটে খুলছেন।
2. `seen` রাখা Redis মরে গেল।
3. CDN-এ ছবি এক বছর cache করা, আর story ২৪ ঘণ্টায় মরার কথা।

::: details আমার উত্তর
1. ছবি CDN সামলায়। `alive(তারকা)` একটি [hot key](./cache-problems), app server-এর নিজের RAM-এ ৫ সেকেন্ড রাখুন।
2. সবাই আবার রঙিন দাগ দেখবেন। বিরক্তিকর, ক্ষতি নয়। তাই replica যথেষ্ট, কঠোর কিছু লাগে না।
3. CDN-এর cache মেয়াদ ২৪ ঘণ্টার কম রাখুন, আর link-ও signed, মেয়াদসহ। Link জানলেও পরদিন খুলবে না।
:::

## মিশ্র প্রশ্ন

**১. Short URL-এ hash না নিয়ে counter নিলে কোন দুটি নতুন সমস্যা, আর কী ওষুধ?**

::: details উত্তর
সবাই এক counter-এ লাইন দেয় (বান্ডিল নিন), আর পরের code আন্দাজ করা যায় (scramble)।
:::

**২. News feed আর chat দুটোতেই "একজন লিখল, অনেকে পায়"। Chat-এ pull করি না কেন?**

::: details উত্তর
দল সাধারণত ছোট, আর বার্তা চাই সঙ্গে সঙ্গে। লাখ সদস্যের channel হলে chat-ও feed-এর মতো হয়ে যায়।
:::

**৩. Snowflake id আর chat-এর ক্রম নম্বর, দুটো কেন লাগে?**

::: details উত্তর
Snowflake অনন্য, কিন্তু ফাঁক ধরা যায় না, আর দুই server-এ মোটামুটি সাজানো। Conversation-এর ১, ২, ৩ নিখুঁত, আর ৮-এর পরে ১১ এলে ফোন বোঝে মাঝে দুটি হারিয়েছে।
:::

**৪. কোন design-গুলোতে "হারালে ক্ষতি নেই" ডেটা ছিল?**

::: details উত্তর
চালকের জায়গা, presence, feed-এর তালিকা, `seen`। প্রতিটি আবার বানানো যায় বা কয়েক সেকেন্ডে নতুন আসে। এগুলো RAM-এ রাখতে পারাই বিপুল সাশ্রয়।
:::

**৫. (Part 4 থেকে) Video segment-এর cache মেয়াদ এক বছর, `.m3u8` তালিকার কয়েক সেকেন্ড (live-এ)। কেন আলাদা?**

::: details উত্তর
Segment একবার লেখা হলে বদলায় না, নামেই তার পরিচয়। তালিকায় প্রতি কয়েক সেকেন্ডে নতুন টুকরো যোগ হয়।
:::

**৬. (Part 8 থেকে) সিনেমার seat আর bike-এর চালক, একই সমস্যা কোথায়?**

::: details উত্তর
একটি জিনিস, দুজনের দাবি, আর অল্প সময়ের জন্য ধরে রাখা। দুটোতেই শেষ কথা database-এর শর্ত বা unique নিয়ম, আর মেয়াদ ফুরালে ছেড়ে দেওয়া।
:::

## রিভিশন

- [ ] চার ধাপ আর মিনিট মুখস্থ
- [ ] প্রতিটি design-এর কঠিন জায়গা এক বাক্যে বলতে পারি
- [ ] Push/pull/hybrid খরচ গুনে বোঝাতে পারি
- [ ] Geohash আর সীমানার ফাঁদ আঁকতে পারি
- [ ] "হারালে ক্ষতি নেই" আর "হারানো চলবে না" আলাদা করতে পারি

এবার যেখানে ভুলের দাম বেশি: [Part 10: কঠিন Design ও Interview](./google-docs)।
