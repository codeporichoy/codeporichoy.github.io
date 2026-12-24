<script setup lang="ts">
import { computed, onMounted } from 'vue'
import { useData, withBase } from 'vitepress'
import { bn, isDue, loadProgress, progress, toKey } from '../progress'

const props = defineProps<{ section: string }>()
const { theme } = useData()

const chapters = computed<{ text: string; link: string }[]>(() =>
  theme.value.sidebar[props.section]
    .flatMap((group: any) => group.items)
    .filter((item: any) => !item.link.endsWith('/'))
)
const done = computed(() => chapters.value.filter((c) => progress[toKey(c.link)]))
const due = computed(() => chapters.value.filter((c) => isDue(toKey(c.link))))
const next = computed(() => chapters.value.find((c) => !progress[toKey(c.link)]))

onMounted(loadProgress)
</script>

<template>
  <div class="book-progress">
    <p><strong>{{ bn(chapters.length) }}টির মধ্যে {{ bn(done.length) }}টি অধ্যায় শেষ</strong></p>
    <progress :value="done.length" :max="chapters.length" aria-label="অগ্রগতি" />
    <p v-if="next">এরপর পড়ুন: <a :href="withBase(next.link)">{{ next.text }}</a></p>
    <p v-if="due.length">
      আজ রিভিশন দিন:
      <template v-for="(c, i) in due" :key="c.link">
        <template v-if="i">, </template><a :href="withBase(c.link)">{{ c.text }}</a>
      </template>
    </p>
  </div>
</template>

<style scoped>
.book-progress {
  margin: 24px 0;
  padding: 16px 20px;
  border: 1px solid var(--vp-c-divider);
  border-radius: 12px;
}
.book-progress p { margin: 6px 0; }
progress { width: 100%; height: 10px; accent-color: var(--vp-c-brand-1); }
</style>
