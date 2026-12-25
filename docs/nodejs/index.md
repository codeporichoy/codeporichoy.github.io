# Node.js: গল্পে গল্পে শেখা 🟩

রাত তিনটায় server পড়ে গেছে, আর log-এ শুধু `undefined`। এই বইটি সেই রাতের জন্য, আর যেন সেই রাত না আসে তার জন্যও। রিনার চায়ের দোকান দিয়ে শুরু করে শেষে বানাবেন টাকা, stock আর payment-সহ একটি পূর্ণ backend।

---

## 📖 আপনার অগ্রগতি

<BookProgress section="/nodejs/" />

প্রতিটি অধ্যায়ের শেষে "অধ্যায়টি পড়া শেষ" বোতামে চাপ দিন। ১, ৭ ও ৩০ দিন পরে এখানেই রিভিশনের কথা মনে করিয়ে দেওয়া হবে। হিসাবটি শুধু আপনার এই ব্রাউজারে জমা থাকে।

## 🗺️ সূচিপত্র

৬৪টি অধ্যায়, ১০টি Part। প্রথম নয়টি Part-এর শেষে একটি project ও মিশ্র প্রশ্ন, শেষ Part পুরোটাই project ও interview।

| Part | কী শিখবেন | অধ্যায় |
| --- | --- | --- |
| [Part 1: Node.js Basics](./prerequisites) | Install, JavaScript ঝালাই, module, npm, `.env`, Node ভেতরে | ১–৭ |
| [Part 2: ভেতরের হাতিয়ার](./file-system) | ফাইল, event, buffer, stream, HTTP, `fetch` | ৮–১৪ |
| [Part 3: Async গভীরে](./async-programming) | Promise, event loop, সীমা ও বাতিল, ভুল সামলানো, debug | ১৫–১৯ |
| [Part 4: Express ও REST API](./express) | Middleware, validation, pagination, upload, docs, Fastify | ২০–২৭ |
| [Part 5: Database](./database) | SQL, PostgreSQL, transaction, ORM, MongoDB, Redis | ২৮–৩৩ |
| [Part 6: Login ও Security](./auth) | Session, JWT, অনুমতি, OAuth, আক্রমণ ও ওষুধ | ৩৪–৩৯ |
| [Part 7: Test ও কাঠামো](./testing-quality) | `node:test`, API test, TypeScript, code সাজানো | ৪০–৪৩ |
| [Part 8: Real-time ও Service](./realtime-communication) | SSE, WebSocket, queue, GraphQL, gRPC, NestJS, microservice | ৪৪–৫১ |
| [Part 9: Production](./logging-monitoring) | Log, গতি, worker, Docker, CI/CD, cloud, system design | ৫২–৫৯ |
| [Part 10: Project ও Interview](./project-url-shortener) | চারটি project, ৩৫টি প্রশ্ন | ৬০–৬৪ |

**কোথা থেকে শুরু করবেন?**

- **একদম নতুন:** [অধ্যায় ১](./prerequisites) থেকে ক্রমে, দিনে একটি করে। JavaScript-ও জানেন না? [অধ্যায় ২](./js-fundamentals) আর [৩](./es6-advanced) একটু ধীরে পড়ুন।
- **JavaScript জানেন, backend নতুন:** [Module](./modules), [Node ভেতরে](./core-concepts), তারপর সোজা [Part 4](./express)।
- **Express-এ API লেখেন, কিন্তু login আর database-এ ভয়:** [Part 5](./database), তারপর [Part 6](./auth)।
- **App চলে, কিন্তু মাঝে মাঝে পড়ে যায় বা ধীর:** [Reliability](./reliability), [Performance](./performance), [Debugging](./debugging)।
- **সামনে interview:** [প্রশ্ন ও উত্তর](./interview), আটকালে সেই অধ্যায়ে। আর হাতে একটি [project](./project-shop) রাখুন।

## 🧠 প্রতিটি অধ্যায় যেভাবে সাজানো

গল্প → সহজ উপমা → কোডে দেখি → "বলুন তো" → সাধারণ ভুল → পাঁচ লাইনে সারাংশ → যাচাই → হাতে-কলমে → রিভিশন।

**শুধু পড়বেন না, টাইপ করুন, আর ইচ্ছা করে ভাঙুন।** একবার নিজের হাতে SQL injection করলে আর কখনো লেখা জোড়া দিয়ে query লিখবেন না।

## 💻 কোডগুলো যেভাবে চালাবেন

- **লাগবে:** Node.js 26। বসানো [অধ্যায় ১-এ](./prerequisites)। বেশিরভাগ code 24-এও চলে।
- **প্রতি অধ্যায়ের জন্য একটি নতুন folder:**

```bash
mkdir tea && cd tea
npm init -y && npm pkg set type=module
```

- **কোডের ওপরে ফাইলের নাম** (যেমন `app.js`) থাকলে সেই নামে রাখুন; পরের কোড সেটি import করে। নাম না থাকলে `main.js`, আর নিচের "আউটপুট" হলো `node main.js`-এর ফল।
- **`Terminal ১`, `Terminal ২`** মানে আলাদা জানালা। Server সেখানে চলতেই থাকে; বাকি কমান্ড আরেকটিতে দিন। একই Terminal-এ নতুন কমান্ড এলে আগেরটি `Ctrl+C` দিয়ে থামান।
- **"চালাবেন না"** লেখা block দেখার জন্য: ভুল উদাহরণ, আলাদা সেবা লাগে, বা বাকি কোড নেই।
- **Database লাগলে** Docker দিয়ে এক কমান্ডে, নিজের computer-এ কিছু না বসিয়ে:

```bash
docker run --name shop-db -e POSTGRES_PASSWORD=secret -p 5432:5432 -d postgres:18-alpine
docker run --name shop-redis -p 6379:6379 -d redis:8-alpine
docker rm -f shop-db shop-redis   # কাজ শেষে
```

- `curl -s` লিখলে নামানোর হিসাব দেখায় না। বইয়ের আউটপুটেও সেটি বাদ।
- **Windows-এ** WSL ব্যবহার করুন, তাহলে সব কমান্ড হুবহু চলবে।

ওপরে লেখা সব আউটপুট Node.js 26-এ সত্যিই চালিয়ে নেওয়া। সময়, এলোমেলো id আর তারিখ আপনার computer-এ আলাদা হবে।

---

**প্রস্তুত?** [অধ্যায় ১](./prerequisites) দিয়ে শুরু করুন।
