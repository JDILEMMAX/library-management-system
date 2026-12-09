import { useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import axios from 'axios'
import {
  CheckCircle2,
  Loader2,
  LogIn,
  MessageSquareText,
  Send,
  ShieldCheck,
  Trash2,
} from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { API_URL, apiMessage, authConfig } from '../lib/api'
import { formatDate } from '../lib/book'
import { MAX_COMMENT_LENGTH, summarizeReviews, validateReview } from '../lib/reviews'
import StarPicker from './StarPicker'
import Stars from './Stars'

function RatingSummary({ summary }) {
  const { count, average, distribution } = summary
  return (
    <div
      className="glass grid gap-6 rounded-3xl p-5 sm:grid-cols-[auto_1fr] sm:gap-10 sm:p-6"
      data-testid="rating-summary"
    >
      <div className="flex flex-col items-start justify-center gap-2">
        <p className="font-display text-6xl font-semibold leading-none text-slate-50">
          {count > 0 ? average.toFixed(1) : '-'}
        </p>
        <Stars rating={average} size="size-5" />
        <p className="text-sm text-slate-400">
          {count === 0
            ? 'No ratings yet'
            : `${count} ${count === 1 ? 'rating' : 'ratings'}`}
        </p>
      </div>

      <ul className="space-y-1.5 self-center" aria-label="Ratings by star count">
        {[5, 4, 3, 2, 1].map((star) => {
          const share = count > 0 ? (distribution[star] / count) * 100 : 0
          return (
            <li key={star} className="flex items-center gap-3 text-xs text-slate-400">
              <span className="w-14 shrink-0 whitespace-nowrap font-mono">{star} star</span>
              <div
                className="h-2 flex-1 overflow-hidden rounded-full bg-slate-800"
                role="meter"
                aria-label={`${star} star reviews`}
                aria-valuemin={0}
                aria-valuemax={count}
                aria-valuenow={distribution[star]}
              >
                <div
                  className="h-full rounded-full bg-gradient-to-r from-amber-500 to-amber-300 transition-[width] duration-700 ease-out"
                  style={{ width: `${share}%` }}
                />
              </div>
              <span className="w-6 shrink-0 text-right font-mono">{distribution[star]}</span>
            </li>
          )
        })}
      </ul>
    </div>
  )
}

function ReviewForm({ bookId, bookTitle, token, onCreated }) {
  const [rating, setRating] = useState(0)
  const [comment, setComment] = useState('')
  const [errors, setErrors] = useState({})
  const [serverError, setServerError] = useState('')
  const [busy, setBusy] = useState(false)

  const submit = async (event) => {
    event.preventDefault()
    const found = validateReview({ rating, comment })
    setErrors(found)
    setServerError('')
    if (Object.keys(found).length > 0) return

    setBusy(true)
    try {
      const body = { rating, ...(comment.trim() && { comment: comment.trim() }) }
      const { data } = await axios.post(
        `${API_URL}/books/${bookId}/reviews`,
        body,
        authConfig(token),
      )
      onCreated(data)
    } catch (error) {
      setServerError(
        error.response?.status === 401
          ? 'Your session has expired. Log in again to post a review.'
          : apiMessage(error),
      )
      setBusy(false)
    }
  }

  return (
    <form onSubmit={submit} noValidate className="glass space-y-4 rounded-3xl p-5 sm:p-6">
      <div>
        <h3 className="text-lg font-semibold">Rate {bookTitle}</h3>
        <p className="text-sm text-slate-400">
          Your name appears next to the review. You can post one review per book.
        </p>
      </div>

      <div className="space-y-1.5">
        <StarPicker
          value={rating}
          onChange={(value) => {
            setRating(value)
            setErrors((current) => ({ ...current, rating: undefined }))
          }}
          disabled={busy}
        />
        {errors.rating && (
          <p role="alert" className="text-xs text-rose-300">
            {errors.rating}
          </p>
        )}
      </div>

      <div className="space-y-1.5">
        <label htmlFor="review-comment" className="text-sm font-semibold text-slate-300">
          Comment <span className="font-normal text-slate-500">(optional)</span>
        </label>
        <textarea
          id="review-comment"
          value={comment}
          onChange={(event) => {
            setComment(event.target.value)
            setErrors((current) => ({ ...current, comment: undefined }))
          }}
          rows={3}
          disabled={busy}
          placeholder="What did you think of it?"
          aria-invalid={Boolean(errors.comment)}
          className="w-full resize-y rounded-xl border border-slate-800 bg-slate-950/50 px-4 py-3 text-sm text-slate-100 placeholder:text-slate-600 focus:border-cyan-500/60 focus:outline-none focus:ring-2 focus:ring-cyan-500/30 disabled:opacity-60"
        />
        <div className="flex items-center justify-between gap-3 text-xs">
          <span role={errors.comment ? 'alert' : undefined} className="text-rose-300">
            {errors.comment}
          </span>
          <span
            className={`font-mono ${
              comment.length > MAX_COMMENT_LENGTH ? 'text-rose-300' : 'text-slate-500'
            }`}
          >
            {comment.length}/{MAX_COMMENT_LENGTH}
          </span>
        </div>
      </div>

      {serverError && (
        <p
          role="alert"
          className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-200"
        >
          {serverError}
        </p>
      )}

      <button
        type="submit"
        disabled={busy}
        className="press inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-cyan-500 to-emerald-500 px-5 py-2.5 text-sm font-bold text-slate-950 hover:shadow-glow-cyan disabled:pointer-events-none disabled:opacity-70"
      >
        {busy ? (
          <Loader2 className="size-4 animate-spin" aria-hidden="true" />
        ) : (
          <Send className="size-4" aria-hidden="true" />
        )}
        {busy ? 'Posting' : 'Post review'}
      </button>
    </form>
  )
}

function ReviewCard({ review, canDelete, isOwn, deleting, onDelete }) {
  const [confirming, setConfirming] = useState(false)

  return (
    <li
      className={`glass rounded-2xl p-5 ${isOwn ? 'ring-1 ring-cyan-500/40' : ''}`}
      data-testid="review-card"
    >
      <div className="flex items-center justify-between gap-3">
        <Stars rating={review.rating} />
        <time className="text-xs text-slate-500" dateTime={review.createdAt}>
          {formatDate(review.createdAt)}
        </time>
      </div>
      {review.comment && (
        <p className="mt-3 break-words text-sm leading-relaxed text-slate-300">
          {review.comment}
        </p>
      )}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs font-semibold text-slate-500">
          {review.user?.name ?? 'Anonymous reader'}
          {isOwn && <span className="ml-2 text-cyan-300">You</span>}
        </p>

        {canDelete &&
          (confirming ? (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onDelete(review.id)}
                disabled={deleting}
                className="press inline-flex items-center gap-1.5 rounded-lg border border-rose-500/50 bg-rose-500/15 px-2.5 py-1 text-xs font-semibold text-rose-100 hover:bg-rose-500/25 disabled:opacity-60"
              >
                {deleting ? (
                  <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <Trash2 className="size-3.5" aria-hidden="true" />
                )}
                Confirm delete
              </button>
              <button
                type="button"
                onClick={() => setConfirming(false)}
                disabled={deleting}
                className="press rounded-lg border border-slate-700 px-2.5 py-1 text-xs font-semibold text-slate-300 hover:border-slate-500"
              >
                Keep
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirming(true)}
              aria-label={`Delete review by ${review.user?.name ?? 'this reader'}`}
              className="press inline-flex items-center gap-1.5 rounded-lg border border-slate-700 px-2.5 py-1 text-xs font-semibold text-slate-400 hover:border-rose-500/50 hover:text-rose-200"
            >
              {isOwn ? (
                <Trash2 className="size-3.5" aria-hidden="true" />
              ) : (
                <ShieldCheck className="size-3.5" aria-hidden="true" />
              )}
              {isOwn ? 'Delete' : 'Moderate'}
            </button>
          ))}
      </div>
    </li>
  )
}

