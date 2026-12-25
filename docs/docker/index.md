# Docker: গল্পে গল্পে শেখা 🐳

"আমার computer-এ তো চলে!" এই কথাটি আর কখনো বলতে হবে না। Docker আপনার app-কে তার সব দরকারি জিনিসসহ একটি বাক্সে ভরে, আর সেই বাক্স সবখানে একইভাবে চলে। এই বইয়ে শিখবেন গল্প, উপমা আর নিজের টার্মিনালে চালানো কমান্ড দিয়ে, প্রথম container থেকে production পর্যন্ত।

---

## 📖 আপনার অগ্রগতি

<BookProgress section="/docker/" />

প্রতিটি অধ্যায়ের শেষে "অধ্যায়টি পড়া শেষ" বোতামে চাপ দিন। ১, ৭ ও ৩০ দিন পরে এখানেই রিভিশনের কথা মনে করিয়ে দেওয়া হবে। হিসাবটি শুধু আপনার এই ব্রাউজারে জমা থাকে।

## 🗺️ সূচিপত্র

৪৯টি অধ্যায়, ৯টি Part। প্রথম আটটি Part-এর শেষে একটি প্রজেক্ট ও মিশ্র প্রশ্ন, শেষ Part পুরোটাই প্রজেক্ট ও ইন্টারভিউ।

| Part | কী শিখবেন | অধ্যায় |
| --- | --- | --- |
| [Part 1: Docker Basics](./intro) | প্রথম container, port, env, image, Docker Hub | ১–৯ |
| [Part 2: Dockerfile ও Image](./dockerfile-basics) | নিজের image, cache, multi-stage, ছোট করা | ১০–১৬ |
| [Part 3: Data ও Network](./volumes) | ডেটা বাঁচানো, container-দের কথা বলা | ১৭–২০ |
| [Part 4: Docker Compose](./docker-compose-intro) | এক ফাইলে পুরো app, health check | ২১–২৫ |
| [Part 5: Registry ও CI/CD](./tagging-strategy) | version, নিজের registry, নিজে নিজে deploy | ২৬–২৯ |
| [Part 6: Security](./security-basics) | root নয়, secret, scan, rootless | ৩০–৩৩ |
| [Part 7: Production](./resource-management) | সীমা, log, monitoring, backup, সমস্যা খোঁজা | ৩৪–৩৯ |
| [Part 8: ভেতরের কথা ও Orchestration](./architecture) | হাতে container বানানো, Podman, Swarm, Kubernetes | ৪০–৪৪ |
| [Part 9: Project ও Interview](./project-static-website) | চারটি প্রজেক্ট, ২২টি প্রশ্ন, cheat sheet | ৪৫–৪৯ |

**কোথা থেকে শুরু করবেন?**

- **একদম নতুন:** [অধ্যায় ১](./intro) থেকে ক্রমে, দিনে একটি করে। Part 1 থেকে 4 শেষ হলেই রোজকার কাজ চলে যায়।
- **`docker run` পারেন, নিজের image পারেন না:** [Dockerfile](./dockerfile-basics) থেকে।
- **Server-এ তুলবেন:** [Security](./security-basics), তারপর [Production](./production)।
- **এখনই বিপদে:** [সমস্যা খোঁজা](./troubleshooting)।
- **সামনে ইন্টারভিউ:** [প্রশ্ন ও উত্তর](./interview), আটকালে সেই অধ্যায়ে।

## 🧠 প্রতিটি অধ্যায় যেভাবে সাজানো

গল্প → সহজ উপমা → টার্মিনালে দেখি → "বলুন তো" → সাধারণ ভুল → পাঁচ লাইনে সারাংশ → যাচাই → হাতে-কলমে → রিভিশন।

**শুধু পড়বেন না, টাইপ করুন।** Container ভাঙলে ক্ষতি নেই, মুছে আবার শুরু।

## 💻 কমান্ডগুলো চালানোর আগে

- Docker না থাকলে আগে [Install](./installation)। Windows-এ **WSL-এর টার্মিনালে** চালান। macOS-এ `sed -i '...'`-এর জায়গায় `sed -i '' '...'`।
- একটি অধ্যায়ের ব্লকগুলো **উপর থেকে ক্রমে** চালান, পরেরটি প্রায়ই আগেরটির container বা folder ব্যবহার করে। অধ্যায় শেষে সেই অধ্যায়ের container-গুলো মুছে ফেলুন, নইলে পরেরটিতে নাম বা port মিলে যেতে পারে।
- আপনার ID, IP, সময় ও সাইজ আলাদা হবে। Image নামানো ও build-এর লম্বা progress এখানে বাদ দেওয়া।
- `[চালাবেন না]` লেখা ব্লক শুধু দেখার জন্য: সেগুলোতে server, account বা নিজের তথ্য লাগে।
- `prune` বা `down -v` দেওয়ার আগে দেখুন: আপনার **অন্য project-এর** জিনিসও মুছতে পারে।

---

**প্রস্তুত?** [অধ্যায় ১](./intro) দিয়ে শুরু করুন।
