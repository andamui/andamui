import type { ComponentType } from "react"

// Development app. Every `*-demo.tsx` file under registry/ appears here through
// its default export.
const modules = import.meta.glob<ComponentType>("../registry/**/*-demo.tsx", {
  eager: true,
  import: "default",
})

const demos = Object.entries(modules).map(([path, Demo]) => ({
  path,
  name: path.replace(/^.*\/|-demo\.tsx$/g, ""),
  Demo,
}))

export function App() {
  return (
    <div className="mx-auto flex min-h-svh max-w-3xl flex-col gap-8 px-4 py-8">
      <h1 className="text-3xl font-bold tracking-tight">andamui</h1>
      <main className="flex flex-col gap-8">
        {demos.length === 0 && <p>No demos yet.</p>}
        {demos.map(({ path, name, Demo }) => (
          <section key={path} className="flex flex-col gap-4">
            <h2 className="text-sm text-muted-foreground">{name}</h2>
            <div className="rounded-lg border p-4">
              <Demo />
            </div>
          </section>
        ))}
      </main>
    </div>
  )
}
