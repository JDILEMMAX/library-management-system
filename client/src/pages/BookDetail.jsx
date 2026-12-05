import { useEffect, useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import axios from 'axios'
import {
  ArrowLeft,
  BookX,
  Calendar,
  Hash,
  Layers,
  MessageSquareText,
  RefreshCw,
  ServerCrash,
  Star,
  Tag,
  WifiOff,
} from 'lucide-react'
import AvailabilityPill from '../components/AvailabilityPill'
import BookCover from '../components/BookCover'
import SaveButton from '../components/SaveButton'
import StateMessage from '../components/StateMessage'
import { API_URL, describeError } from '../lib/api'
import { formatDate, getAvailability } from '../lib/book'

const METER_TONES = {
  ok: 'from-emerald-500 to-cyan-400',
  low: 'from-amber-500 to-amber-300',
  out: 'from-rose-500 to-rose-400',
}

function DetailSkeleton() {
  return (
    <div
      aria-busy="true"
      aria-label="Loading book details"
      className="grid gap-8 lg:grid-cols-[22rem_1fr] lg:gap-12"
    >
      <div className="skeleton aspect-[3/4] w-full max-w-sm rounded-3xl" />
      <div className="space-y-5">
        <div className="skeleton h-6 w-28 rounded-full" />
        <div className="skeleton h-12 w-3/4 rounded-xl" />
        <div className="skeleton h-6 w-1/3 rounded-lg" />
        <div className="skeleton h-28 w-full rounded-2xl" />
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[0, 1, 2, 3].map((item) => (
            <div key={item} className="skeleton h-20 rounded-2xl" />
          ))}
        </div>
      </div>
    </div>
  )
}

function Stat({ icon: Icon, label, value, mono = false }) {
  return (
    <div className="glass-inset rounded-2xl p-4">
      <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-widest text-slate-500">
        <Icon className="size-3.5" aria-hidden="true" />
        {label}
      </p>
      <p
        className={`mt-1.5 text-base font-semibold text-slate-100 ${
          mono ? 'break-all font-mono text-sm' : 'truncate'
        }`}
      >
        {value}
      </p>
    </div>
  )
}

