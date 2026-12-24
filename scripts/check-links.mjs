// Finds sidebar/nav links with no page, and pages that no sidebar links to.
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { join, relative, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

const docs = fileURLToPath(new URL('../docs', import.meta.url))
const config = readFileSync(join(docs, '.vitepress/config.mts'), 'utf8')

const toFile = (link) => {
  const path = link.split('#')[0]
  return (path.endsWith('/') ? `${path}index` : path).slice(1) + '.md'
}
const linked = new Set([...config.matchAll(/link:\s*'(\/[^']*)'/g)].map((m) => toFile(m[1])))
const pages = readdirSync(docs, { recursive: true, withFileTypes: true })
  .filter((e) => e.isFile() && e.name.endsWith('.md'))
  .map((e) => relative(docs, join(e.parentPath, e.name)).split(sep).join('/'))
  .filter((p) => !p.startsWith('.vitepress/'))

const broken = [...linked].filter((f) => !existsSync(join(docs, f)))
// The logo links to the home page.
const orphans = pages.filter((p) => p !== 'index.md' && !linked.has(p))

for (const f of broken) console.error(`Broken link in config: ${f}`)
for (const f of orphans) console.error(`Page missing from sidebar: ${f}`)
console.log(`${pages.length} pages, ${linked.size} links, ${broken.length} broken, ${orphans.length} orphans`)
process.exit(broken.length || orphans.length ? 1 : 0)
