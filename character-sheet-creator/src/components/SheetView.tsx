import { useRef, useState } from 'react'
import type { CharacterSheet } from '../types'
import { SYSTEM_LABELS } from '../types'
import { abilityModifier, modStr, rollDie, rollStat } from '../lib/data'
import { downloadJson } from '../lib/storage'
import { fileToDataUrl } from './CreatorPanel'

interface Props {
  sheet: CharacterSheet
  onChange: (s: CharacterSheet) => void
  onDelete: () => void
}

export default function SheetView({ sheet, onChange, onDelete }: Props) {
  const upd = (patch: Partial<CharacterSheet>) =>
    onChange({ ...sheet, ...patch, updatedAt: Date.now() })

  const [lastRoll, setLastRoll] = useState('')
  const portraitRef = useRef<HTMLInputElement>(null)

  function toast(msg: string) {
    setLastRoll(msg)
    window.clearTimeout((toast as any)._t)
    ;(toast as any)._t = window.setTimeout(() => setLastRoll(''), 2500)
  }

  function rollAbility(label: string) {
    const st = sheet.stats.find(s => s.label === label)!
    const mod = abilityModifier(st.value, sheet.system)
    const d = rollDie(20)
    toast(`Jet ${label} : d20(${d})${mod >= 0 ? '+' + mod : mod} = ${d + mod}`)
  }

  function rollHitDice() {
    const m = sheet.hitDice.match(/(\d+)d(\d+)/)
    if (!m) return toast('Dés de vie invalides')
    const sides = parseInt(m[2]); let total = 0; const rolls: number[] = []
    for (let i = 0; i < parseInt(m[1]); i++) { const r = rollDie(sides); rolls.push(r); total += r }
    upd({ hp: Math.min(sheet.maxHp, sheet.hp + total) })
    toast(`Soins ${sheet.hitDice} [${rolls.join(', ')}] = +${total} PV`)
  }

  async function pickPortrait(files: FileList | null) {
    if (!files?.length) return
    const url = await fileToDataUrl(files[0], 900)
    upd({ referenceImage: url })
  }

  const dexLabel = sheet.system === 'call-of-cthulhu' ? 'AGI' : 'DEX'
  const hpPct = sheet.maxHp > 0 ? Math.max(0, Math.min(100, (sheet.hp / sheet.maxHp) * 100)) : 0

  return (
    <div className="sheet-doc">
      {/* Barre d'outils */}
      <div className="sheet-toolbar no-print">
        <span className="sys-badge">{SYSTEM_LABELS[sheet.system]}</span>
        <span style={{ fontSize: 13, opacity: .75 }}>
          {sheet.source === 'prompt' ? '✍️ généré par prompt' : sheet.source === 'image' ? '🖼️ généré depuis une image' : '📝 fiche manuelle'}
        </span>
        <span className="spacer" />
        <button onClick={() => toast(`Initiative : ${rollDie(20)}`)}>🎲 Initiative</button>
        <button onClick={rollHitDice}>❤️ Dé de vie</button>
        <button onClick={() => {
          const vals = sheet.stats.map(() => rollStat())
          upd({ stats: sheet.stats.map((s, i) => ({ ...s, value: vals[i] })) })
          toast(`Caractéristiques relancées : ${vals.join(', ')}`)
        }}>🎲 Relancer les stats</button>
        <button onClick={() => downloadJson(sheet)}>⬇️ JSON</button>
        <button className="btn-print" onClick={() => window.print()}>🖨️ Imprimer</button>
        <button style={{ color: '#f2c9c9' }} onClick={onDelete}>🗑️</button>
      </div>

      <div className="sheet-grid">
        {/* ─── Colonne gauche ─── */}
        <aside className="sheet-left">
          <div className="portrait">
            {sheet.referenceImage ? (
              <img src={sheet.referenceImage} alt={sheet.name} />
            ) : (
              <div>
                <div style={{ fontSize: 40 }}>🧙</div>
                Ajoutez un portrait<br /><small>(survoler pour importer)</small>
              </div>
            )}
            <div className="p-actions no-print">
              <button onClick={() => portraitRef.current?.click()}>📷 Importer</button>
              {sheet.referenceImage && <button onClick={() => upd({ referenceImage: undefined })}>✕ Retirer</button>}
            </div>
            <input ref={portraitRef} type="file" accept="image/*" hidden onChange={e => pickPortrait(e.target.files)} />
          </div>

          <div className="name-banner">
            <input
              className="name-input"
              value={sheet.name}
              onChange={e => upd({ name: e.target.value })}
              placeholder="Nom du personnage"
            />
            <div className="concept-line">
              <input value={sheet.concept} onChange={e => upd({ concept: e.target.value })} placeholder="Classe / archétype" />
              <input value={sheet.ancestry} onChange={e => upd({ ancestry: e.target.value })} placeholder="Race" />
            </div>
            <div className="concept-line">
              <input value={sheet.background} onChange={e => upd({ background: e.target.value })} placeholder="Historique" />
              <input value={sheet.alignment} onChange={e => upd({ alignment: e.target.value })} placeholder="Alignement" />
            </div>
            <div className="concept-line" style={{ justifyContent: 'center' }}>
              <span style={{ fontSize: 14, color: 'var(--ink-soft)' }}>Niveau</span>
              <input type="number" min={1} max={20} style={{ width: 54, textAlign: 'center' }}
                value={sheet.level}
                onChange={e => upd({ level: Math.max(1, parseInt(e.target.value) || 1) })} />
              <span style={{ fontSize: 14, color: 'var(--ink-soft)', marginLeft: 8 }}>XP</span>
              <input type="number" min={0} style={{ width: 80, textAlign: 'center' }}
                value={sheet.xp} onChange={e => upd({ xp: Math.max(0, parseInt(e.target.value) || 0) })} />
            </div>
          </div>

          {/* Caractéristiques */}
          <div className="stats-grid">
            {sheet.stats.map(st => {
              const mod = abilityModifier(st.value, sheet.system)
              return (
                <div className="stat-box" key={st.label}>
                  <button className="s-roll no-print" title={`Tester ${st.full}`} onClick={() => rollAbility(st.label)}>🎲</button>
                  <div className="s-label">{st.label}</div>
                  <input
                    className="s-value" type="number" value={st.value}
                    onChange={e => upd({ stats: sheet.stats.map(s => s.label === st.label ? { ...s, value: parseInt(e.target.value) || 0 } : s) })}
                  />
                  <span className="s-mod">{modStr(mod)}</span>
                </div>
              )
            })}
          </div>

          {/* Combat */}
          <div className="combat-grid">
            <div className="combat-cell">
              <div className="cc-label">CA</div>
              <input className="cc-value" type="number" value={sheet.ac} onChange={e => upd({ ac: parseInt(e.target.value) || 0 })} />
            </div>
            <div className="combat-cell">
              <div className="cc-label">Init.</div>
              <input className="cc-value" type="number" value={sheet.initiative} onChange={e => upd({ initiative: parseInt(e.target.value) || 0 })} />
            </div>
            <div className="combat-cell">
              <div className="cc-label">Vitesse</div>
              <input className="cc-value" type="number" value={sheet.speed} onChange={e => upd({ speed: parseInt(e.target.value) || 0 })} />
            </div>
            <div className="combat-cell">
              <div className="cc-label">Bonus maîtr.</div>
              <input className="cc-value" type="number" value={sheet.proficiencyBonus} onChange={e => upd({ proficiencyBonus: parseInt(e.target.value) || 0 })} />
            </div>
            <div className="combat-cell">
              <div className="cc-label">Dés de vie</div>
              <input className="cc-value" style={{ fontSize: 15 }} value={sheet.hitDice} onChange={e => upd({ hitDice: e.target.value })} />
            </div>
            <div className="combat-cell">
              <div className="cc-label">PV temp.</div>
              <input className="cc-value" type="number" value={sheet.tempHp} onChange={e => upd({ tempHp: parseInt(e.target.value) || 0 })} />
            </div>
          </div>

          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
              <span style={{ fontFamily: 'var(--font-display)', fontWeight: 700, color: 'var(--accent)', fontSize: 13 }}>POINTS DE VIE</span>
              <span style={{ fontFamily: 'var(--font-mono)', fontSize: 14 }}>
                <input type="number" style={{ width: 54, border: 'none', background: 'transparent', textAlign: 'right', fontWeight: 700 }}
                  value={sheet.hp} onChange={e => upd({ hp: parseInt(e.target.value) || 0 })} />
                /
                <input type="number" style={{ width: 54, border: 'none', background: 'transparent', fontWeight: 700 }}
                  value={sheet.maxHp} onChange={e => upd({ maxHp: parseInt(e.target.value) || 0 })} />
              </span>
            </div>
            <div className="hp-bar-wrap">
              <div className={`hp-bar ${hpPct > 60 ? 'full' : ''}`}><div style={{ width: `${hpPct}%` }} /></div>
            </div>
          </div>

          <div className="death-saves">
            <div className="ds-group">
              <span>Sauvetages&nbsp;✓</span>
              {[0, 1, 2].map(i => (
                <button key={i}
                  className={`ds-circle ${i < sheet.deathSaves.successes ? 'on-success' : ''}`}
                  onClick={() => upd({ deathSaves: { ...sheet.deathSaves, successes: i < sheet.deathSaves.successes ? i : i + 1 } })} />
              ))}
            </div>
            <div className="ds-group">
              <span>✗</span>
              {[0, 1, 2].map(i => (
                <button key={i}
                  className={`ds-circle ${i < sheet.deathSaves.failures ? 'on-fail' : ''}`}
                  onClick={() => upd({ deathSaves: { ...sheet.deathSaves, failures: i < sheet.deathSaves.failures ? i : i + 1 } })} />
              ))}
            </div>
          </div>

          <div>
            <div className="section-title" style={{ fontSize: 13 }}>Conditions</div>
            <div className="conditions">
              {sheet.conditions.map(c => (
                <label key={c.id}>
                  <input type="checkbox" checked={c.checked}
                    onChange={e => upd({ conditions: sheet.conditions.map(x => x.id === c.id ? { ...x, checked: e.target.checked } : x) })} />
                  {c.label}
                </label>
              ))}
            </div>
          </div>
        </aside>

        {/* ─── Colonne droite ─── */}
        <div className="sheet-right">
          <section>
            <div className="section-title">Compétences & sauvegardes</div>
            <div className="skills-table">
              {sheet.skills.map(sk => (
                <div className="skill-row" key={sk.name}>
                  <button
                    className={`prof-dot no-print ${sk.proficient ? 'on' : ''}`}
                    title="Maîtrise"
                    onClick={() => upd({ skills: sheet.skills.map(x => x.name === sk.name ? { ...x, proficient: !x.proficient } : x) })} />
                  <span className="sk-name">{sk.name}</span>
                  <span
                    className="sk-bonus"
                    title="Cliquer pour tester"
                    onClick={() => toast(`${sk.name} : d20(${rollDie(20)})${modStr(sk.bonus)} = ${rollDie(20) + sk.bonus}`)}>
                    {modStr(sk.bonus)}
                  </span>
                </div>
              ))}
            </div>
            <div style={{ marginTop: 8, fontSize: 14, color: 'var(--ink-soft)' }}>
              Jets de sauvegarde :&nbsp;
              {sheet.stats.map(st => (
                <span key={st.label}
                  onClick={() => upd({ savingThrows: sheet.savingThrows.includes(st.label) ? sheet.savingThrows.filter(x => x !== st.label) : [...sheet.savingThrows, st.label] })}
                  style={{
                    cursor: 'pointer', marginRight: 8, fontWeight: 600,
                    textDecoration: sheet.savingThrows.includes(st.label) ? 'underline' : 'none',
                    color: sheet.savingThrows.includes(st.label) ? 'var(--accent-2)' : 'inherit',
                  }}>{st.label}</span>
              ))}
            </div>
          </section>

          <section>
            <div className="section-title">Capacités & traits</div>
            {sheet.features.map((f, i) => (
              <div className="feature-card" key={i}>
                <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                  <input
                    className="fc-name" style={{ flex: 1, border: 'none', background: 'transparent', fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: 15 }}
                    value={f.name}
                    onChange={e => upd({ features: sheet.features.map((x, j) => j === i ? { ...x, name: e.target.value } : x) })} />
                  <button className="rm no-print" style={{ border: 'none', background: 'none', color: '#a55' }}
                    onClick={() => upd({ features: sheet.features.filter((_, j) => j !== i) })}>✕</button>
                </div>
                <textarea
                  value={f.desc} rows={2}
                  placeholder="Description…"
                  onChange={e => upd({ features: sheet.features.map((x, j) => j === i ? { ...x, desc: e.target.value } : x) })} />
              </div>
            ))}
            <button className="btn small ghost no-print"
              onClick={() => upd({ features: [...sheet.features, { name: 'Nouvelle capacité', desc: '' }] })}>
              ＋ Ajouter une capacité
            </button>
          </section>

          <section>
            <div className="section-title">Équipement</div>
            <table className="inv-table">
              <thead><tr><th>Objet</th><th style={{ width: 50 }}>Qté</th><th>Note</th><th className="no-print" style={{ width: 26 }} /></tr></thead>
              <tbody>
                {sheet.inventory.map((it, i) => (
                  <tr key={i}>
                    <td><input value={it.name}
                      onChange={e => upd({ inventory: sheet.inventory.map((x, j) => j === i ? { ...x, name: e.target.value } : x) })} /></td>
                    <td><input className="qty" type="number" value={it.qty}
                      onChange={e => upd({ inventory: sheet.inventory.map((x, j) => j === i ? { ...x, qty: parseInt(e.target.value) || 1 } : x) })} /></td>
                    <td><input value={it.note ?? ''} placeholder="—"
                      onChange={e => upd({ inventory: sheet.inventory.map((x, j) => j === i ? { ...x, note: e.target.value } : x) })} /></td>
                    <td className="no-print"><button className="rm"
                      onClick={() => upd({ inventory: sheet.inventory.filter((_, j) => j !== i) })}>✕</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
            <button className="btn small ghost no-print" style={{ marginTop: 6 }}
              onClick={() => upd({ inventory: [...sheet.inventory, { name: '', qty: 1 }] })}>＋ Ajouter un objet</button>
            <div className="currency-row">
              {(['pp', 'gp', 'ep', 'sp', 'cp'] as const).map(c => (
                <div className={`coin ${c}`} key={c}>
                  <div className="c-lab">{c.toUpperCase()}</div>
                  <input type="number" value={sheet.currency[c]}
                    onChange={e => upd({ currency: { ...sheet.currency, [c]: parseInt(e.target.value) || 0 } })} />
                </div>
              ))}
            </div>
            <div style={{ marginTop: 10, fontSize: 14 }}>
              <strong>Langues :</strong>{' '}
              {sheet.languages.join(', ') || '—'}{' '}
              <button className="btn small ghost no-print" onClick={() => {
                const l = window.prompt('Ajouter une langue')
                if (l) upd({ languages: [...sheet.languages, l] })
              }}>＋</button>
            </div>
          </section>

          <section className="prose-field">
            <div className="section-title">Apparence & personnalité</div>
            <div className="field">
              <label>Description physique</label>
              <textarea className="ta" rows={3} value={sheet.appearance}
                onChange={e => upd({ appearance: e.target.value })} />
            </div>
            <div className="field">
              <label>Traits de personnalité</label>
              {sheet.personalityTraits.map((t, i) => (
                <div key={i} style={{ display: 'flex', gap: 6 }}>
                  <textarea className="ta" rows={1} value={t}
                    onChange={e => upd({ personalityTraits: sheet.personalityTraits.map((x, j) => j === i ? e.target.value : x) })} />
                  <button className="rm no-print" style={{ border: 'none', background: 'none', color: '#a55' }}
                    onClick={() => upd({ personalityTraits: sheet.personalityTraits.filter((_, j) => j !== i) })}>✕</button>
                </div>
              ))}
            </div>
            <div className="field"><label>Idéal</label>
              <textarea className="ta" rows={1} value={sheet.ideals} onChange={e => upd({ ideals: e.target.value })} /></div>
            <div className="field"><label>Attache</label>
              <textarea className="ta" rows={1} value={sheet.bonds} onChange={e => upd({ bonds: e.target.value })} /></div>
            <div className="field"><label>Défaut</label>
              <textarea className="ta" rows={1} value={sheet.flaws} onChange={e => upd({ flaws: e.target.value })} /></div>
          </section>

          <section className="prose-field">
            <div className="section-title">Histoire</div>
            <textarea className="ta" rows={5} value={sheet.backstory}
              onChange={e => upd({ backstory: e.target.value })} placeholder="Le passé du personnage, ses motivations, ses secrets…" />
          </section>

          {sheet.portraitPrompt && (
            <section>
              <div className="section-title">Prompt d’illustration (Midjourney / DALL·E…)</div>
              <div className="prompt-box">
                <button className="btn small prompt-copy no-print"
                  onClick={() => { navigator.clipboard.writeText(sheet.portraitPrompt); toast('Prompt copié ✔') }}>Copier</button>
                {sheet.portraitPrompt}
              </div>
            </section>
          )}

          <section className="prose-field">
            <div className="section-title">Notes</div>
            <textarea className="ta" rows={3} value={sheet.notes}
              onChange={e => upd({ notes: e.target.value })} />
          </section>
        </div>
      </div>

      {lastRoll && <div className="toast no-print">{lastRoll}</div>}
    </div>
  )
}
