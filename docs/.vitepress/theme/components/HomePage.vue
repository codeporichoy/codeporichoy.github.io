<script setup lang="ts">
import { computed, onMounted } from 'vue'
import { withBase } from 'vitepress'
import { useChapters } from '../chapters'
import { bn, isDue, loadProgress, progress, toKey } from '../progress'
import HomePuzzle from './HomePuzzle.vue'

const steps = [
  {
    title: 'CS Fundamentals',
    why: 'কম্পিউটার ভেতরে কীভাবে চলে, তা জানলে বাকি সব সহজ হয়।',
    guides: [['Operating System', '/os/'], ['Networking', '/networking/'], ['DSA', '/dsa/']]
  },
  {
    title: 'ভাষা',
    why: 'একটি ভাষা ভালো করে শিখুন, দ্বিতীয়টি পরে।',
    guides: [['Python', '/python/'], ['TypeScript', '/typescript/'], ['Node.js', '/nodejs/']]
  },
  {
    title: 'Backend',
    why: 'শেখা ভাষা দিয়ে আসল সার্ভিস বানানো।',
    guides: [['Backend', '/backend/'], ['Django', '/django/'], ['Django REST Framework', '/django-rest-framework/'], ['FastAPI', '/fastapi/']]
  },
  {
    title: 'Database',
    why: 'ডেটা ঠিকভাবে রাখা ও খোঁজা।',
    guides: [['Database', '/database/'], ['Database Design', '/backend/database-design'], ['Python ও Database', '/python/databases']]
  },
  {
    title: 'DevOps',
    why: 'কোড দলের সাথে ভাগ করা ও সার্ভারে চালানো।',
    guides: [['Git', '/git/'], ['Docker', '/docker/'], ['Kafka', '/kafka/'], ['RabbitMQ', '/rabbitmq/']]
  },
  {
    title: 'Design',
    why: 'ছোট অ্যাপ থেকে বড় সিস্টেমে যাওয়া।',
    guides: [['Design Patterns', '/design-patterns/'], ['System Design', '/system-design/'], ['Solution Architecture', '/solution-architecture/']]
  },
  {
    title: 'AI Engineering',
    why: 'আগের সব দক্ষতা দিয়ে AI অ্যাপ ও agent বানানো।',
    guides: [['AI Roadmap: ১২টি পেশা', '/ai-engineering/'], ['AI Engineer', '/ai-engineer/'], ['AI Agent Engineer', '/ai-agent-engineer/']]
  },
  {
    title: 'Project Management',
    why: 'দল, সময় আর টাকা সামলে কাজটি সত্যিই শেষ করা।',
    guides: [['Project Management Roadmap', '/project-management/']]
  }
]
const sample = '/python/iter-gen'
const sampleCode = `for line in file:
    if "ERROR" in line:
        yield line.strip()`

const { pagesOf, chaptersOf, titleOf } = useChapters()
const count = (link: string) => (link.endsWith('/') ? chaptersOf(link).length : 0)

// For returning readers: the chapter after the one they finished last.
const resume = computed(() => {
  const last = Object.entries(progress).sort((a, b) => b[1].done.localeCompare(a[1].done))[0]?.[0]
  if (!last) return null
  const pages = pagesOf(last.slice(0, last.indexOf('/', 1) + 1))
  const at = pages.findIndex((page) => toKey(page.link) === last)
  const unread = (page: { link: string }) => !progress[toKey(page.link)]
  return pages.slice(at + 1).find(unread) ?? pages.find(unread) ?? null
})
const dueCount = computed(() => Object.keys(progress).filter(isDue).length)

onMounted(loadProgress)
</script>

