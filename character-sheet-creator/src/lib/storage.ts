import type { CharacterSheet, GeneratorSettings } from '../types'

const SHEETS_KEY = 'csc.sheets.v1'
const SETTINGS_KEY = 'csc.settings.v1'
const ACTIVE_KEY = 'csc.active.v1'

export const defaultSettings: GeneratorSettings = {
  provider: 'none',
  apiKey: '',
  model: '',
  systemDefault: 'dnd5e',
}

export function loadSheets(): CharacterSheet[] {
  try {
    const raw = localStorage.getItem(SHEETS_KEY)
    return raw ? (JSON.parse(raw) as CharacterSheet[]) : []
  } catch { return [] }
}

export function saveSheets(sheets: CharacterSheet[]) {
  localStorage.setItem(SHEETS_KEY, JSON.stringify(sheets))
}

export function loadActiveId(): string | null {
  return localStorage.getItem(ACTIVE_KEY)
}
export function saveActiveId(id: string | null) {
  if (id) localStorage.setItem(ACTIVE_KEY, id)
  else localStorage.removeItem(ACTIVE_KEY)
}

export function loadSettings(): GeneratorSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY)
    return raw ? { ...defaultSettings, ...JSON.parse(raw) } : defaultSettings
  } catch { return defaultSettings }
}

export function saveSettings(s: GeneratorSettings) {
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(s))
}

// Export JSON / téléchargement fichier
export function downloadJson(sheet: CharacterSheet) {
  const blob = new Blob([JSON.stringify(sheet, null, 2)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `${sheet.name.replace(/[^\w\-À-ſ ]+/g, '').replace(/\s+/g, '_') || 'character'}.json`
  a.click()
  URL.revokeObjectURL(url)
}

export function importJsonFile(file: File): Promise<CharacterSheet> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => {
      try { resolve(JSON.parse(String(reader.result))) }
      catch (e) { reject(e) }
    }
    reader.onerror = reject
    reader.readAsText(file)
  })
}
