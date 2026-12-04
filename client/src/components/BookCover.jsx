import { useState } from 'react'
import { BookOpen } from 'lucide-react'
import { getCoverTheme, getInitials } from '../lib/book'

// Real cover when available, otherwise a generated gradient jacket
export default function BookCover({
  book,
  className = '',
  compact = false,
  decorative = false,
}) {
  const [failedSrc, setFailedSrc] = useState(null)
  const showImage = Boolean(book.coverImage) && failedSrc !== book.coverImage
  const theme = getCoverTheme(book)

  return (
    <div
      className={`relative aspect-[3/4] overflow-hidden bg-slate-900 ${className}`}
    >
      {showImage ? (
        <img
          src={book.coverImage}
          alt={decorative ? '' : `Cover of ${book.title}`}
          loading="lazy"
          onError={() => setFailedSrc(book.coverImage)}
          className="h-full w-full object-cover"
        />
      ) : (
        <div
          {...(decorative
            ? { 'aria-hidden': true }
            : { role: 'img', 'aria-label': `Generated cover for ${book.title}` })}
          className={`absolute inset-0 bg-gradient-to-br ${theme.gradient}`}
        >
          <div
            className={`absolute -right-10 -top-10 size-40 rounded-full blur-3xl ${theme.glow}`}
          />
          <div className="absolute inset-y-0 left-0 w-3 bg-black/25 shadow-[inset_-1px_0_0_rgb(255_255_255/0.08)]" />
          <div className="absolute inset-x-5 top-[3.75rem] h-px bg-white/15" />
          <div className="absolute inset-x-5 top-[4.25rem] h-px bg-white/10" />
          <div className="flex h-full flex-col items-center justify-center gap-2 px-6">
            <BookOpen
              className={`${compact ? 'size-6' : 'size-8'} ${theme.ink} opacity-70`}
              strokeWidth={1.5}
              aria-hidden="true"
            />
            <span
              className={`font-display font-semibold tracking-wider ${theme.ink} ${
                compact ? 'text-2xl' : 'text-4xl'
              }`}
            >
              {getInitials(book.title)}
            </span>
          </div>
        </div>
      )}
      <div className="pointer-events-none absolute inset-0 ring-1 ring-inset ring-white/5" />
    </div>
  )
}
