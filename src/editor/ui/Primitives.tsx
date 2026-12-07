import { useId, useState, type ReactNode } from 'react'
import { ChevronDown, ChevronRight } from 'lucide-react'

/**
 * Collapsible inspector section with optional Advanced disclosure.
 * Used across Phase 1+ object inspectors to keep Basic controls upfront.
 */
export function InspectorSection({ title, icon, advanced, defaultOpen = false, children }: {
  title: string
  icon?: ReactNode
  advanced?: boolean
  defaultOpen?: boolean
  children: ReactNode
}) {
  const [open, setOpen] = useState(!advanced || defaultOpen)
  const headingId = useId()

  if (advanced) {
    return (
      <section className="control-section" aria-labelledby={headingId}>
        <button type="button" id={headingId} className="secondary-button" aria-expanded={open}
          onClick={() => setOpen(current => !current)}
          style={{ width: '100%', justifyContent: 'space-between' }}>
          <span>{title}</span>
          {open ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
        </button>
        {open && children}
      </section>
    )
  }

  return (
    <section className="control-section" aria-labelledby={headingId}>
      <h2 id={headingId}>{icon}{title}</h2>
      {children}
    </section>
  )
}

/** Label + control row using the shared inspector layout. */
export function FieldRow({ label, htmlFor, children }: {
  label: string
  htmlFor?: string
  children: ReactNode
}) {
  return (
    <div className="setting-row">
      <label htmlFor={htmlFor}>{label}</label>
      {children}
    </div>
  )
}

export type SegmentedOption<T extends string> = {
  value: T
  label: string
  icon?: ReactNode
  title?: string
}

/** Accessible button group for mutually exclusive options. */
export function SegmentedControl<T extends string>({ label, value, options, onChange, className = 'presets' }: {
  label: string
  value: T
  options: readonly SegmentedOption<T>[]
  onChange: (value: T) => void
  className?: string
}) {
  return (
    <div className={className} role="group" aria-label={label}>
      {options.map(option => (
        <button type="button" key={option.value} title={option.title}
          aria-pressed={value === option.value} onClick={() => onChange(option.value)}>
          {option.icon}
          {option.label}
        </button>
      ))}
    </div>
  )
}

/** Range slider with a formatted value readout and accessible value text. */
export function SliderField({ id, label, value, min, max, step = 1, format, onChange }: {
  id?: string
  label: string
  value: number
  min: number
  max: number
  step?: number
  format?: (value: number) => string
  onChange: (value: number) => void
}) {
  const generatedId = useId()
  const inputId = id ?? generatedId
  const readout = format ? format(value) : String(value)

  return (
    <div className="distance">
      <label className="zoom-label" htmlFor={inputId}>
        {label}
        <span>{readout}</span>
      </label>
      <input id={inputId} type="range" min={min} max={max} step={step} value={value}
        aria-valuetext={readout} onChange={event => onChange(Number(event.target.value))} />
    </div>
  )
}