<template>
  <div class="home">
    <header class="hero">
      <div class="wrap">
        <h1>সফটওয়্যার ইঞ্জিনিয়ারিং, <span class="matra">বাংলায়</span></h1>
        <div class="open">
          <div class="intro">
            <p class="lede"><strong>কোড পরিচয়</strong> বইয়ের মতো সাজানো, শুরু থেকে expert level পর্যন্ত। আটটি ধাপ: প্রথমটিতে কম্পিউটার কীভাবে চলে, শেষ দুটিতে AI Engineering আর Project Management।</p>
            <p class="actions">
              <a class="primary" :href="withBase(resume?.link ?? '/python/')">{{ resume ? 'যেখানে থেমেছিলেন' : 'Python দিয়ে শুরু করুন' }}</a>
              <a class="plain" href="#path">পুরো পথটি দেখুন</a>
            </p>
            <p v-if="resume" class="note">
              এরপর: {{ resume.text }}<template v-if="dueCount">। আজ {{ bn(dueCount) }}টি অধ্যায়ের <a :href="withBase('/python/')">রিভিশন বাকি</a></template>
            </p>
            <p v-else class="note">বিনামূল্যে, অ্যাকাউন্ট ছাড়াই।</p>
          </div>
          <HomePuzzle />
        </div>
      </div>
    </header>

    <section id="path" class="wrap block" aria-labelledby="path-title">
      <h2 id="path-title"><span class="matra">সূচিপত্র</span></h2>
      <p class="sub">নতুন হলে উপর থেকে নিচে পড়ুন। কোনো ধাপ জানা থাকলে পরেরটিতে চলে যান।</p>
      <ol class="steps">
        <li v-for="(step, i) in steps" :key="step.title">
          <span class="number" aria-hidden="true">{{ bn(i + 1) }}</span>
          <div>
            <h3>{{ step.title }}</h3>
            <p>{{ step.why }}</p>
          </div>
          <ul>
            <li v-for="[name, link] in step.guides" :key="link">
              <a :href="withBase(link)">
                <span class="name">{{ name }}</span>
                <span class="leader" aria-hidden="true" />
                <span v-if="count(link)" class="count">{{ bn(count(link)) }} অধ্যায়</span>
                <span v-else class="count">পড়ুন</span>
              </a>
            </li>
          </ul>
        </li>
      </ol>
    </section>

    <section class="inside" aria-labelledby="inside-title">
      <div class="wrap block">
        <h2 id="inside-title"><span class="matra">একটি অধ্যায়ের ভেতরে</span></h2>
        <p class="sub">
          Python, DSA, Git, Docker, TypeScript, Node.js, Database, System Design, Networking, AI Engineer ও AI Agent Engineer বইয়ের {{ bn(['/python/', '/dsa/', '/git/', '/docker/', '/typescript/', '/nodejs/', '/database/', '/system-design/', '/networking/', '/ai-engineer/', '/ai-agent-engineer/'].reduce((n, book) => n + chaptersOf(book).length, 0)) }}টি অধ্যায়ই এই ছকে লেখা। নিচের নমুনাটি
          <a :href="withBase(sample)">{{ titleOf(sample) }}</a> থেকে।
        </p>
        <dl>
          <div>
            <dt>গল্প</dt>
            <dd>সার্ভারের লগ ফাইল ২০ GB, আপনার ল্যাপটপে RAM ৮ GB। পুরোটা একসাথে পড়তে গেলেই প্রোগ্রাম থেমে যায়।</dd>
          </div>
          <div>
            <dt>সহজ করে ভাবুন</dt>
            <dd>বাসায় ১০০ জন মেহমান। সব রুটি আগে বানিয়ে টেবিল ভরাবেন, নাকি যিনি চাইবেন তাঁকে তখনই একটি বানিয়ে দেবেন?</dd>
          </div>
          <div>
            <dt>কোডে দেখি</dt>
            <dd><pre><code>{{ sampleCode }}</code></pre></dd>
          </div>
          <div>
            <dt>সাধারণ ভুল</dt>
            <dd>একই generator দুবার ব্যবহার করা। কোনো error আসে না, শুধু ফল ভুল হয়।</dd>
          </div>
          <div>
            <dt>হাতে-কলমে</dt>
            <dd>হাজার হাজার ইমেইল ভাগে ভাগে পাঠানোর ফাংশনটি নিজে লিখুন। সমাধান আছে, তবে লুকানো।</dd>
          </div>
          <div>
            <dt>রিভিশন</dt>
            <dd>
              পড়া শেষে একটি বোতামে চাপ দিন। ভুলে যাওয়ার আগেই বইটি আপনাকে ফিরিয়ে আনবে।
              <ol class="days">
                <li>আজ</li>
                <li>১ দিন পরে</li>
                <li>৭ দিন পরে</li>
                <li>৩০ দিন পরে</li>
              </ol>
            </dd>
          </div>
        </dl>
      </div>
    </section>

    <section class="wrap block last" aria-labelledby="last-title">
      <h2 id="last-title">আজ একটি অধ্যায় পড়ুন</h2>
      <p class="sub">কতদূর পড়লেন, তার হিসাব শুধু আপনার এই ব্রাউজারেই থাকে।</p>
      <p class="actions">
        <a class="primary" :href="withBase('/python/basics')">প্রথম অধ্যায় খুলুন</a>
        <a class="plain" href="https://github.com/codeporichoy/codeporichoy.github.io/issues" target="_blank" rel="noreferrer">ভুল চোখে পড়লে জানান</a>
      </p>
    </section>
  </div>
</template>

