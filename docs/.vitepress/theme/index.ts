import { h } from 'vue'
import type { Theme } from 'vitepress'
import DefaultTheme from 'vitepress/theme'
import mermaid from 'mermaid'
import '@fontsource-variable/anek-bangla'
import '@fontsource-variable/noto-sans-bengali'
import BookProgress from './components/BookProgress.vue'
import ChapterDone from './components/ChapterDone.vue'
import HomePage from './components/HomePage.vue'
import './custom.css'

// The plugin draws the diagrams. Mermaid's own run on page load finds the boxes still empty
// and flashes "Syntax error in text". Plugin settings arrive too late to stop it.
mermaid.startOnLoad = false

export default {
  extends: DefaultTheme,
  Layout: () => h(DefaultTheme.Layout, null, { 'doc-footer-before': () => h(ChapterDone) }),
  enhanceApp({ app }) {
    app.component('BookProgress', BookProgress)
    app.component('HomePage', HomePage)
  }
} satisfies Theme
