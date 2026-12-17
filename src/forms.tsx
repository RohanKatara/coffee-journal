import { useState } from 'react'
import type { FormEvent, ReactNode } from 'react'

export const str = (form: FormData, key: string) => String(form.get(key) ?? '').trim()
export const num = (form: FormData, key: string) => Number(str(form, key))
export const opt = (form: FormData, key: string) => str(form, key) ? num(form, key) : null

export function Form({ title, submit, onSave, children }: {
  title: string; submit: string; onSave: (form: FormData) => Promise<void>; children: ReactNode
}) {
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    await onSave(new FormData(event.currentTarget))
  }
  return <section><h2>{title}</h2><form onSubmit={save}>{children}<button className="primary">{submit}</button></form></section>
}

export function Text({ label, name = label, value, required = false, type = 'text', max = 120 }: {
  label: string; name?: string; value?: string | null; required?: boolean; type?: string; max?: number
}) {
  return <label>{label}<input name={name} type={type} defaultValue={value ?? ''} required={required} maxLength={max} /></label>
}

export function NumberField({ label, name = label, value, min = 0.01, max = 1000, step = 0.01, required = false }: {
  label: string; name?: string; value?: number | null; min?: number; max?: number; step?: number; required?: boolean
}) {
  return <label>{label}<input name={name} type="number" inputMode={step === 1 ? 'numeric' : 'decimal'} min={min} max={max} step={step} defaultValue={value ?? ''} required={required} /></label>
}

export function Notes({ value }: { value?: string }) {
  return <label>Notes<textarea name="notes" defaultValue={value} maxLength={4000} rows={3} /></label>
}

function GrindDial({ initial }: { initial?: number | null }) {
  const [value, setValue] = useState(String(initial ?? ''))
  function turn(delta: number) {
    const next = Math.round((Number(value) + delta) * 100) / 100
    setValue(String(Math.min(1000, Math.max(0.01, next))))
  }
  return <div className="dial">
    <span style={{ transform: 'rotate(' + Number(value)*36 + 'deg)' }} />
    <div className="face">
      <label>Grind setting<input name="grind" type="number" min="0.01" max="1000" step="0.01"
        inputMode="decimal" placeholder="—" value={value} onChange={event => setValue(event.target.value)}/></label>
      <div className="actions">
        <button type="button" aria-label="Decrease grind" onClick={() => turn(-0.1)}>−</button>
        <button type="button" aria-label="Increase grind" onClick={() => turn(0.1)}>+</button>
      </div>
    </div>
  </div>
}

export function Measurements({ values, dial }: { dial?: boolean; values?: { dose: number; yield: number; grind?: number | null; seconds?: number | null } }) {
  return <div className={dial ? "fields readings" : "fields"}>
    <NumberField label="Dose (g)" name="dose" value={values?.dose ?? 18} required />
    <NumberField label="Yield (g)" name="yield" value={values?.yield ?? 36} required />
    {dial ? <GrindDial initial={values?.grind}/> : <NumberField label="Grind setting" name="grind" value={values?.grind} />}
    <NumberField label="Shot time (s)" name="seconds" value={values?.seconds} />
  </div>
}

export const measurements = (form: FormData) => ({
  dose: num(form, 'dose'), yield: num(form, 'yield'), grind: opt(form, 'grind'), seconds: opt(form, 'seconds'),
})
