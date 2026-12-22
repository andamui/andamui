// Installs registry items into a fresh consumer app and type-checks the result.
//
//   pnpm registry:install                 every item
//   pnpm registry:install --since <ref>   items affected since <ref>
//   pnpm registry:install <name>...       the named items
//
// Run after `pnpm registry:build`. Each item is installed on its own, so an
// undeclared registry dependency surfaces as a type error.
import { spawn } from "node:child_process"
import {
  existsSync,
  mkdtempSync,
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs"
import { createServer, type Server } from "node:http"
import type { AddressInfo } from "node:net"
import os from "node:os"
import path from "node:path"
import { parseArgs } from "node:util"

const ROOT = path.resolve(import.meta.dirname, "..")
const OUTPUT = path.join(ROOT, "public/r")
const SHADCN = path.join(ROOT, "node_modules/shadcn/dist/index.js")
const NAMESPACE = "@andamui"

// A change to the test harness or the toolchain affects every item.
const HARNESS = [
  ".github/",
  "scripts/",
  ".node-version",
  "package.json",
  "pnpm-lock.yaml",
]

type Item = { name: string; registryDependencies?: string[] }

/** Runs a command and returns its output. Throws with the output on failure. */
function run(
  command: string,
  args: string[],
  cwd: string,
  shell = false
): Promise<string> {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      cwd,
      shell,
      stdio: ["ignore", "pipe", "pipe"],
      env: {
        ...process.env,
        CI: "1",
        // The shadcn CLI picks the package manager from this variable.
        npm_config_user_agent: "pnpm/10",
      },
    })
    let output = ""
    child.stdout.on("data", (chunk) => (output += chunk))
    child.stderr.on("data", (chunk) => (output += chunk))
    child.on("error", reject)
    child.on("close", (code) =>
      code === 0
        ? resolve(output)
        : reject(new Error(`${command} exited with ${code}\n${output.trim()}`))
    )
  })
}

const git = (args: string[], cwd: string) => run("git", args, cwd)
const shadcn = (args: string[], cwd: string) =>
  run(process.execPath, [SHADCN, ...args], cwd)

function readItems(directory: string): Map<string, { item: Item; raw: string }> {
  const catalog = JSON.parse(
    readFileSync(path.join(directory, "registry.json"), "utf8")
  ) as { items: Item[] }
  return new Map(
    catalog.items.map(({ name }) => {
      const raw = readFileSync(path.join(directory, `${name}.json`), "utf8")
      return [name, { item: JSON.parse(raw) as Item, raw }]
    })
  )
}

/** Items whose built output differs from <ref>, plus their dependents. */
async function affectedSince(ref: string, temp: string): Promise<string[]> {
  const current = readItems(OUTPUT)
  const changed = (await git(["diff", "--name-only", ref], ROOT))
    .split("\n")
    .filter(Boolean)
  if (changed.some((file) => HARNESS.some((prefix) => file.startsWith(prefix)))) {
    console.log(`The test harness changed since ${ref}: testing every item.`)
    return [...current.keys()]
  }

  const source = path.join(temp, "base")
  const output = path.join(temp, "base-output")
  mkdirSync(source)
  await git(["archive", "--output", path.join(temp, "base.tar"), ref], ROOT)
  await run("tar", ["-xf", "../base.tar"], source)
  await shadcn(["build", "--output", output], source)
  const previous = readItems(output)

  const affected = new Set(
    [...current]
      .filter(([name, { raw }]) => previous.get(name)?.raw !== raw)
      .map(([name]) => name)
  )
  // A Set visits entries added during iteration, so this reaches every level.
  for (const name of affected) {
    for (const [dependent, { item }] of current) {
      if (item.registryDependencies?.includes(`${NAMESPACE}/${name}`)) {
        affected.add(dependent)
      }
    }
  }
  return [...affected]
}

function serveRegistry(): Promise<Server> {
  const server = createServer((request, response) => {
    const name = /^\/r\/([\w-]+\.json)$/.exec(request.url ?? "")?.[1]
    const file = name && path.join(OUTPUT, name)
    if (!file || !existsSync(file)) {
      response.writeHead(404).end()
      return
    }
    response
      .writeHead(200, { "content-type": "application/json" })
      .end(readFileSync(file))
  })
  return new Promise((resolve) =>
    server.listen(0, "127.0.0.1", () => resolve(server))
  )
}

async function createApp(temp: string, port: number): Promise<string> {
  await shadcn(
    ["init", "--defaults", "--yes", "--no-monorepo", "--name", "app"],
    temp
  )
  const app = path.join(temp, "app")

  const configPath = path.join(app, "components.json")
  const config = JSON.parse(readFileSync(configPath, "utf8"))
  config.registries = {
    ...config.registries,
    [NAMESPACE]: `http://127.0.0.1:${port}/r/{name}.json`,
  }
  writeFileSync(configPath, JSON.stringify(config, null, 2))

  if (!existsSync(path.join(app, ".git"))) await git(["init"], app)
  await git(["add", "--all"], app)
  await git(
    [
      "-c",
      "user.name=registry-test",
      "-c",
      "user.email=registry-test@localhost",
      "-c",
      "commit.gpgsign=false",
      "commit",
      "--quiet",
      "--no-verify",
      "--message",
      "baseline",
    ],
    app
  )
  await typecheck(app)
  return app
}

const typecheck = (app: string) =>
  run(
    process.execPath,
    [path.join(app, "node_modules/typescript/bin/tsc"), "--noEmit"],
    app
  )

/** Returns the app to its baseline, npm packages included. */
async function resetApp(app: string): Promise<void> {
  await git(["reset", "--quiet", "--hard"], app)
  await git(["clean", "--quiet", "--force", "-d"], app)
  // pnpm is a .cmd shim on Windows, which only a shell can start.
  await run("pnpm install --prefer-offline", [], app, true)
}

async function main(): Promise<void> {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: { since: { type: "string" } },
  })
  if (!existsSync(path.join(OUTPUT, "registry.json"))) {
    throw new Error("public/r not found. Run `pnpm registry:build`.")
  }

  const temp = mkdtempSync(path.join(os.tmpdir(), "andamui-install-"))
  let server: Server | undefined
  try {
    const all = [...readItems(OUTPUT).keys()]
    const names = values.since
      ? await affectedSince(values.since, temp)
      : positionals.length > 0
        ? positionals
        : all
    if (names.length === 0) {
      console.log("✓ No registry items to test")
      return
    }

    console.log(`Testing ${names.length} of ${all.length}: ${names.join(", ")}`)
    server = await serveRegistry()
    const app = await createApp(temp, (server.address() as AddressInfo).port)
    console.log("✓ Consumer app created")

    const failed: string[] = []
    for (const [index, name] of names.entries()) {
      if (index > 0) await resetApp(app)
      try {
        await shadcn(["add", `${NAMESPACE}/${name}`, "--yes", "--overwrite"], app)
        await typecheck(app)
        console.log(`✓ ${name}`)
      } catch (error) {
        failed.push(name)
        console.error(`✗ ${name}\n${(error as Error).message}\n`)
      }
    }
    if (failed.length > 0) {
      throw new Error(`Install failed for: ${failed.join(", ")}`)
    }
  } finally {
    server?.close()
    rmSync(temp, { recursive: true, force: true, maxRetries: 5 })
  }
}

main().catch((error: Error) => {
  console.error(error.message)
  process.exitCode = 1
})
