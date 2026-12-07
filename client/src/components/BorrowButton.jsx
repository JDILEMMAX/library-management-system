import { useState } from 'react'
import axios from 'axios'
import { HandHelping, Loader2 } from 'lucide-react'
import { API_URL, apiMessage, authConfig } from '../lib/api'
import { isOpen } from '../lib/borrow'
import StatusBadge from './StatusBadge'

// "Request to borrow" for one saved book. Once a request is open the button gives way
// to its live status, so a patron can never queue the same title twice from here
export default function BorrowButton({ book, requests, token, onChanged }) {
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')

  const open = requests?.find((request) => request.bookId === book.id && isOpen(request))

  const submit = async () => {
    setBusy(true)
    setMessage('')
    try {
      await axios.post(`${API_URL}/borrow-requests`, { bookId: book.id }, authConfig(token))
      onChanged()
    } catch (error) {
      setMessage(apiMessage(error))
    } finally {
      setBusy(false)
    }
  }

  if (open) {
    return (
      <div className="flex flex-wrap items-center gap-2 text-sm text-slate-400">
        <StatusBadge status={open.status} />
        <span>See your requests below</span>
      </div>
    )
  }

  return (
    <div className="space-y-1.5">
      <button
        type="button"
        onClick={submit}
        disabled={busy || !requests}
        aria-label={`Request to borrow ${book.title}`}
        className="press inline-flex items-center gap-2 rounded-xl border border-cyan-500/40 bg-cyan-500/10 px-3.5 py-2 text-sm font-semibold text-cyan-100 hover:bg-cyan-500/20 hover:shadow-glow-cyan disabled:pointer-events-none disabled:opacity-60"
      >
        {busy ? (
          <Loader2 className="size-4 animate-spin" aria-hidden="true" />
        ) : (
          <HandHelping className="size-4" aria-hidden="true" />
        )}
        Request to borrow
      </button>
      {message && (
        <p role="alert" className="text-xs text-rose-300">
          {message}
        </p>
      )}
    </div>
  )
}
