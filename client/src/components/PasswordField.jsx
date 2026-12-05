import { useState } from 'react'
import { Eye, EyeOff, LockKeyhole } from 'lucide-react'
import FormField from './FormField'

// Password input with a reveal toggle
export default function PasswordField({ label = 'Password', ...props }) {
  const [visible, setVisible] = useState(false)

  return (
    <FormField
      {...props}
      label={label}
      type={visible ? 'text' : 'password'}
      icon={LockKeyhole}
      trailing={
        <button
          type="button"
          onClick={() => setVisible((value) => !value)}
          aria-label={visible ? 'Hide password' : 'Show password'}
          aria-pressed={visible}
          className="press grid size-8 place-items-center rounded-lg text-slate-400 hover:bg-slate-800 hover:text-cyan-200"
        >
          {visible ? (
            <EyeOff className="size-4" aria-hidden="true" />
          ) : (
            <Eye className="size-4" aria-hidden="true" />
          )}
        </button>
      }
    />
  )
}
