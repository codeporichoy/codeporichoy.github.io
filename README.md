# কোড পরিচয় (CodePorichoy) 🚀

**কোড পরিচয়** ("getting to know code", after the classic Bengali primer *বর্ণপরিচয়*) is a free, book-style guide to software engineering in Bengali, from the basics to expert level. It covers Python, DSA, Networking, Design Patterns, Solution Architecture and more, and is built with **VitePress**.

The content is specifically designed for Bengali-speaking developers, providing deep-dive explanations, real-world code examples, and best practices.

---

## 🔥 Features

- 🐍 **Python Book**: 58 chapters in 8 parts, with stories, quizzes, projects and checked code output.
- 🧩 **DSA Book**: 50 chapters in 8 parts, from Big O to graphs and dynamic programming, in Python with Java versions.
- 🌿 **Git Book**: 26 chapters in 5 parts, from the first commit to CI/CD and security, with real command output.
- 🐳 **Docker Book**: 49 chapters in 9 parts, from the first container to production, security and Swarm, with real command output.
- 📘 **TypeScript Book**: 48 chapters in 8 parts, from the first type to Zod, React, Express and a small type-safe ORM, with every type and error checked by TypeScript 7.
- 📘 **Node.js Book**: 64 chapters in 10 parts, from the first script to PostgreSQL, login, queues, Docker and a shop that never sells the same cake twice, with every output produced by Node.js 26.
- 🗄️ **Database Book**: 65 chapters in 9 parts, from the first PostgreSQL 19 table to indexes, MVCC, locks, backups, failover and sharding, then Redis, MongoDB and DuckDB, a small database built by hand, and a money ledger that never loses a paisa. Every output is real.
- 🏗️ **System Design Book**: 76 chapters in 10 parts, from one tea shop to news feeds, chat, payments and AI apps, with load balancers, Raft, a Kafka-like log and CRDTs built small in Python, and every output checked.
- 🤖 **AI Engineer Book**: 50 chapters in 8 parts, from the first call to an LLM to RAG, evals, agents, MCP and production. Everything runs on your own computer with Ollama, and every output is real.
- 🦾 **AI Agent Engineer Book**: 48 chapters in 8 parts, from a 20-line agent loop to tools, MCP, sandboxes, memory, durable runs, multi-agent work, agent evals, permissions and a staged launch, with three projects.
- 🧭 **AI Roadmap**: one common core, then twelve role books (AI Engineer, AI Agent Engineer, Harness Engineer, Voice AI Engineer and more). AI Engineer and AI Agent Engineer are complete; the other ten show the full learning path while they are being written.
- 📋 **Project Management Roadmap**: 8 steps from the first charter to programs and portfolios, with Scrum, Kanban, critical path, Monte Carlo dates and earned value worked out on one bakery project, plus templates, practice projects, certificates and interview questions.
- 🌐 **Networking Book** (Parts 1 and 2 of 9 written): every chapter starts from a real complaint and ends with proof, in a Docker lab that holds a whole shop network: switch, router, ISP, DNS and web server.
- 📐 **Design Patterns & SOLID**: Industry-standard software design principles.
- 🏛️ **Solution Architecture**: Scalability, Cloud architectures, and Microservices.
- 🌓 **Premium UI/UX**: High-contrast dark mode, Anek Bangla headings, Inter and Noto Sans Bengali text, and mobile responsive design.
- 🔍 **Local Search**: Fast and efficient search functionality across all subjects.
- 📄 **Bengali Explanations**: Complex technical concepts explained in easy-to-understand Bengali.

---

## 🛠️ Built With

- [VitePress](https://vitepress.dev/) - Static Site Generator for high-quality documentation.
- [Node.js](https://nodejs.org/) - JavaScript Runtime.
- [GitHub Pages](https://pages.github.com/) - Hosting and automated deployment via GitHub Actions.

---

## 💻 Local Setup

To run this project on your local machine, follow these steps:

1. **Clone the repository:**
   ```bash
   git clone https://github.com/codeporichoy/codeporichoy.github.io.git
   cd codeporichoy.github.io
   ```

2. **Install dependencies:**
   ```bash
   npm install
   ```

3. **Run in development mode:**
   ```bash
   npm run docs:dev
   ```

4. **Build for production:**
   ```bash
   npm run docs:build
   ```

5. **Preview production build:**
   ```bash
   npm run docs:preview
   ```

---

## 📂 Project Structure

- `docs/`: Main documentation content.
  - `.vitepress/`: VitePress configuration, theme, and styling.
  - `python/`: Python book.
  - `dsa/`: Data structures and algorithms book.
  - `database/`: Database book. Its sample data is in `public/database/`.
  - `system-design/`: System design book.
  - `ai-engineering/`: AI roadmap.
  - `ai-engineer/`, `ai-agent-engineer/`: AI Engineer and AI Agent Engineer books. The other AI role books have their own folders next to it.
  - `project-management/`: Project management roadmap.
  - `networking/`: Networking book, being rewritten part by part. Its lab is in `public/networking/`.
  - `design-patterns/`: Design patterns contents.
  - `solution-architecture/`: Architecture contents.
- `.github/workflows/`: CI/CD pipeline for automated GitHub Pages deployment.

---

## 📝 Baki ache (planned pages)

These were listed in the sidebar before they were written. Add the sidebar entry back when the page exists (`npm run docs:check` verifies both).

- **Design Patterns:** Singleton, Factory Method, Builder
- **Networking:** Network Components

New chapters follow `templates/chapter.md`. Run `npm run docs:check-python -- <file>` to check a Python, DSA or System Design chapter's code against its printed output, and `npm run docs:check-git -- <file>` for a Git chapter. `npm run docs:check-docker -- <file>` does the same for a Docker chapter inside a separate Docker-in-Docker container; `-- --down` removes that container. `npm run docs:check-ts -- <file>` type-checks and runs a TypeScript chapter's code. `npm run docs:check-node -- <file>` runs a Node.js chapter, with the databases it needs, in containers; `-- --down` removes them. `npm run docs:check-sql -- <file>` runs a Database chapter against PostgreSQL 19 in a container of its own; `-- --down` removes it. `npm run docs:check-net -- <file>` runs a Networking chapter inside its lab container. `npm run docs:check-ai -- <chapter>` runs a chapter of an AI role book against local models (see the top of `scripts/check_ai.py`).

---

## 🚀 Deployment

This project is automatically deployed to **GitHub Pages** whenever code is pushed to the `main` branch. 

Live Site: [https://codeporichoy.github.io/](https://codeporichoy.github.io/)

---

## 🤝 Contributing

Contributions are welcome! If you have any improvements or new roadmaps to add, feel free to fork this repository and submit a pull request.

---

## 📄 License

All rights reserved.

Copyright © 2026-present  - Created with ❤️ by [Ripon Ahmed](https://github.com/riponahmed2201)
