// Checks a pull request title against Conventional Commits.
// The title becomes the commit message on main.
const TYPES = [
  "build",
  "chore",
  "ci",
  "docs",
  "feat",
  "fix",
  "perf",
  "refactor",
  "revert",
  "style",
  "test",
]
const PATTERN = new RegExp(
  `^(?:${TYPES.join("|")})(?:\\([a-z0-9][a-z0-9-]*\\))?!?: \\S.*$`
)

const title = process.env.PR_TITLE ?? process.argv[2] ?? ""

if (!PATTERN.test(title)) {
  console.error(`Invalid pull request title: ${JSON.stringify(title)}\n`)
  console.error("Expected: <type>(<optional scope>): <description>")
  console.error(`Types: ${TYPES.join(", ")}`)
  process.exit(1)
}
console.log(`✓ ${title}`)
