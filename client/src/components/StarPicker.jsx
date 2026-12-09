import { useId, useState } from 'react'
import { Star } from 'lucide-react'
import { RATING_WORDS } from '../lib/reviews'

// Interactive rating built on native radio inputs, so arrow keys, Tab and screen
// readers work without extra code. Hovering previews a value before it is chosen
export default function StarPicker({ value, onChange, disabled = false }) {
  const name = useId()
  const [hover, setHover] = useState(0)
  const shown = hover || value

  return (
    <fieldset disabled={disabled} className="min-w-0">
      <legend className="sr-only">Your rating out of 5 stars</legend>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <div className="flex gap-1" onMouseLeave={() => setHover(0)}>
          {[1, 2, 3, 4, 5].map((star) => (
            <label
              key={star}
              onMouseEnter={() => setHover(star)}
              className="cursor-pointer"
            >
              <input
                type="radio"
                name={name}
                value={star}
                checked={value === star}
                onChange={() => onChange(star)}
                className="peer sr-only"
              />
              <span className="block rounded-lg p-0.5 transition-transform peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-cyan-400 hover:scale-110">
                <Star
                  className={`size-8 transition-colors ${
                    star <= shown ? 'fill-amber-400 text-amber-400' : 'text-slate-600'
                  }`}
                  aria-hidden="true"
                />
              </span>
              <span className="sr-only">
                {star} {star === 1 ? 'star' : 'stars'}, {RATING_WORDS[star]}
              </span>
            </label>
          ))}
        </div>
        <p className="min-w-24 text-sm font-semibold text-slate-400" aria-live="polite">
          {shown ? `${shown} of 5 - ${RATING_WORDS[shown]}` : 'Tap a star to rate'}
        </p>
      </div>
    </fieldset>
  )
}
