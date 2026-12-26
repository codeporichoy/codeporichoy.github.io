# System Design: গল্পে গল্পে শেখা 🏗️

"Twitter বানান।" প্রশ্নটি শুনে মাথা ফাঁকা? স্বাভাবিক। এই বইটি শুরু হয় রিনার এক কেটলির চায়ের দোকান দিয়ে, যেখানে একদিন একটু বেশি ভিড় হলো। তারপর প্রতিটি অধ্যায়ে একটি করে জিনিস ভাঙে, আর আমরা সেটি সারাই। শেষে দেখবেন Twitter-ও সেই দোকানই, শুধু লাইনটি লম্বা।

---

## 📖 আপনার অগ্রগতি

<BookProgress section="/system-design/" />

প্রতিটি অধ্যায়ের শেষে "অধ্যায়টি পড়া শেষ" বোতামে চাপ দিন। ১, ৭ ও ৩০ দিন পরে এখানেই রিভিশনের কথা মনে করিয়ে দেওয়া হবে। হিসাবটি শুধু আপনার এই ব্রাউজারে জমা থাকে।

## 🗺️ সূচিপত্র

৭৬টি অধ্যায়, ১০টি Part। প্রথম নয়টি Part-এর শেষে একটি project ও মিশ্র প্রশ্ন।

| Part | কী শিখবেন | অধ্যায় |
| --- | --- | --- |
| [Part 1: System Design Basics](./intro) | Request-এর পথ, requirement, খামের পেছনে হিসাব, scaling, availability | ১–৭ |
| [Part 2: Network ও API](./tcp-udp) | TCP/UDP, HTTP, REST ও gRPC, idempotency, WebSocket, load balancer, gateway | ৮–১৪ |
| [Part 3: Database](./choosing-database) | SQL/NoSQL, index, transaction, replication, sharding, search | ১৫–২১ |
| [Part 4: Cache ও CDN](./caching) | লেখার চার নিয়ম, LRU/LFU, stampede, CDN | ২২–২৬ |
| [Part 5: Distributed System](./cap-theorem) | CAP, quorum, ঘড়ি, Raft, lock, saga, Bloom filter | ২৭–৩৩ |
| [Part 6: Queue, Event ও Big Data](./message-queues) | Queue, Kafka-র মতো log, CQRS, MapReduce, stream | ৩৪–৩৮ |
| [Part 7: Architecture ও নির্ভরযোগ্যতা](./microservices) | Microservices, circuit breaker, rate limit, alert, security, trade-off | ৩৯–৪৮ |
| [Part 8: Low Level Design](./lld-intro) | SOLID, pattern, thread, আর সাতটি LLD সমস্যা পুরো code-সহ | ৪৯–৫৯ |
| [Part 9: বিখ্যাত Design](./interview-framework) | Short URL, news feed, chat, YouTube, Uber ও আরও চারটি | ৬০–৬৯ |
| [Part 10: কঠিন Design ও Interview](./google-docs) | Google Docs, crawler, payment, AI app, ৩৫টি প্রশ্ন | ৭০–৭৬ |

**কোথা থেকে শুরু করবেন?**

- **একদম নতুন:** [অধ্যায় ১](./intro) থেকে ক্রমে, দিনে একটি করে। আগের কোনো অভিজ্ঞতা ধরে নেওয়া হয়নি, শুধু একটু programming।
- **API লেখেন, কিন্তু ভিড় বাড়লে কী হয় জানেন না:** [Part 3](./choosing-database), তারপর [Part 4](./caching)।
- **App চলে, কিন্তু মাঝে মাঝে সব একসাথে পড়ে:** [Fault tolerance](./fault-tolerance), [Cache-এর বিপদ](./cache-problems), [Alert](./alerting)।
- **দুই সপ্তাহ পরে interview:** [চার ধাপের নিয়ম](./interview-framework), তারপর দিনে একটি design। পুরো [পরিকল্পনা](./interview) শেষ অধ্যায়ে।
- **LLD বা machine coding round:** সোজা [Part 8](./lld-intro)।

## 🧠 প্রতিটি অধ্যায় যেভাবে সাজানো

গল্প → সহজ উপমা → কোডে দেখি → "বলুন তো" → সাধারণ ভুল → পাঁচ লাইনে সারাংশ → যাচাই → হাতে-কলমে → রিভিশন।

**System design-এর বইয়ে code কেন?** কারণ "load balancer চাপ ভাগ করে" পড়ে মনে থাকে না। কিন্তু ৩০ লাইনে একটি load balancer লিখে, একটি server ইচ্ছা করে মেরে, সংখ্যা বদলাতে দেখলে আর ভোলা যায় না। এখানে Raft, Kafka-র মতো log, circuit breaker, CRDT, টাকার খাতা, সবই ছোট করে নিজে বানানো।

আর Part 9-এর প্রতিটি design-এ আগে **নিজে ২০ মিনিট** আঁকুন, তারপর পড়ুন। না এঁকে পড়লে মনে হবে সব বুঝেছেন, কাগজ সামনে এলেই ফাঁকা।

## 💻 কোডগুলো যেভাবে চালাবেন

- **লাগবে শুধু Python 3.14**, কোনো library নয়, কোনো server নয়। Database লাগলে Python-এর ভেতরের SQLite। (বসানো [Python বইয়ের](../python/) শুরুতে। বেশিরভাগ code 3.12-তেও চলে।)
- এক অধ্যায়ের কোডগুলো **ওপর থেকে নিচে** একই ফাইলে (বা একই `python3` জানালায়) চালান। পরেরটি আগেরটির class ব্যবহার করে।
- **"চালাবেন না"** লেখা block শুধু দেখার জন্য, সাধারণত ভুল উদাহরণ।
- যেখানে ঘড়ি বা ভাগ্য লাগে, সেখানে সময় হাতে দেওয়া আর random-এর seed বাঁধা। তাই আপনার ফলও একই আসবে।
- **ছোট code মানে শেখার model।** Production-এ Redis, Kafka, PostgreSQL-ই ব্যবহার করুন। এখন শুধু জানবেন তারা ভেতরে কী করে, আর কখন কথা রাখে না।

ওপরে লেখা সব আউটপুট Python 3.14-এ সত্যিই চালিয়ে নেওয়া।

---

**প্রস্তুত?** [অধ্যায় ১](./intro) দিয়ে শুরু করুন।
