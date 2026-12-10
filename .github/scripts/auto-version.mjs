import { execFileSync } from 'node:child_process'
import fs from 'node:fs'

function git(args) {
  return execFileSync('git', args, { encoding: 'utf8' }).trim()
}

function setOutput(name, value) {
  const outFile = process.env.GITHUB_OUTPUT
  if (outFile) {
    fs.appendFileSync(outFile, `${name}=${value}\n`)
  }
}

const tagsOutput = git(['tag', '-l', 'v*.*.*', '--sort=-v:refname'])
const existingTags = tagsOutput ? tagsOutput.split(/\r?\n/).filter(Boolean) : []
const latestTag = existingTags[0] || ''

const logRange = latestTag ? `${latestTag}..HEAD` : 'HEAD'
const rawSubjects = git(['log', logRange, '--pretty=format:%s'])
const commits = rawSubjects
  ? rawSubjects
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter((line) => line && !line.startsWith('chore(release):'))
  : []

if (latestTag && commits.length === 0) {
  console.log(`No new non-release commits since ${latestTag}. Skipping tag.`)
  setOutput('created', 'false')
  process.exit(0)
}

const pkgBefore = JSON.parse(fs.readFileSync('package.json', 'utf8'))
let nextVersion = pkgBefore.version || '0.1.0'

if (!latestTag) {
  // First tag: keep existing package.json version (defaults to 0.1.0)
  if (!pkgBefore.version || pkgBefore.version === '0.0.0') {
    execFileSync('npm', ['version', '0.1.0', '--no-git-tag-version'], {
      stdio: 'inherit',
    })
    nextVersion = '0.1.0'
  }
} else {
  let bump = 'patch'
  if (
    commits.some(
      (msg) => /BREAKING CHANGE/i.test(msg) || /^[a-z]+(\([^)]+\))?!:/.test(msg)
    )
  ) {
    bump = 'major'
  } else if (commits.some((msg) => /^feat(\([^)]+\))?:/.test(msg))) {
    bump = 'minor'
  }

  execFileSync('npm', ['version', bump, '--no-git-tag-version'], {
    stdio: 'inherit',
  })

  const pkgAfter = JSON.parse(fs.readFileSync('package.json', 'utf8'))
  nextVersion = pkgAfter.version
}

const nextTag = `v${nextVersion}`
const dateStr = new Date().toISOString().slice(0, 10)
const changelogPath = 'CHANGELOG.md'
const existingChangelog = fs.existsSync(changelogPath)
  ? fs.readFileSync(changelogPath, 'utf8')
  : '# Changelog\n\n## [Unreleased]\n'

if (!existingChangelog.includes(`## [${nextVersion}]`)) {
  const bulletLines =
    commits.length > 0
      ? commits.map((c) => `- ${c}`).join('\n')
      : '- Initial release'

  const releaseSection = `## [${nextVersion}] - ${dateStr}\n\n${bulletLines}\n`
  const updatedChangelog = existingChangelog.includes('## [Unreleased]')
    ? existingChangelog.replace(
        '## [Unreleased]',
        `## [Unreleased]\n\n${releaseSection}`
      )
    : `${existingChangelog.trimEnd()}\n\n${releaseSection}`

  fs.writeFileSync(changelogPath, updatedChangelog)
}

const dirtyStatus = git(['status', '--porcelain'])
if (dirtyStatus) {
  const filesToStage = ['package.json', 'CHANGELOG.md']
  if (fs.existsSync('package-lock.json')) {
    filesToStage.push('package-lock.json')
  }
  git(['add', ...filesToStage])
  git(['commit', '-m', `chore(release): ${nextTag} [skip ci]`])
}

git(['tag', '-a', nextTag, '-m', `Release ${nextTag}`])

console.log(`Created annotated tag ${nextTag}`)
setOutput('created', 'true')
setOutput('tag', nextTag)
setOutput('version', nextVersion)
