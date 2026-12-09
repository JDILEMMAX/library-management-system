export const MAX_COMMENT_LENGTH = 1000

export const RATING_WORDS = {
  1: 'Poor',
  2: 'Fair',
  3: 'Good',
  4: 'Great',
  5: 'Excellent',
}

// Average, count and a per star tally for the summary panel. Pure so it is easy to test
export function summarizeReviews(reviews) {
  const distribution = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 }
  let total = 0
  for (const review of reviews) {
    if (distribution[review.rating] === undefined) continue
    distribution[review.rating] += 1
    total += review.rating
  }
  const count = reviews.length
  return { count, average: count > 0 ? total / count : 0, distribution }
}

// Mirrors the API rules so the form can explain a problem before sending anything
export function validateReview({ rating, comment }) {
  const errors = {}
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
    errors.rating = 'Choose a rating from 1 to 5 stars'
  }
  if (comment.trim().length > MAX_COMMENT_LENGTH) {
    errors.comment = `Keep the comment under ${MAX_COMMENT_LENGTH} characters`
  }
  return errors
}