function Stars({ rating }) {
  return (
    <div className="flex gap-0.5" role="img" aria-label={`${rating} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((value) => (
        <Star
          key={value}
          className={`size-4 ${value <= rating ? 'fill-amber-400 text-amber-400' : 'text-slate-700'}`}
          aria-hidden="true"
        />
      ))}
    </div>
  )
}

function Reviews({ reviews }) {
  const average =
    reviews.length > 0
      ? reviews.reduce((sum, review) => sum + review.rating, 0) / reviews.length
      : 0

  return (
    <section aria-labelledby="reviews-heading" className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <h2 id="reviews-heading" className="text-2xl font-semibold">
          Reader reviews
        </h2>
        {reviews.length > 0 && (
          <div className="flex items-center gap-2 text-sm text-slate-400">
            <Stars rating={Math.round(average)} />
            <span className="font-mono text-slate-300">{average.toFixed(1)}</span>
            <span>
              ({reviews.length} {reviews.length === 1 ? 'review' : 'reviews'})
            </span>
          </div>
        )}
      </div>

      {reviews.length === 0 ? (
        <div className="glass-inset flex items-center gap-3 rounded-2xl p-5 text-sm text-slate-400">
          <MessageSquareText className="size-5 text-slate-600" aria-hidden="true" />
          No reviews yet for this title.
        </div>
      ) : (
        <ul className="grid gap-3 md:grid-cols-2">
          {reviews.map((review) => (
            <li key={review.id} className="glass rounded-2xl p-5">
              <div className="flex items-center justify-between gap-3">
                <Stars rating={review.rating} />
                <time className="text-xs text-slate-500" dateTime={review.createdAt}>
                  {formatDate(review.createdAt)}
                </time>
              </div>
              {review.comment && (
                <p className="mt-3 text-sm leading-relaxed text-slate-300">
                  {review.comment}
                </p>
              )}
              <p className="mt-3 text-xs font-semibold text-slate-500">
                {review.user?.name ?? 'Anonymous reader'}
              </p>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

export default function BookDetail() {
  const { id } = useParams()
  const navigate = useNavigate()
  const location = useLocation()
  const [attempt, setAttempt] = useState(0)
  const [result, setResult] = useState({ key: null, book: null, error: null })

  const requestKey = `${id}:${attempt}`

  useEffect(() => {
    const controller = new AbortController()

    axios
      .get(`${API_URL}/books/${encodeURIComponent(id)}`, { signal: controller.signal })
      .then((response) => setResult({ key: requestKey, book: response.data, error: null }))
      .catch((error) => {
        if (axios.isCancel(error)) return
        setResult({ key: requestKey, book: null, error: describeError(error) })
      })

    return () => controller.abort()
  }, [id, requestKey])

  // Returns to the exact catalog view the reader came from when there is one
  const goBack = () => {
    if (location.key !== 'default') navigate(-1)
    else navigate('/')
  }

  const backButton = (
    <button
      type="button"
      onClick={goBack}
      className="press group inline-flex items-center gap-2 rounded-xl border border-slate-800 bg-slate-900/60 px-4 py-2.5 text-sm font-semibold text-slate-300 backdrop-blur-md hover:border-cyan-500/40 hover:text-cyan-100"
    >
      <ArrowLeft
        className="size-4 transition-transform group-hover:-translate-x-1"
        aria-hidden="true"
      />
      Back to catalog
    </button>
  )

  const isCurrent = result.key === requestKey
  const { book, error } = isCurrent ? result : { book: null, error: null }

  let content
  if (error) {
    const copy = {
      'not-found': {
        icon: BookX,
        title: 'Book not found',
        description: `We could not find a book with the id "${id}". It may have been removed from the catalog.`,
      },
      network: {
        icon: WifiOff,
        title: 'Cannot reach the library server',
        description: `The catalog API at ${API_URL} did not respond. Check that the backend is running and try again.`,
      },
      'rate-limited': {
        icon: ServerCrash,
        title: 'Too many requests',
        description: 'The server asked us to slow down. Wait a few seconds and try again.',
      },
      server: {
        icon: ServerCrash,
        title: 'The catalog hit a snag',
        description: 'The server returned an unexpected error. Try again in a moment.',
      },
    }[error.kind]

    content = (
      <StateMessage
        role="alert"
        tone="error"
        icon={copy.icon}
        title={copy.title}
        description={copy.description}
        actions={
          error.kind === 'not-found'
            ? [{ label: 'Browse the catalog', onClick: () => navigate('/'), primary: true }]
            : [
                {
                  label: 'Try again',
                  onClick: () => setAttempt((value) => value + 1),
                  icon: RefreshCw,
                  primary: true,
                },
              ]
        }
      />
    )
  } else if (!book) {
    content = <DetailSkeleton />
  } else {
    const availability = getAvailability(book)
    const percent =
      book.totalCopies > 0 ? Math.round((book.availableCopies / book.totalCopies) * 100) : 0
    const reviews = Array.isArray(book.reviews) ? book.reviews : []

    content = (
      <article className="space-y-12">
        <div className="grid gap-8 lg:grid-cols-[22rem_1fr] lg:gap-12">
          <div className="lg:sticky lg:top-24 lg:self-start">
            <div className="relative mx-auto max-w-xs lg:max-w-none">
              <div className="absolute -inset-4 rounded-[2rem] bg-gradient-to-br from-cyan-500/20 via-transparent to-emerald-500/20 blur-2xl" />
              <BookCover
                book={book}
                className="relative rounded-3xl shadow-[0_30px_60px_-20px_rgb(0_0_0/0.9)] ring-1 ring-white/10"
              />
            </div>
          </div>

          <div className="space-y-7">
            <div className="space-y-4">
              {book.genre && (
                <Link
                  to="/"
                  state={{ genreId: book.genre.id }}
                  className="press inline-flex items-center gap-2 rounded-full border border-cyan-500/30 bg-cyan-500/10 px-3.5 py-1.5 text-xs font-semibold uppercase tracking-widest text-cyan-200 hover:bg-cyan-500/20 hover:shadow-glow-cyan"
                  aria-label={`Browse more ${book.genre.name} books`}
                >
                  <Tag className="size-3.5" aria-hidden="true" />
                  {book.genre.name}
                </Link>
              )}
              <h1 className="text-4xl font-semibold leading-[1.05] sm:text-5xl">
                {book.title}
              </h1>
              <p className="text-lg text-slate-400">
                by <span className="font-semibold text-slate-200">{book.author}</span>
              </p>
            </div>

            <div className="glass rounded-3xl p-5 sm:p-6" data-testid="stock-panel">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <AvailabilityPill book={book} size="lg" />
                <p className="font-mono text-sm text-slate-400">{availability.detail}</p>
              </div>
              <div
                className="mt-4 h-2.5 overflow-hidden rounded-full bg-slate-800"
                role="progressbar"
                aria-label="Copies on the shelf"
                aria-valuemin={0}
                aria-valuemax={book.totalCopies}
                aria-valuenow={book.availableCopies}
              >
                <div
                  className={`h-full rounded-full bg-gradient-to-r transition-[width] duration-700 ease-out ${METER_TONES[availability.tone]}`}
                  style={{ width: `${percent}%` }}
                />
              </div>
              <p className="mt-3 text-sm text-slate-400">
                {availability.tone === 'out'
                  ? 'Every copy is on loan right now. Check back once one is returned.'
                  : availability.tone === 'low'
                    ? 'Only one copy remains on the shelf.'
                    : 'Plenty of copies are ready to borrow.'}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <SaveButton book={book} variant="full" />
              <p className="text-sm text-slate-500">
                Saved books collect on your reading list.{' '}
                <Link to="/reading-list" className="font-semibold text-cyan-300 hover:text-cyan-200">
                  Open list
                </Link>
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <Stat icon={Hash} label="ISBN" value={book.isbn} mono />
              <Stat icon={Layers} label="Total copies" value={book.totalCopies} />
              <Stat icon={Layers} label="On shelf" value={book.availableCopies} />
              <Stat icon={Calendar} label="Added" value={formatDate(book.createdAt)} />
            </div>
          </div>
        </div>

        <Reviews reviews={reviews} />
      </article>
    )
  }

  return (
    <div className="space-y-8">
      <div>{backButton}</div>
      {content}
    </div>
  )
}
