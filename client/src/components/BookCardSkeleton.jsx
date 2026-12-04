// Glass placeholder that mirrors the BookCard layout while data loads
export default function BookCardSkeleton() {
  return (
    <div
      aria-hidden="true"
      data-testid="book-skeleton"
      className="glass overflow-hidden rounded-2xl"
    >
      <div className="skeleton aspect-[3/4] w-full" />
      <div className="space-y-3 p-4">
        <div className="skeleton h-5 w-20 rounded-full" />
        <div className="skeleton h-5 w-11/12 rounded-md" />
        <div className="skeleton h-4 w-2/3 rounded-md" />
        <div className="flex items-center justify-between pt-1">
          <div className="skeleton h-4 w-24 rounded-md" />
          <div className="skeleton h-6 w-20 rounded-full" />
        </div>
      </div>
    </div>
  )
}
