import { useState } from 'react'
import { update, importProgress } from '../store'

const SPRITES = [
  { id: 'adam', label: 'Adam' },
  { id: 'ash', label: 'Ash' },
  { id: 'lucy', label: 'Lucy' },
  { id: 'nancy', label: 'Nancy' },
]

export function TitleScreen() {
  const [name, setName] = useState('')
  const [sprite, setSprite] = useState('adam')
  const [pace, setPace] = useState<'paced' | 'self'>('paced')
  const [err, setErr] = useState('')

  const start = () => {
    if (!name.trim()) return setErr('Your name goes on your badge.')
    update((p) => {
      p.profile = { name: name.trim().slice(0, 24), sprite, pace, startedAt: Date.now() }
    })
  }

  const load = async (f?: File) => {
    if (!f) return
    try {
      importProgress(await f.text())
    } catch (e: any) {
      setErr(e.message)
    }
  }

  return (
    <div className="title">
      <div className="title-box stack">
        <div>
          <h1>
            Night Shift <span>SOC</span>
          </h1>
          <div className="tag">
            Clock in as a trainee analyst at Halcyon Freight. Work real alerts in a real Splunk. Get promoted. Free and open source.
          </div>
        </div>

        <div className="card stack">
          <label className="stack" style={{ display: 'block' }}>
            <div>Your name</div>
            <input value={name} maxLength={24} onChange={(e) => setName(e.target.value)} placeholder="e.g. Sam" style={{ width: '100%' }} onKeyDown={(e) => e.key === 'Enter' && start()} />
          </label>

          <div>
            <div style={{ marginBottom: 8 }}>Pick your character</div>
            <div className="sprite-pick">
              {SPRITES.map((s) => (
                <button key={s.id} className={sprite === s.id ? 'sel' : ''} onClick={() => setSprite(s.id)}>
                  <div className="sprite-face" style={{ backgroundImage: `url(assets/character/${s.id}.png)`, backgroundPosition: '-576px 0' }} />
                  {s.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <div style={{ marginBottom: 8 }}>Pace</div>
            <div className="pace">
              <button className={pace === 'paced' ? 'sel' : ''} onClick={() => setPace('paced')}>
                <b>Paced · recommended</b>
                <div className="muted small">One day of content per calendar day, about 2 hours each. Spacing it out is how it sticks. Six weeks to Incident Responder.</div>
              </button>
              <button className={pace === 'self' ? 'sel' : ''} onClick={() => setPace('self')}>
                <b>Self-paced</b>
                <div className="muted small">Unlock the next day as soon as you finish the current one. Same content, same assessments.</div>
              </button>
            </div>
          </div>

          {err && <div className="bad">{err}</div>}
          <div className="row">
            <button className="btn primary" onClick={start}>
              Clock in →
            </button>
            <label className="btn small" style={{ marginLeft: 'auto' }}>
              Load save file
              <input type="file" accept="application/json" hidden onChange={(e) => load(e.target.files?.[0])} />
            </label>
          </div>
        </div>

        <div className="muted small">
          You'll need the lab running for investigations: <code>docker compose up -d</code> in the project folder. See the README. Progress is saved in this browser.
        </div>
      </div>
    </div>
  )
}
