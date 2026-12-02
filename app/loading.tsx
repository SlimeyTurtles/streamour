// Shown at once while a page's data is on its way, so a tap always answers.
export default function Loading() {
  return (
    <div className="min-h-screen bg-canvas">
      <div className="h-14 border-b border-gray-800" />
      <div className="mx-auto max-w-[90rem] px-4 sm:px-6 py-5 sm:py-8" role="status" aria-label="Loading">
        <div className="rounded-2xl bg-gray-900 h-48 sm:h-64" />
        <div className="h-5 w-40 rounded bg-gray-900 mt-8" />
        <div className="flex gap-3 mt-3 overflow-hidden">
          {Array.from({ length: 8 }, (_, i) => (
            <div key={i} className="w-[132px] sm:w-44 shrink-0 aspect-[2/3] rounded-lg bg-gray-900" />
          ))}
        </div>
      </div>
    </div>
  );
}
