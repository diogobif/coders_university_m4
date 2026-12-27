export function App() {
  return (
    <>
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:start-4 focus:top-4 focus:z-10 focus:rounded-md focus:bg-primary focus:px-4 focus:py-2 focus:font-medium focus:text-primary-foreground"
      >
        Skip to main content
      </a>
      <main
        id="main-content"
        className="flex min-h-dvh items-center justify-center overflow-x-hidden px-6 py-12"
      >
        <h1 className="text-balance text-center text-5xl font-semibold tracking-tight sm:text-6xl md:text-7xl">
          Hello World
        </h1>
      </main>
    </>
  );
}
