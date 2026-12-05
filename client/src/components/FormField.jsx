import { AlertCircle } from 'lucide-react'

const CONTROL =
  'peer w-full rounded-xl border bg-slate-950/50 py-3 text-sm text-slate-100 shadow-[inset_0_1px_0_0_rgb(255_255_255/0.04)] outline-none backdrop-blur-md transition-all duration-200 placeholder:text-slate-500 [color-scheme:dark] focus:bg-slate-950/70 disabled:opacity-50'

// Glass form control shared by the auth and booking forms. `as` switches the element
// and children supply the options for a select
export default function FormField({
  id,
  name,
  label,
  as: Element = 'input',
  icon: Icon,
  error,
  hint,
  trailing,
  children,
  ...controlProps
}) {
  const fieldId = id ?? name
  const describedBy = error ? `${fieldId}-error` : hint ? `${fieldId}-hint` : undefined

  return (
    <div className="space-y-1.5">
      <label
        htmlFor={fieldId}
        className="block text-xs font-semibold uppercase tracking-widest text-slate-400"
      >
        {label}
      </label>
      <div className="relative">
        <Element
          id={fieldId}
          name={name}
          aria-invalid={error ? 'true' : undefined}
          aria-describedby={describedBy}
          className={`${CONTROL} ${Icon ? 'pl-11' : 'pl-4'} ${trailing ? 'pr-12' : 'pr-4'} ${
            error
              ? 'border-rose-500/60 focus:border-rose-400 focus:shadow-[0_0_0_3px_rgb(244_63_94/0.18)]'
              : 'border-slate-700/80 hover:border-slate-600 focus:border-cyan-400/70 focus:shadow-[0_0_0_3px_rgb(6_182_212/0.18)]'
          }`}
          {...controlProps}
        >
          {children}
        </Element>
        {Icon && (
          <Icon
            className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-slate-500 transition-colors peer-focus:text-cyan-300"
            aria-hidden="true"
          />
        )}
        {trailing && (
          <div className="absolute right-2 top-1/2 -translate-y-1/2">{trailing}</div>
        )}
      </div>
      {error ? (
        <p
          id={`${fieldId}-error`}
          className="flex items-center gap-1.5 text-xs font-medium text-rose-300 animate-fade-up"
        >
          <AlertCircle className="size-3.5 shrink-0" aria-hidden="true" />
          {error}
        </p>
      ) : (
        hint && (
          <p id={`${fieldId}-hint`} className="text-xs text-slate-500">
            {hint}
          </p>
        )
      )}
    </div>
  )
}
