// Keep the preceding Pages bundles available to cached HTML.
import { cpSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { copyFileSync, readFileSync, readdirSync, unlinkSync } from 'node:fs'

const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim()
const bundle = /^index-[\w-]+\.(js|css)$/
const assets = html => [...html.matchAll(/\/ultimate-2-studio\/assets\/([^"']+)/g)].map(m => m[1])
const current = assets(readFileSync('dist/index.html', 'utf8'))
const files = readdirSync('dist/assets')
if (!current.length || current.some(f => !bundle.test(f) || !files.includes(f)) ||
    files.some(f => !current.includes(f))) {
  throw new Error('Unexpected build layout. Review assets and chunks before staging.')
}
if (git('status', '--porcelain', '--', 'docs')) throw new Error('Review pending Pages changes first.')
const keep = new Set(current)
for (const commit of git('log', '-2', '--format=%H', '--', 'docs/index.html').split('\n')) {
  const previous = assets(git('show', commit + ':docs/index.html'))
  if (previous.some(f => !keep.has(f))) {
    for (const f of previous) keep.add(f)
    break
  }
}
for (const f of current) copyFileSync('dist/assets/' + f, 'docs/assets/' + f)
cpSync('dist/firmware','docs/firmware',{ recursive:true })
copyFileSync('dist/favicon.svg', 'docs/favicon.svg')
copyFileSync('dist/index.html', 'docs/index.html')
for (const f of git('ls-files', '--', 'docs/assets').split('\n')) {
  const name = f.slice('docs/assets/'.length)
  if (bundle.test(name) && !keep.has(name)) unlinkSync(f)
}
console.log('Pages assets', [...keep])
