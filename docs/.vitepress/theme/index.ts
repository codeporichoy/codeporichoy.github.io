import { h } from 'vue'
import type { Theme } from 'vitepress'
import DefaultTheme from 'vitepress/theme'
import '@fontsource-variable/noto-sans-bengali'
import BookProgress from './components/BookProgress.vue'
import ChapterDone from './components/ChapterDone.vue'
import './custom.css'

export default {
  extends: DefaultTheme,
  Layout: () => h(DefaultTheme.Layout, null, { 'doc-footer-before': () => h(ChapterDone) }),
  enhanceApp({ app }) {
    app.component('BookProgress', BookProgress)
  }
} satisfies Theme
