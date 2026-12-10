import { Star } from 'lucide-react'

// Read only row of five stars. A fractional rating such as 4.5 fills the last star
// partly, so an average never looks higher than it is
export default function Stars({ rating, size = 'size-4' }) {
  const label = Number.isInteger(rating) ? rating : rating.toFixed(1)
  return (
    <div className="flex gap-0.5" role="img" aria-label={`${label} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((value) => {
        const fill = Math.min(1, Math.max(0, rating - (value - 1)))
        return (
          <span key={value} className={`relative inline-block ${size}`} aria-hidden="true">
            <Star className={`absolute inset-0 ${size} text-slate-700`} />
            <span
              className="absolute inset-y-0 left-0 overflow-hidden"
              style={{ width: `${fill * 100}%` }}
            >
              <Star className={`${size} max-w-none fill-amber-400 text-amber-400`} />
            </span>
          </span>
        )
      })}
    </div>
  )
}
