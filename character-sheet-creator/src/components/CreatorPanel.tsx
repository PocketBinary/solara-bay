import { useRef, useState } from 'react'
import type { CharacterSheet, GeneratorSettings, SystemKey } from '../types'
import { SYSTEM_LABELS } from '../types'
import { generateFromPrompt, generateFromImage } from '../lib/generator'

// Réduit une image à max 1024px et la convertit en dataURL JPEG/PNG
export function fileToDataUrl(file: File, maxSize = 1024): Promise<string> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file)
    const img = new Image()
    img.onload = () => {
      const scale = Math.min(1, maxSize / Math.max(img.width, img.height))
      const canvas = document.createElement('canvas')
      canvas.width = Math.round(img.width * scale)
      canvas.height = Math.round(img.height * scale)
      const ctx = canvas.getContext('2d')!
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
      URL.revokeObjectURL(url)
      resolve(canvas.toDataURL('image/jpeg', 0.85))
    }
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Image illisible')) }
    img.src = url
  })
}

const EXAMPLE_PROMPTS = [
  'Elfe roublarde, acrobate de cirque reconvertie dans l’espionnage',
  'Nain forgeron devenu prêtre de la forge éternelle',
  'Halfelin cuisinier ambulant avec un familier cochon',
  'Détective désabusé des Années folles, enquêteur Cthulhu',
]

interface Props {
  settings: GeneratorSettings
  defaultSystem: SystemKey
  onCreated: (sheet: CharacterSheet) => void
  onError?: (msg: string) => void
}

type Mode = 'prompt' | 'image'

export default function CreatorPanel({ settings, defaultSystem, onCreated }: Props) {
  const [mode, setMode] = useState<Mode>('prompt')
  const [system, setSystem] = useState<SystemKey>(defaultSystem)
  const [prompt, setPrompt] = useState('')
  const [hint, setHint] = useState('')
  const [image, setImage] = useState<string | null>(null)
  const [imageName, setImageName] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [drag, setDrag] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)

  async function handleFiles(files: FileList | null) {
    if (!files || !files.length) return
    const f = files[0]
    if (!f.type.startsWith('image/')) { setError('Fichier non-image.'); return }
    setError('')
    try {
      const dataUrl = await fileToDataUrl(f)
      setImage(dataUrl)
      setImageName(f.name)
      setMode('image')
    } catch (e: any) { setError(e.message) }
  }

  async function create() {
    setBusy(true); setError('')
    try {
      const sheet = mode === 'prompt'
        ? await generateFromPrompt(prompt.trim(), system, settings)
        : await generateFromImage(image!, hint.trim(), system, settings)
      onCreated(sheet)
      setPrompt(''); setHint(''); setImage(null); setImageName('')
    } catch (e: any) {
      setError(e?.message ?? 'Erreur de génération. Vérifiez votre clé API ou passez en génération locale.')
    } finally {
      setBusy(false)
    }
  }

  const canCreate = !busy && (mode === 'prompt' ? prompt.trim().length > 2 : !!image)

  return (
    <div className="panel no-print">
      <h3>⚔️ Créer un personnage</h3>

      <div className="tabs">
        <button className={`tab ${mode === 'prompt' ? 'active' : ''}`} onClick={() => setMode('prompt')}>✍️ Par prompt</button>
        <button className={`tab ${mode === 'image' ? 'active' : ''}`} onClick={() => setMode('image')}>🖼️ Par image</button>
      </div>

      <div className="field">
        <label>Système de jeu</label>
        <select value={system} onChange={e => setSystem(e.target.value as SystemKey)}>
          {(Object.keys(SYSTEM_LABELS) as SystemKey[]).map(k => (
            <option key={k} value={k}>{SYSTEM_LABELS[k]}</option>
          ))}
        </select>
      </div>

      {mode === 'prompt' ? (
        <>
          <div className="field">
            <label>Décrivez votre concept</label>
            <textarea
              className="ta"
              rows={4}
              placeholder="Ex : Chevalier maudit cherchant rédemption, spécialisé dans le combat contre les morts-vivants…"
              value={prompt}
              onChange={e => setPrompt(e.target.value)}
            />
            <div className="chip-row">
              {EXAMPLE_PROMPTS.map(p => (
                <button key={p} className="chip" onClick={() => setPrompt(p)}>{p.slice(0, 34)}…</button>
              ))}
            </div>
          </div>
        </>
      ) : (
        <>
          <div
            className={`dropzone ${drag ? 'drag' : ''}`}
            onClick={() => fileRef.current?.click()}
            onDragOver={e => { e.preventDefault(); setDrag(true) }}
            onDragLeave={() => setDrag(false)}
            onDrop={e => { e.preventDefault(); setDrag(false); handleFiles(e.dataTransfer.files) }}
          >
            <span className="dz-icon">🖼️</span>
            {image ? (
              <>
                <div style={{ fontSize: 13 }}>{imageName}</div>
                <img className="preview" src={image} alt="référence" />
              </>
            ) : (
              <div>Glissez une image ici<br /><small>(character sheet, illustration, photo…)</small></div>
            )}
            <input ref={fileRef} type="file" accept="image/*" hidden
              onChange={e => handleFiles(e.target.files)} />
          </div>
          {image && (
            <button className="btn small ghost" style={{ marginTop: 6 }} onClick={() => { setImage(null); setImageName('') }}>
              ✕ Retirer l’image
            </button>
          )}
          <div className="field" style={{ marginTop: 10 }}>
            <label>Indices (optionnel)</label>
            <input type="text" placeholder="Ex : c’est une fiche de barbare nain niveau 3"
              value={hint} onChange={e => setHint(e.target.value)} />
          </div>
          {!settings.apiKey && (
            <div className="info-box">
              💡 Sans clé API vision configurée, l’image est jointe comme référence et la fiche est complétée par le moteur local.
            </div>
          )}
        </>
      )}

      <button className="btn primary block" style={{ marginTop: 12 }} disabled={!canCreate} onClick={create}>
        {busy ? <><span className="spinner" /> Génération…</> : mode === 'prompt' ? '⚡ Générer la fiche' : '🔮 Analyser & générer'}
      </button>

      {error && <div className="error-box">{error}</div>}
    </div>
  )
}
