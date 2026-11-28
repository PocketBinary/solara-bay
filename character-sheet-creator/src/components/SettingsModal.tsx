import { useState } from 'react'
import type { GeneratorSettings } from '../types'

interface Props {
  settings: GeneratorSettings
  onSave: (s: GeneratorSettings) => void
  onClose: () => void
}

const PROVIDER_MODELS: Record<string, string[]> = {
  openai: ['gpt-4o-mini', 'gpt-4o', 'gpt-4.1', 'chatgpt-4o-latest'],
  anthropic: ['claude-sonnet-4-5', 'claude-opus-4-1', 'claude-haiku-4-5'],
  gemini: ['gemini-2.0-flash', 'gemini-2.5-pro', 'gemini-2.5-flash'],
}

export default function SettingsModal({ settings, onSave, onClose }: Props) {
  const [draft, setDraft] = useState<GeneratorSettings>({ ...settings })

  function set<K extends keyof GeneratorSettings>(k: K, v: GeneratorSettings[K]) {
    setDraft(d => ({ ...d, [k]: v }))
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" onClick={e => e.stopPropagation()}>
        <h2>⚙️ Paramètres de génération</h2>

        <div className="field">
          <label>Fournisseur d’IA</label>
          <select value={draft.provider} onChange={e => set('provider', e.target.value as any)}>
            <option value="none">Aucun — moteur local procédural (hors-ligne)</option>
            <option value="openai">OpenAI (GPT-4o…)</option>
            <option value="anthropic">Anthropic (Claude)</option>
            <option value="gemini">Google Gemini</option>
          </select>
        </div>

        {draft.provider !== 'none' && (
          <>
            <div className="field">
              <label>Clé API</label>
              <input
                type="password"
                placeholder="sk-…"
                value={draft.apiKey}
                onChange={e => set('apiKey', e.target.value)}
                autoComplete="off"
              />
            </div>
            <div className="field">
              <label>Modèle</label>
              <input
                type="text"
                list="model-list"
                placeholder={PROVIDER_MODELS[draft.provider]?.[0]}
                value={draft.model}
                onChange={e => set('model', e.target.value)}
              />
              <datalist id="model-list">
                {(PROVIDER_MODELS[draft.provider] ?? []).map(m => <option key={m} value={m} />)}
              </datalist>
            </div>
            <div className="info-box">
              🔒 La clé est stockée uniquement dans le localStorage de votre navigateur et envoyée directement au fournisseur choisi (aucun serveur intermédiaire). Pour la vision (upload d’image), utilisez un modèle multimodal : gpt-4o, Claude ou Gemini.
            </div>
          </>
        )}

        <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 18 }}>
          <button className="btn ghost" onClick={onClose}>Annuler</button>
          <button className="btn teal" onClick={() => { onSave(draft); onClose() }}>💾 Enregistrer</button>
        </div>
      </div>
    </div>
  )
}
