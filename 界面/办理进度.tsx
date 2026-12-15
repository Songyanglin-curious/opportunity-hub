import { useState, type ReactNode } from 'react'
import { Check } from 'lucide-react'
import type { Progress } from '../共享/流程.ts'
import './办理进度.css'

export function Flow({ flow, children }: { flow: Progress; children?: ReactNode }) {
  const [preview, select] = useState<number | null>(null)
  const { steps, current, ended } = flow
  const detail = preview !== null && preview < current ? steps[preview] : undefined
  return (
    <section className="flow" aria-label="办理流程">
      <ol>
        {steps.map((step, i) => {
          const past = i < current
          const active = i === current
          const content = (
            <>
              <span className="flow-dot">{past || (active && ended) ? <Check aria-hidden="true" /> : i + 1}</span>
              <span className="flow-label">{step.label}</span>
              <span className="flow-person">{step.person}</span>
            </>
          )
          return (
            <li
              key={i}
              className={past ? 'done' : active ? 'now' : 'later'}
              aria-current={active ? 'step' : undefined}
            >
              {past && step.record ? (
                <button
                  type="button"
                  aria-label={`回看${step.label} · ${step.person}`}
                  aria-expanded={preview === i}
                  onClick={() => select(preview === i ? null : i)}
                >
                  {content}
                </button>
              ) : (
                <div>{content}</div>
              )}
            </li>
          )
        })}
      </ol>
      {detail?.record && (
        <div className="flow-history">
          <strong>
            {detail.person} · {detail.label}
          </strong>{' '}
          <small>{detail.record.created.slice(0, 16)}</small>
          <p>{detail.record.body}</p>
        </div>
      )}
      <div className="flow-work">
        <div aria-live="polite">
          <strong>{flow.title}</strong>
          <p>{flow.hint}</p>
        </div>
        {children}
      </div>
    </section>
  )
}
