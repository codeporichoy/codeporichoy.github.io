/* Type-check and run the code blocks of a TypeScript chapter, and compare them
   with what the page prints.

   Usage: node scripts/check_ts.mjs [--write] docs/typescript/basic-types.md [...]

   Blocks are checked with the options in OPTIONS (the ones `tsc --init` writes),
   using the versions in PACKAGES, which are installed once in .cache.

   - ```ts, ```tsx and ```js blocks must have no type errors, unless the next code
     block is ```text [tsc], which must hold exactly the errors.
   - A block runs only if ```text [আউটপুট] follows (after [tsc], if there is one).
   - ```ts [price.ts] saves the block under that name for later blocks to import.
     Other blocks are called main.ts.
   - `//  ^? type` must show the type of what the caret points at.
   - `// @strict: false` at the top changes a compiler option for that block.
   - Blocks marked [চালাবেন না] are skipped.
   With --write, blocks that hold only @@, and empty `^?` comments, are filled in. */

import { execFileSync, spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { basename, dirname, join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

const PACKAGES = {
  typescript: '7.1.2', '@types/node': '26.6.12', tsx: '4.23.16', zod: '4.6.7',
  react: '19.3.1', 'react-dom': '19.3.1', '@types/react': '19.3.4', '@types/react-dom': '19.3.0',
  express: '5.3.0', '@types/express': '5.0.6', '@trpc/server': '11.37.2'
}
const OPTIONS = {
  module: 'nodenext', target: 'esnext', lib: ['esnext', 'dom'], types: ['node'], jsx: 'react-jsx',
  strict: true, noUncheckedIndexedAccess: true, exactOptionalPropertyTypes: true,
  verbatimModuleSyntax: true, isolatedModules: true, moduleDetection: 'force', skipLibCheck: true,
  erasableSyntaxOnly: true, allowImportingTsExtensions: true, noEmit: true, allowJs: true
}
const OUTPUT = '[আউটপুট]', ERRORS = '[tsc]', SKIP = '[চালাবেন না]', EMPTY = '@@\n'
const BLOCK = /^```(\S*)[ \t]*(.*?)\n(.*?)^```[ \t]*$/gms

const LAB = resolve(import.meta.dirname, '../.cache/ts-lab')
const manifest = JSON.stringify({ private: true, type: 'module', dependencies: PACKAGES }, null, 2)
const stamp = join(LAB, 'installed.json')
if (!existsSync(stamp) || readFileSync(stamp, 'utf8') !== manifest) {
  rmSync(LAB, { recursive: true, force: true })
  mkdirSync(LAB, { recursive: true })
  writeFileSync(join(LAB, 'package.json'), manifest)
  execFileSync('npm', ['install', '--silent', '--no-audit', '--no-fund', '--ignore-scripts'], { cwd: LAB, stdio: 'inherit' })
  writeFileSync(join(LAB, 'tsconfig.json'), JSON.stringify({ compilerOptions: { jsx: OPTIONS.jsx } }))
  writeFileSync(stamp, manifest)
}
const load = (path) => import(pathToFileURL(join(LAB, 'node_modules/typescript', path)).href)
const { API, formatDiagnostics, TypeFormatFlags } = await load('dist/api/sync/api.js')

/** Compiler options for one block, parsed the way tsc parses its command line. */
function options(api, file, code) {
  const found = { ...OPTIONS }
  for (const [, name, value] of code.matchAll(/^\/\/ @(\w+): (.+)$/gm)) found[name] = value
  const flags = Object.entries(found).flatMap(([name, value]) => [`--${name}`, String(value)])
  const parsed = api.parseCommandLine([...flags, file])
  if (parsed.errors.length) throw new Error(parsed.errors.map((e) => e.messageText ?? e.text).join('\n'))
  return parsed.options
}

/** The errors of one file as tsc prints them, and its text with every ^? filled in. */
function inspect(api, file, code) {
  const program = api.createProgram([file], options(api, file, code))
  const found = [...program.getProgramDiagnostics(), ...program.getSyntacticDiagnostics(), ...program.getSemanticDiagnostics()]
  const errors = formatDiagnostics(found, {
    getCurrentDirectory: () => dirname(file), getCanonicalFileName: (f) => f, getNewLine: () => '\n'
  }).trimEnd()

  const checker = program.getProject().checker
  const original = code.split('\n'), lines = [...original]
  const flags = TypeFormatFlags.NoTruncation | TypeFormatFlags.InTypeAlias
  original.forEach((line, i) => {
    const caret = /^\s*\/\/\s*\^\?/.exec(line)
    if (!caret) return
    let above = i - 1
    while (/^\s*\/\//.test(original[above])) above--
    const position = original.slice(0, above).join('\n').length + (above ? 1 : 0) + line.indexOf('^')
    const type = checker.getTypeAtPosition(file, position)
    let shown = type ? checker.typeToString(type, undefined, flags) : 'nothing here'
    // Editors say "keyof User"; the keys themselves teach more.
    if (shown.startsWith('keyof ') && type.getTypes) shown = type.getTypes().map((t) => checker.typeToString(t)).join(' | ')
    if (shown === 'nothing here' || shown.startsWith('typeof import(')) throw new Error(`${file}: the caret on line ${i + 1} points at no name`)
    lines[i] = `${caret[0]} ${shown}`
  })
  program.dispose()
  return { errors, code: lines.join('\n') }
}

function run(file) {
  // Node strips types, but cannot translate JSX or decorators; tsx can.
  const translate = file.endsWith('x') || /^\s*@\w/m.test(readFileSync(file, 'utf8'))
  const command = translate ? ['--import', 'tsx', file] : ['--disable-warning=ExperimentalWarning', file]
  const done = spawnSync('node', command, {
    cwd: dirname(file), encoding: 'utf8', timeout: 20000, env: { ...process.env, NO_COLOR: '1', TZ: 'Asia/Dhaka' }
  })
  if (done.error) return `${done.stdout}${done.error.message}`
  // Keep the message of an uncaught error, not the stack, which names folders on this computer.
  const crash = done.status ? (/^(?:\w*Error|Uncaught).*$/m.exec(done.stderr)?.[0] ?? done.stderr) : done.stderr
  return (done.stdout + crash).replaceAll(dirname(file) + '/', '').split('\n').map((l) => l.trimEnd()).join('\n').trimEnd()
}

function check(api, path, write) {
  const text = readFileSync(path, 'utf8')
  const folder = join(LAB, 'chapters', basename(path, '.md'))
  rmSync(folder, { recursive: true, force: true })
  mkdirSync(folder, { recursive: true })
  const blocks = [...text.matchAll(BLOCK)].map((m) => ({ lang: m[1], title: m[2], body: m[3], at: m.index, all: m[0] }))
  const changes = []
  let checked = 0, compared = 0, failed = 0

  const compare = (block, actual, what) => {
    if (write && block.body === EMPTY) return changes.push([block, actual && block.all.replace(EMPTY, () => actual + '\n')])
    compared++
    if (block.body.trimEnd() === actual) return
    failed++
    console.log(`${path}:${text.slice(0, block.at).split('\n').length}: ${what}\n--- actual\n${actual}\n--- in chapter\n${block.body}`)
  }

  blocks.forEach((block, i) => {
    if (!/^(tsx?|js)$/.test(block.lang) || block.title.includes(SKIP)) return
    checked++
    const file = join(folder, /\[(.+)\]/.exec(block.title)?.[1] ?? `main.${block.lang}`)
    mkdirSync(dirname(file), { recursive: true })
    writeFileSync(file, block.body)
    const { errors, code } = inspect(api, file, block.body)
    if (code !== block.body) {
      if (write) changes.push([block, block.all.replace(block.body, () => code)])
      else compare(block, code.trimEnd(), 'a type differs')
    }
    let next = blocks[i + 1]
    if (next?.title.includes(ERRORS)) {
      if (!errors) {
        failed++
        console.log(`${path}:${text.slice(0, block.at).split('\n').length}: should have type errors, but has none`)
      }
      compare(next, errors, 'type errors differ')
      next = blocks[i + 2]
    } else if (errors) {
      failed++
      console.log(`${path}:${text.slice(0, block.at).split('\n').length}: does not type-check\n${errors}\n`)
    }
    if (next?.title.includes(OUTPUT)) compare(next, run(file), 'output differs')
  })

  if (changes.length) {
    let out = text
    for (const [block, now] of changes.sort((a, b) => b[0].at - a[0].at)) {
      const end = block.at + block.all.length
      out = now ? out.slice(0, block.at) + now + out.slice(end) : out.slice(0, block.at).trimEnd() + out.slice(end)
    }
    writeFileSync(path, out)
  }
  console.log(`${path}: ${checked} blocks checked, ${compared} outputs compared, ${failed} failed`)
  return failed
}

const chapters = process.argv.slice(2).filter((a) => a !== '--write')
if (!chapters.length) {
  console.log('Usage: node scripts/check_ts.mjs [--write] docs/typescript/basic-types.md [...]')
  process.exit(1)
}
const api = new API({ cwd: LAB })
const failures = chapters.reduce((sum, chapter) => sum + check(api, chapter, process.argv.includes('--write')), 0)
api.close()
process.exit(failures ? 1 : 0)
