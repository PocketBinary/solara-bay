// ─── Modèle de données de la fiche de personnage ────────────────────────────

export type SystemKey = 'dnd5e' | 'pathfinder2e' | 'call-of-cthulhu' | 'universal'

export interface StatBlock {
  label: string       // FOR, DEX…
  full: string        // Force
  value: number
}

export interface SkillEntry {
  name: string
  bonus: number
  proficient: boolean
}

export interface FeatureEntry {
  name: string
  desc: string
}

export interface InventoryItem {
  name: string
  qty: number
  note?: string
}

export interface ConditionState {
  id: string
  label: string
  checked: boolean
}

export interface DeathSave {
  successes: number
  failures: number
}

export interface CharacterSheet {
  id: string
  createdAt: number
  updatedAt: number
  source: 'prompt' | 'image' | 'manual'
  referenceImage?: string          // dataURL (réduite)
  system: SystemKey

  // Identité
  name: string
  concept: string                  // classe / archétype
  ancestry: string                 // race / lignée
  background: string
  alignment: string
  level: number
  xp: number
  portraitPrompt: string           // prompt d'illustration généré

  // Combat
  ac: number
  hp: number
  maxHp: number
  tempHp: number
  hitDice: string
  speed: number
  initiative: number
  proficiencyBonus: number
  deathSaves: DeathSave
  conditions: ConditionState[]

  // Caractéristiques
  stats: StatBlock[]

  // Compétences
  skills: SkillEntry[]
  savingThrows: string[]

  // Capacités & équipement
  features: FeatureEntry[]
  languages: string[]
  inventory: InventoryItem[]
  currency: { pp: number; gp: number; ep: number; sp: number; cp: number }

  // Description
  appearance: string
  personalityTraits: string[]
  ideals: string
  bonds: string
  flaws: string
  backstory: string
  notes: string
}

export interface GeneratorSettings {
  provider: 'none' | 'openai' | 'anthropic' | 'gemini'
  apiKey: string
  model: string
  systemDefault: SystemKey
}

export const SYSTEM_LABELS: Record<SystemKey, string> = {
  'dnd5e': 'D&D 5e',
  'pathfinder2e': 'Pathfinder 2e',
  'call-of-cthulhu': "L'Appel de Cthulhu",
  'universal': 'Système universel',
}
