import Link from 'next/link';

export default function NotFound() {
  return (
    <div className="min-h-screen bg-canvas text-gray-50 flex items-center justify-center p-8">
      <div className="text-center">
        <p className="text-xl font-extrabold text-red-500">Streamour</p>
        <h1 className="text-2xl font-bold mt-4">That page isn&apos;t here</h1>
        <p className="text-gray-400 mt-2">The show may have been renamed or removed.</p>
        <Link href="/" className="inline-flex items-center h-11 px-5 mt-6 rounded-lg bg-red-600 hover:bg-red-700 font-semibold text-sm">
          Go home
        </Link>
      </div>
    </div>
  );
}
