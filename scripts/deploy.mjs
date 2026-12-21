// Create a regular, fast-forward Pages commit from dist alone, leaving the source branch untouched.
import './check-audio.mjs'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { tmpdir } from 'node:os'
import { strict as assert } from 'node:assert'

const dist = resolve('dist')
const ref = 'refs/heads/gh-pages'
const preview = process.argv.includes('--dry-run')
const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim()
const version = JSON.parse(readFileSync('package.json', 'utf8')).version
const required = [
  '.nojekyll',
  'index.html',
  'manifest.webmanifest',
  'sw.js',
  'art/map.webp',
  'voice/english.data',
]
const permitted =
  /^(?:\.nojekyll|(?:index|play|voice|ipad|kids|sing|lite)\.html|(?:manifest|ipad)\.webmanifest|sw\.js|(?:art|assets|audio|licenses|voice)\/[\w.-]+\.(?:webp|png|css|js|woff2|mp3|txt|json|data|wasm))$/
const verify = (paths) => {
  for (const file of required) assert(paths.includes(file), 'Missing required asset ' + file)
  for (const file of paths) assert(permitted.test(file), 'Unexpected path in Pages tree: ' + file)
}
const files = readdirSync(dist, { recursive: true, withFileTypes: true })
assert(!files.some((f) => f.isSymbolicLink()), 'Refusing symbolic links in dist')
const hashes = git('rev-parse', '--absolute-git-dir')
const head = git('rev-parse', '--short', 'HEAD')
const temporary = mkdtempSync(join(tmpdir(), 'bubu-pages-'))
try {
  const index = join(temporary, 'index')
  const stage = (...args) =>
    execFileSync('git', ['--git-dir=' + hashes, '--work-tree=' + dist, ...args], {
      cwd: dist,
      encoding: 'utf8',
      env: { ...process.env, GIT_INDEX_FILE: index },
    }).trim()
  stage('read-tree', '--empty')
  stage('add', '-A', '--force', '--', '.')
  const tree = stage('write-tree')
  const paths = git('ls-tree', '-r', '--name-only', tree).split('\n')
  verify(paths)
  assert(paths.includes('play.html'), 'Missing direct game link')
  assert(paths.includes('voice.html'), 'Missing new recording link')
  assert(paths.includes('ipad.html'), 'Missing embedded iPad game')
  assert(paths.includes('kids.html'), 'Missing new iPad link')
  assert(paths.includes('sing.html'), 'Missing songbook link')
  assert(paths.includes('ipad.webmanifest'), 'Missing iPad home-screen link')
  assert(paths.includes('lite.html'), 'Missing single-file backup')
  console.log('Verified', paths.length, 'site files for Bubu English', version, 'at', head)
  if (preview) {
    console.log('Dry run complete. No remote changes.')
  } else {
    assert(!git('status', '--porcelain'), 'Commit source changes before publishing.')
    assert(git('branch', '--show-current') === 'main', 'Publish from main.')
    assert(
      git('ls-remote', 'origin', 'refs/heads/main').split(/\s/)[0] === git('rev-parse', 'HEAD'),
      'Push main before publishing.',
    )
    const previous = git('ls-remote', 'origin', ref).split(/\s/)[0]
    if (previous) {
      git('fetch', '--quiet', '--no-tags', 'origin', ref)
      verify(git('ls-tree', '-r', '--name-only', previous).split('\n'))
      const manifest = JSON.parse(git('show', previous + ':manifest.webmanifest'))
      assert(manifest.short_name === 'Bubu English', 'Unexpected site. Check gh-pages before continuing.')
    }
    if (previous && git('rev-parse', previous + '^{tree}') === tree) {
      console.log('The gh-pages branch already contains this build.')
    } else {
      const parents = previous ? ['-p', previous] : []
      const commit = git(
        'commit-tree',
        tree,
        ...parents,
        '-m',
        `Publish Bubu English ${version} from ${head}`,
      )
      git('push', 'origin', commit + ':' + ref)
      console.log('Updated gh-pages at', commit.substring(0, 8), '. Check the Pages build in GitHub.')
    }
  }
} finally {
  rmSync(temporary, { recursive: true, force: true })
}
