<script setup lang="ts">
import { computed, onMounted } from 'vue'
import { useData } from 'vitepress'
import { isDue, loadProgress, markDone, markReviewed, markUndone, progress, toKey } from '../progress'

const { page } = useData()
const key = computed(() => toKey(page.value.relativePath))
const isIndex = computed(() => key.value.endsWith('/'))
const done = computed(() => !!progress[key.value])
const due = computed(() => isDue(key.value))

onMounted(loadProgress)
</script>

<template>
  <div v-if="!isIndex" class="chapter-done">
    <button v-if="!done" type="button" class="primary" @click="markDone(key)">অধ্যায়টি পড়া শেষ</button>
    <template v-else>
      <span class="status">✓ পড়েছি</span>
      <button v-if="due" type="button" class="primary" @click="markReviewed(key)">আজকের রিভিশন শেষ</button>
      <button type="button" @click="markUndone(key)">চিহ্ন তুলে দিন</button>
    </template>
  </div>
</template>

<style scoped>
.chapter-done {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  align-items: center;
  margin: 32px 0;
}
button {
  padding: 8px 18px;
  border: 1px solid var(--vp-c-divider);
  border-radius: 8px;
  font-weight: 600;
}
button.primary {
  border-color: var(--vp-button-brand-bg);
  background: var(--vp-button-brand-bg);
  color: var(--vp-button-brand-text);
}
button:focus-visible { outline: 2px solid var(--vp-c-brand-1); outline-offset: 2px; }
.status { color: var(--vp-c-brand-1); font-weight: 600; }
</style>