// Rating summary, review form and the list of reviews for one book. The parent owns
// the data, so a post or a delete updates the list without reloading the page
export default function ReviewsSection({ bookId, bookTitle, reviews, onCreated, onDeleted }) {
  const location = useLocation()
  const { isAuthenticated, isChecking, token, user } = useAuth()
  const [deletingId, setDeletingId] = useState(null)
  const [deleteError, setDeleteError] = useState('')

  const summary = summarizeReviews(reviews)
  const own = user ? reviews.find((review) => review.userId === user.id) : undefined
  const isLibrarian = user?.role === 'LIBRARIAN'

  const remove = async (id) => {
    setDeletingId(id)
    setDeleteError('')
    try {
      await axios.delete(`${API_URL}/reviews/${id}`, authConfig(token))
      onDeleted(id)
    } catch (error) {
      // A review someone else already removed is gone either way
      if (error.response?.status === 404) onDeleted(id)
      else setDeleteError(apiMessage(error))
    } finally {
      setDeletingId(null)
    }
  }

  let compose
  if (isChecking) {
    compose = <div className="skeleton h-32 rounded-3xl" aria-label="Checking your session" />
  } else if (!isAuthenticated) {
    compose = (
      <div className="glass flex flex-wrap items-center justify-between gap-4 rounded-3xl p-5 sm:p-6">
        <div>
          <h3 className="text-lg font-semibold">Share your rating</h3>
          <p className="text-sm text-slate-400">Log in to rate this book and leave a review.</p>
        </div>
        <Link
          to="/login"
          state={{ from: location }}
          className="press inline-flex items-center gap-2 rounded-xl border border-cyan-500/40 bg-cyan-500/10 px-4 py-2.5 text-sm font-semibold text-cyan-100 hover:bg-cyan-500/20 hover:shadow-glow-cyan"
        >
          <LogIn className="size-4" aria-hidden="true" />
          Log in to review
        </Link>
      </div>
    )
  } else if (own) {
    compose = (
      <div className="glass-inset flex items-center gap-3 rounded-2xl p-5 text-sm text-slate-300">
        <CheckCircle2 className="size-5 shrink-0 text-emerald-400" aria-hidden="true" />
        You rated this book {own.rating} out of 5. Delete your review below to post a new one.
      </div>
    )
  } else {
    compose = (
      <ReviewForm bookId={bookId} bookTitle={bookTitle} token={token} onCreated={onCreated} />
    )
  }

  return (
    <section aria-labelledby="reviews-heading" className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <h2 id="reviews-heading" className="text-2xl font-semibold">
          Reader reviews
        </h2>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <RatingSummary summary={summary} />
        {compose}
      </div>

      {deleteError && (
        <p
          role="alert"
          className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-200"
        >
          {deleteError}
        </p>
      )}

      {reviews.length === 0 ? (
        <div className="glass-inset flex items-center gap-3 rounded-2xl p-5 text-sm text-slate-400">
          <MessageSquareText className="size-5 text-slate-600" aria-hidden="true" />
          No reviews yet for this title.
        </div>
      ) : (
        <ul className="grid gap-3 md:grid-cols-2">
          {reviews.map((review) => {
            const isOwn = Boolean(user) && review.userId === user.id
            return (
              <ReviewCard
                key={review.id}
                review={review}
                isOwn={isOwn}
                canDelete={isOwn || isLibrarian}
                deleting={deletingId === review.id}
                onDelete={remove}
              />
            )
          })}
        </ul>
      )}
    </section>
  )
}
