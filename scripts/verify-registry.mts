// Verifies the built registry in public/r. Run after `pnpm registry:build`.
import { existsSync, readFileSync, readdirSync } from "node:fs"
import path from "node:path"
import ts from "typescript"

const ROOT = path.resolve(import.meta.dirname, "..")
const OUTPUT = path.join(ROOT, "public/r")

const NAMESPACE = "@andamui/"

// Packages that every consumer project already has.
const FRAMEWORK_PACKAGES = new Set(["react", "react-dom"])

// Import paths that the shadcn CLI creates in every consumer project.
const CONSUMER_PATHS = new Set(["@/lib/utils"])

// The shadcn CLI rewrites `@/registry/...` paths that contain one of these
// folders to the matching alias of the consumer project.
const REWRITTEN_PATH =
  /^@\/registry\/(?:[^/]+\/)+(?:ui|components|lib|hooks)\/[^/]+/

const SCRIPT_FILE = /\.(?:[cm]?[jt]s|[jt]sx)$/
const MODULE_SUFFIXES = ["", ".ts", ".tsx", ".js", ".jsx", ".css", ".json"]

type RegistryFile = { path?: unknown; content?: unknown; type?: unknown }

const errors: string[] = []

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

function isFilled(value: unknown): value is string {
  return typeof value === "string" && value.trim() !== ""
}

function readJson(file: string): Record<string, unknown> | undefined {
  try {
    const value: unknown = JSON.parse(
      readFileSync(path.join(OUTPUT, file), "utf8")
    )
    if (isRecord(value)) return value
    errors.push(`${file}: expected a JSON object`)
  } catch (error) {
    errors.push(`${file}: ${(error as Error).message}`)
  }
}

/** Every module a source file imports, whichever syntax it uses. */
function importsOf(filePath: string, content: string): string[] {
  if (filePath.endsWith(".css")) {
    return [...content.matchAll(/@import\s+(?:url\()?["']([^"']+)["']/g)].map(
      (match) => match[1]
    )
  }
  if (!SCRIPT_FILE.test(filePath)) return []

  const found: string[] = []
  const add = (node: ts.Node | undefined) => {
    if (node && ts.isStringLiteralLike(node)) found.push(node.text)
  }
  const visit = (node: ts.Node): void => {
    if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) {
      add(node.moduleSpecifier)
    } else if (ts.isImportTypeNode(node) && ts.isLiteralTypeNode(node.argument)) {
      add(node.argument.literal)
    } else if (
      ts.isCallExpression(node) &&
      (node.expression.kind === ts.SyntaxKind.ImportKeyword ||
        (ts.isIdentifier(node.expression) && node.expression.text === "require"))
    ) {
      add(node.arguments[0])
    }
    ts.forEachChild(node, visit)
  }
  visit(ts.createSourceFile(filePath, content, ts.ScriptTarget.Latest, true))
  return found
}

/** `@scope/name/sub` and `@scope/name@^1` both become `@scope/name`. */
function packageName(specifier: string): string {
  const parts = specifier.split("/")
  const name = specifier.startsWith("@")
    ? parts.slice(0, 2).join("/")
    : parts[0]
  return name.replace(/(?<=.)@.*$/, "")
}

function checkImport(
  specifier: string,
  file: string,
  itemFiles: Set<string>,
  dependencies: Set<string>
): string | undefined {
  if (specifier.startsWith(".")) {
    const target = path.posix.join(path.posix.dirname(file), specifier)
    const resolves = MODULE_SUFFIXES.some((suffix) =>
      itemFiles.has(target + suffix)
    )
    return resolves
      ? undefined
      : `imports "${specifier}", which the item does not ship`
  }

  if (specifier.startsWith("@/")) {
    if (CONSUMER_PATHS.has(specifier)) return
    const source = path.join(ROOT, specifier.slice(2))
    if (
      REWRITTEN_PATH.test(specifier) &&
      MODULE_SUFFIXES.some((suffix) => existsSync(source + suffix))
    ) {
      return
    }
    return `imports "${specifier}", which does not resolve in a consumer project`
  }

  const name = packageName(specifier)
  if (FRAMEWORK_PACKAGES.has(name) || dependencies.has(name)) return
  return `imports "${name}", which is missing from the item's dependencies`
}

/**
 * Items of this registry are referenced through its namespace. The consumer's
 * components.json resolves the namespace, so a pinned version covers them too.
 */
function checkRegistryDependency(dependency: string): string | undefined {
  if (dependency.startsWith(NAMESPACE)) {
    return names.includes(dependency.slice(NAMESPACE.length))
      ? undefined
      : `depends on "${dependency}", which is not in the registry`
  }
  if (names.includes(dependency)) {
    return `depends on "${dependency}". Write "${NAMESPACE}${dependency}".`
  }
  // A plain name is an item of shadcn/ui.
  if (/^[a-z0-9-]+$/.test(dependency)) return
  return `depends on "${dependency}". Use an item of shadcn/ui or of this registry.`
}

function verifyItem(name: string): void {
  const file = `${name}.json`
  const item = readJson(file)
  if (!item) return

  const report = (message: string) => errors.push(`${file}: ${message}`)

  for (const field of ["$schema", "name", "type", "title", "description"]) {
    if (!isFilled(item[field])) report(`"${field}" is missing or empty`)
  }
  if (item.name !== name) report(`"name" is "${String(item.name)}"`)

  const list = (field: "dependencies" | "registryDependencies"): string[] => {
    const value = item[field]
    if (value === undefined) return []
    if (Array.isArray(value) && value.every(isFilled)) return value
    report(`"${field}" must be an array of non-empty strings`)
    return []
  }
  const dependencies = new Set(list("dependencies").map(packageName))
  for (const dependency of list("registryDependencies")) {
    const problem = checkRegistryDependency(dependency)
    if (problem) report(problem)
  }

  const files = item.files
  if (!Array.isArray(files) || files.length === 0) {
    report(`"files" is missing or empty`)
    return
  }

  const itemFiles = new Set(
    (files as RegistryFile[]).map((entry) => String(entry?.path))
  )
  for (const entry of files as RegistryFile[]) {
    if (!isRecord(entry) || !isFilled(entry.path) || !isFilled(entry.type)) {
      report(`a file entry has no "path" or "type"`)
      continue
    }
    if (!isFilled(entry.content)) {
      report(`${entry.path} has no content`)
      continue
    }
    for (const specifier of new Set(importsOf(entry.path, entry.content))) {
      const problem = checkImport(
        specifier,
        entry.path,
        itemFiles,
        dependencies
      )
      if (problem) report(`${entry.path} ${problem}`)
    }
  }
}

if (!existsSync(path.join(OUTPUT, "registry.json"))) {
  console.error("public/r/registry.json not found. Run `pnpm registry:build`.")
  process.exit(1)
}

const catalog = readJson("registry.json")
const items = catalog?.items
if (catalog && !Array.isArray(items)) {
  errors.push(`registry.json: "items" must be an array`)
}

const names = Array.isArray(items)
  ? items.map((item: unknown) => String(isRecord(item) ? item.name : item))
  : []
for (const name of names) verifyItem(name)

for (const file of readdirSync(OUTPUT)) {
  const name = path.basename(file, ".json")
  if (file !== "registry.json" && !names.includes(name)) {
    errors.push(`${file}: not listed in registry.json. Delete public/r and rebuild.`)
  }
}

if (errors.length > 0) {
  console.error(`Registry verification failed:\n`)
  for (const error of errors) console.error(`  ✗ ${error}`)
  process.exit(1)
}
console.log(`✓ ${names.length} registry items verified`)
