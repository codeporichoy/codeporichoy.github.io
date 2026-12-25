import { reactive } from 'vue'

export interface Entry { done: string; reviews: number }

const KEY = 'codeporichoy-progress'
const REVIEW_AFTER_DAYS = [1, 7, 30]

export const progress = reactive<Record<string, Entry>>({})
let loaded = false

/** Call from onMounted: localStorage does not exist during the static build. */
export function loadProgress() {
  if (loaded) return
  loaded = true
  try {
    Object.assign(progress, JSON.parse(localStorage.getItem(KEY) ?? '{}'))
  } catch {
    // Unreadable or blocked storage: start with no progress.
  }
}

function save() {
  try {
    localStorage.setItem(KEY, JSON.stringify(progress))
  } catch {
    // Storage blocked or full: progress lasts until the tab closes.
  }
}

export function markDone(key: string) {
  progress[key] = { done: new Date().toISOString(), reviews: 0 }
  save()
}

export function markUndone(key: string) {
  delete progress[key]
  save()
}

export function markReviewed(key: string) {
  progress[key].reviews++
  save()
}

export function isDue(key: string) {
  const entry = progress[key]
  if (!entry || entry.reviews >= REVIEW_AFTER_DAYS.length) return false
  const days = (Date.now() - Date.parse(entry.done)) / 86_400_000
  return days >= REVIEW_AFTER_DAYS[entry.reviews]
}

export const toKey = (path: string) =>
  '/' + path.replace(/^\//, '').replace(/(index)?(\.md|\.html)?$/, '')

export const bn = (n: number) => n.toLocaleString('bn-BD')