<style scoped>
.home {
  --deep: #07382c;
  --marigold: #f2a900;
  overflow-x: clip;
  font-size: 17px;
  line-height: 1.8;
}
.dark .home { --deep: #062a21; }
.wrap { max-width: 1216px; margin: 0 auto; padding-inline: 32px; }
.block { padding-block: 104px; }
h1, h2, h3, .number { font-family: var(--home-display); }
:is(a, button):focus-visible { outline: 3px solid var(--marigold); outline-offset: 3px; }

/* The matra, the stroke Bangla letters hang from, runs on past the word to the edge of the page.
   In Anek Bangla its top sits 0.64em above the baseline, about 0.335em above the line's middle. */
.matra { position: relative; display: inline-block; }
.matra::after {
  content: '';
  position: absolute;
  top: calc(var(--lh) * 0.5em - 0.335em);
  left: calc(100% - 0.04em);
  width: 100vw;
  height: var(--stroke);
  background: currentColor;
  transform-origin: left;
}

/* Hero */
.hero { background: var(--deep); color: #f3f7f5; }
.hero .wrap { padding-block: 56px 72px; }
h1 {
  --lh: 1.24;
  --stroke: 0.112em;
  font-size: clamp(38px, 8.1vw, 108px);
  font-weight: 700;
  line-height: var(--lh);
  letter-spacing: -0.01em;
}
h1 .matra { display: block; width: fit-content; color: var(--marigold); }
h1 .matra::after { animation: draw 0.9s 0.15s cubic-bezier(0.2, 0.7, 0.2, 1) backwards; }
@keyframes draw { from { transform: scaleX(0); } }

.open { display: grid; grid-template-columns: 1fr minmax(0, 560px); gap: 72px; align-items: start; margin-top: 40px; }
.lede { max-width: 26em; font-size: 21px; line-height: 1.75; }
.actions { display: flex; flex-wrap: wrap; gap: 12px 28px; align-items: center; margin-top: 32px; }
.primary {
  padding: 12px 26px;
  border-radius: 4px;
  background: var(--marigold);
  color: #1d1600;
  font-weight: 700;
  transition: background-color 0.15s;
}
.primary:hover { background: #ffbd24; }
.plain { padding: 12px 0; font-weight: 600; text-decoration: underline; text-underline-offset: 5px; }
.plain:hover { text-decoration-thickness: 2px; }
.note { margin-top: 20px; color: #b9cec6; font-size: 16px; }
.note a { color: #f3f7f5; text-decoration: underline; text-underline-offset: 4px; }

/* Contents */
h2 {
  --lh: 1.4;
  --stroke: 0.112em;
  font-size: clamp(32px, 4vw, 48px);
  font-weight: 700;
  line-height: var(--lh);
}
.block h2 .matra::after { background: var(--marigold); left: calc(100% + 0.35em); }
.sub { max-width: 40em; margin-top: 8px; color: var(--vp-c-text-2); }
.sub a { color: var(--vp-c-brand-1); font-weight: 600; text-decoration: underline; text-underline-offset: 4px; }

.steps { margin-top: 40px; }
.steps > li {
  display: grid;
  grid-template-columns: 88px minmax(0, 5fr) minmax(0, 6fr);
  gap: 0 32px;
  padding: 28px 0;
  border-top: 1px solid var(--vp-c-divider);
}
.number { color: var(--vp-c-brand-1); font-size: 64px; font-weight: 700; line-height: 1; }
h3 { font-size: 26px; font-weight: 700; line-height: 1.4; }
.steps p { color: var(--vp-c-text-2); }
.steps ul a { display: flex; gap: 12px; align-items: baseline; padding: 7px 0; }
.name { font-weight: 600; }
.leader { flex: 1; border-bottom: 2px dotted var(--vp-c-text-3); opacity: 0.6; }
.count { color: var(--vp-c-text-2); font-size: 16px; }
.steps ul a:hover :is(.name, .count) { color: var(--vp-c-brand-1); }
.steps ul a:hover .leader { border-color: var(--vp-c-brand-1); opacity: 1; }

/* Inside a chapter */
.inside { background: var(--vp-c-bg-soft); }
dl { margin-top: 40px; }
dl > div {
  display: grid;
  grid-template-columns: 220px minmax(0, 1fr);
  gap: 4px 32px;
  padding: 20px 0;
  border-top: 1px solid var(--vp-c-divider);
}
dt { color: var(--vp-c-brand-1); font: 700 21px/1.5 var(--home-display); }
dd { max-width: 42em; margin: 0; }
dd pre { margin: 0; overflow-x: auto; font: 500 16px/1.8 var(--vp-font-family-mono); }
.days {
  display: grid;
  grid-template-columns: 1fr 2fr 4fr auto;
  margin-top: 20px;
  border-top: 5px solid var(--marigold);
}
.days li { position: relative; padding-top: 18px; font-size: 15px; font-weight: 600; white-space: nowrap; }
.days li::before { content: ''; position: absolute; top: 0; left: 0; width: 5px; height: 14px; background: var(--marigold); }

.last .plain { color: var(--vp-c-brand-1); }

@media (max-width: 960px) {
  .open { grid-template-columns: minmax(0, 1fr); gap: 40px; margin-top: 24px; }
  .steps > li { grid-template-columns: 56px minmax(0, 1fr); }
  .steps ul { grid-column: 2; margin-top: 12px; }
  .number { font-size: 44px; }
}
@media (max-width: 640px) {
  .wrap { padding-inline: 20px; }
  .hero .wrap { padding-block: 32px 40px; }
  .block { padding-block: 64px; }
  .lede { font-size: 18px; }
  .steps > li { grid-template-columns: 40px minmax(0, 1fr); gap: 0 12px; }
  .number { font-size: 36px; }
  dl > div { grid-template-columns: minmax(0, 1fr); }
  dd pre { font-size: 14px; }
  .days { grid-template-columns: 2fr 3fr 3fr auto; }
  .days li { font-size: 13px; }
}
@media (prefers-reduced-motion: reduce) {
  h1 .matra::after { animation: none; }
}
</style>
