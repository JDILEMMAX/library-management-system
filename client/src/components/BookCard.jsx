import { Link } from 'react-router-dom'
import AvailabilityPill from './AvailabilityPill'
import BookCover from './BookCover'

export default function BookCard({ book, index = 0 }) {
  return (
    <Link
      to={`/books/${book.id}`}
      data-testid="book-card"
      style={{ animationDelay: `${Math.min(index, 11) * 45}ms` }}
      className="glass group flex flex-col overflow-hidden rounded-2xl transition-all duration-300 ease-out animate-fade-up hover:-translate-y-1.5 hover:border-cyan-500/40 hover:shadow-glow-cyan active:translate-y-0 active:scale-[0.985]"
    >
      <div className="relative overflow-hidden">
        <BookCover
          book={book}
          compact
          decorative
          className="transition-transform duration-500 ease-out group-hover:scale-105"
        />
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-slate-950/80 to-transparent" />
        {book.genre && (
          <span className="absolute left-3 top-3 rounded-full border border-white/10 bg-slate-950/70 px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wider text-cyan-200 backdrop-blur-md">
            {book.genre.name}
          </span>
        )}
      </div>

      <div className="flex flex-1 flex-col gap-1 p-3.5 sm:p-4">
        <h3 className="line-clamp-2 text-base font-semibold leading-snug transition-colors group-hover:text-cyan-100 sm:text-lg">
          {book.title}
        </h3>
        <p className="truncate text-sm text-slate-400">{book.author}</p>

        <div className="mt-auto flex flex-col gap-2.5 pt-3">
          <p className="truncate font-mono text-[11px] tracking-wide text-slate-500">
            <span className="hidden sm:inline">ISBN </span>
            {book.isbn}
          </p>
          <div>
            <AvailabilityPill book={book} />
          </div>
        </div>
      </div>
    </Link>
  )
}
