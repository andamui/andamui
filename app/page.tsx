import registry from "@/registry.json"

type CatalogItem = { name: string; title: string; description: string }

const items: CatalogItem[] = registry.items

export default function Home() {
  return (
    <div className="mx-auto flex min-h-svh max-w-3xl flex-col gap-8 px-4 py-8">
      <header className="flex flex-col gap-1">
        <h1 className="text-3xl font-bold tracking-tight">andamui</h1>
        <p className="text-muted-foreground">
          Reusable components built on open standards.
        </p>
      </header>
      <main>
        {items.length === 0 ? (
          <p>No components published yet.</p>
        ) : (
          <ul className="flex flex-col gap-4">
            {items.map((item) => (
              <li key={item.name} className="rounded-lg border p-4">
                <h2 className="font-medium">{item.title}</h2>
                <p className="text-sm text-muted-foreground">
                  {item.description}
                </p>
              </li>
            ))}
          </ul>
        )}
      </main>
    </div>
  )
}
