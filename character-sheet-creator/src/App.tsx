import { useEffect, useMemo, useRef, useState } from 'react'
import type { CharacterSheet, GeneratorSettings } from './types'
import { emptySheet, newId } from './lib/data'
import {
  loadSheets, saveSheets, loadActiveId, saveActiveId,
  loadSettings, saveSettings, importJsonFile, downloadJson,
} from './lib/storage'
import CreatorPanel from './CreatorPanel'
import SheetView from './SheetView'
import SettingsModal from './SettingsModal'

export default function App() {
  const [sheets, setSheets] = useState<CharacterSheet[]>(() => loadSheets())
  const [activeId, setActiveId] = useState<string | null>(() => loadActiveId())
  const [settings, setSettings] = useState<GeneratorSettings>(() => loadSettings())
  const [showSettings, setShowSettings] = useState(false)
  const [query, setQuery] = useState('')
  const importRef = useRef<HTMLInputElement>(null)

  useEffect(() => { saveSheets(sheets) }, [sheets])
  useEffect(() => { saveActiveId(activeId) }, [activeId])
  useEffect(() => { saveSettings(settings) }, [settings])

  const active = useMemo(
    () => sheets.find(s => s.id === activeId) ?? null,
    [sheets, activeId],
  )

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    const sorted = [...sheets].sort((a, b) => b.updatedAt - a.updatedAt)
    if (!q) return sorted
    return sorted.filter(s =>
      [s.name, s.concept, s.ancestry, s.background, s.backstory]
        .join(' ').toLowerCase().includes(q))
  }, [sheets, query])

  function addSheet(sheet: CharacterSheet) {
    setSheets(prev => [...prev, sheet])
    setActiveId(sheet.id)
  }

  function updateSheet(updated: CharacterSheet) {
    setSheets(prev => prev.map(s => s.id === updated.id ? updated : s))
  }

  function deleteSheet(id: string) {
    if (!window.confirm('Supprimer définitivement cette fiche ?')) return
    setSheets(prev => prev.filter(s => s.id !== id))
    if (activeId === id) setActiveId(null)
  }

  async function handleImport(files: FileList | null) {
    if (!files?.length) return
    try {
      for (const f of Array.from(files)) {
        if (!f.name.endsWith('.json')) continue
        const data = await importJsonFile(f)
        const sheet: CharacterSheet = { ...emptySheet(settings.systemDefault), ...data, id: newId(), updatedAt: Date.now() }
        addSheet(sheet)
      }
    } catch { alert('Fichier JSON invalide.') }
  }

  return (
    <>
      <header className="app-header">
        <span className="logo">🛡️</span>
        <div>
          <h1>Character Sheet Creator</h1>
          <div className="sub">Fiches de JDR générées par prompt ou à partir d’une image — D&amp;D 5e · PF2e · Cthulhu</div>
        </div>
        <span className="spacer" />
        <button className="btn small" onClick={() => importRef.current?.click()}>📥 Importer JSON</button>
        <input ref={importRef} type="file" accept=".json,application/json" multiple hidden
          onChange={e => handleImport(e.target.files)} />
        <button className="btn small" onClick={() => setShowSettings(true)}>⚙️ Paramètres</button>
      </header>

      <div className="layout">
        <aside className="sidebar no-print">
          <CreatorPanel
            settings={settings}
            defaultSystem={settings.systemDefault}
            onCreated={addSheet}
          />

          <div className="panel">
            <h3>📜 Mes fiches ({sheets.length})</h3>
            <input
              className="ta" rows={1}
              style={{ marginBottom: 10 }}
              placeholder="🔍 Rechercher…"
              value={query}
              onChange={e => setQuery(e.target.value)}
            />
            {filtered.length === 0 ? (
              <div style={{ color: 'var(--ink-soft)', fontSize: 14, textAlign: 'center', padding: '10px 0' }}>
                {sheets.length === 0 ? 'Aucune fiche — créez-en une !' : 'Aucun résultat.'}
              </div>
            ) : (
              <div className="sheet-list">
                {filtered.map(s => (
                  <div key={s.id}
                    className={`sheet-item ${s.id === activeId ? 'active' : ''}`}
                    onClick={() => setActiveId(s.id)}>
                    {s.referenceImage
                      ? <img className="thumb" src={s.referenceImage} alt="" />
                      : <div className="thumb">🧝</div>}
                    <div className="meta">
                      <div className="n">{s.name}</div>
                      <div className="c">{[s.concept, s.ancestry].filter(Boolean).join(' · ') || '—'}</div>
                    </div>
                    <button className="del" title="Exporter"
                      onClick={e => { e.stopPropagation(); downloadJson(s) }}>⬇️</button>
                    <button className="del" title="Supprimer"
                      onClick={e => { e.stopPropagation(); deleteSheet(s.id) }}>🗑️</button>
                  </div>
                ))}
              </div>
            )}
            <button className="btn block ghost" style={{ marginTop: 10 }}
              onClick={() => addSheet(emptySheet(settings.systemDefault))}>
              ＋ Fiche vierge
            </button>
          </div>
        </aside>

        <main className="main-area">
          {active ? (
            <SheetView
              key={active.id}
              sheet={active}
              onChange={updateSheet}
              onDelete={() => deleteSheet(active.id)}
            />
          ) : (
            <div className="panel empty-state">
              <div className="big">🎲</div>
              <h2>Votre table vous attend</h2>
              <p>
                Décrivez un concept ou glissez une image de référence dans le panneau de gauche,<br />
                et une fiche complète — stats, compétences, équipement, histoire — sera générée.<br />
                Sélectionnez ensuite une fiche dans « Mes fiches » pour l’afficher ici.
              </p>
              <p style={{ fontSize: 14, opacity: .75 }}>
                Fonctionne 100% hors-ligne (moteur procédural). Une clé API optionnelle<br />
                (OpenAI / Anthropic / Gemini) améliore la génération et permet l’analyse d’images.
              </p>
            </div>
          )}
        </main>
      </div>

      {showSettings && (
        <SettingsModal
          settings={settings}
          onSave={setSettings}
          onClose={() => setShowSettings(false)}
        />
      )}
    </>
  )
}
