<script setup lang="ts">
import { computed, nextTick, ref } from 'vue'
import { withBase } from 'vitepress'
import { useChapters } from '../chapters'

const puzzles = [
  {
    code: 'print(0.1 + 0.2 == 0.3)',
    options: ['True', 'False', 'Error'],
    answer: 1,
    why: 'কম্পিউটার দশমিক সংখ্যা রাখে বাইনারিতে, আর ০.১ সেখানে পুরোপুরি মেলে না। টাকার হিসাব তাই float-এ রাখতে নেই।',
    link: '/python/variables'
  },
  {
    code: 'a = [1, 2]\nb = a\nb.append(3)\nprint(a)',
    options: ['[1, 2]', '[1, 2, 3]', 'Error'],
    answer: 1,
    why: 'b = a লিখলে নতুন লিস্ট হয় না, একই লিস্টের আরেকটি নাম হয়। তাই b বদলালে a-ও বদলায়।',
    link: '/python/lists'
  },
  {
    code: 'squares = (n * n for n in [1, 2, 3])\nprint(sum(squares))\nprint(sum(squares))',
    options: ['14, 14', 'Error', '14, 0'],
    answer: 2,
    why: 'Generator একবারই চলে। প্রথম sum সব মান নিয়ে ফেলেছে, দ্বিতীয়বার কিছুই বাকি নেই।',
    link: '/python/iter-gen'
  }
]

const { titleOf } = useChapters()
const index = ref(0)
const picked = ref<number | null>(null)
const options = ref<HTMLElement>()
const puzzle = computed(() => puzzles[index.value])
const isRight = computed(() => picked.value === puzzle.value.answer)

async function next() {
  index.value = (index.value + 1) % puzzles.length
  picked.value = null
  // The button that was just pressed is gone, so move keyboard focus to the new puzzle.
  await nextTick()
  options.value?.querySelector('button')?.focus({ preventScroll: true })
}

const stateOf = (i: number) => {
  if (picked.value === null) return ''
  if (i === puzzle.value.answer) return 'right'
  return i === picked.value ? 'wrong' : 'rest'
}
</script>

<template>
  <section class="sheet" aria-labelledby="puzzle-title">
    <h2 id="puzzle-title">বলুন তো, আউটপুট কী?</h2>
    <pre><code>{{ puzzle.code }}</code></pre>

    <div ref="options" class="options">
      <button
        v-for="(option, i) in puzzle.options"
        :key="`${index}-${i}`"
        type="button"
        :class="stateOf(i)"
        :aria-disabled="picked !== null"
        @click="picked ??= i"
      >
        <span v-if="stateOf(i) === 'right'" aria-hidden="true">✓</span>
        <span v-if="stateOf(i) === 'wrong'" aria-hidden="true">✕</span>
        <b>{{ option }}</b>
      </button>
    </div>

    <div class="answer" aria-live="polite">
      <p v-if="picked === null" class="hint">একটি বেছে নিন। ভুল হলেও ক্ষতি নেই, তাতেই বেশি মনে থাকে।</p>
      <template v-else>
        <p><strong>{{ isRight ? 'ঠিক ধরেছেন।' : `না, উত্তর ${puzzle.options[puzzle.answer]}।` }}</strong> {{ puzzle.why }}</p>
        <p class="after">
          <a :href="withBase(puzzle.link)">পড়ুন: {{ titleOf(puzzle.link) }}</a>
          <button type="button" class="next" @click="next">আরেকটি ধাঁধা</button>
        </p>
      </template>
    </div>
  </section>
</template>

<style scoped>
/* A sheet of paper: stays white in both themes. */
.sheet {
  --ink: #12211c;
  --soft: #51615b;
  --green: #0b5a45;
  --red: #b3261e;
  padding: 28px 32px 24px;
  border-radius: 4px;
  background: #fff;
  color: var(--ink);
}
h2 { font: 700 24px/1.4 var(--home-display); }
pre {
  display: flex;
  align-items: center;
  min-height: 126px;
  margin: 8px 0 12px;
  overflow-x: auto;
  font: 500 19px/1.65 var(--vp-font-family-mono);
}
.options { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; }
.options button {
  min-height: 46px;
  padding: 6px 10px;
  border: 1.5px solid #b9c7c1;
  border-radius: 4px;
  font: 600 15px/1.4 var(--vp-font-family-mono);
  transition: border-color 0.15s, background-color 0.15s;
}
.options button:not([aria-disabled='true']):hover { border-color: var(--green); background: #eef5f2; }
.options button[aria-disabled='true'] { cursor: default; }
.options .right { border-color: var(--green); background: var(--green); color: #fff; }
.options .wrong { border-color: var(--red); color: var(--red); }
.options .wrong b { text-decoration: line-through; }
.options .rest { color: var(--soft); }
.options span { margin-right: 6px; }

.answer { min-height: 132px; padding-top: 16px; font-size: 16px; line-height: 1.75; }
.hint { color: var(--soft); }
.after { display: flex; flex-wrap: wrap; gap: 8px 20px; align-items: center; justify-content: space-between; margin-top: 8px; }
a, .next { padding: 6px 0; color: var(--green); font-weight: 600; text-decoration: underline; text-underline-offset: 4px; }
a:hover, .next:hover { text-decoration-thickness: 2px; }
:is(a, button):focus-visible { outline: 3px solid #c78a00; outline-offset: 2px; }

@media (max-width: 640px) {
  .sheet { padding: 22px 20px 18px; }
  pre { min-height: 96px; font-size: 14px; }
  .options button { font-size: 14px; }
  .answer { min-height: 200px; }
}
</style>
