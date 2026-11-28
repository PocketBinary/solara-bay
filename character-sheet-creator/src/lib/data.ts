import type { CharacterSheet, SystemKey, StatBlock } from '../types'

// ─── Tables de données par système ───────────────────────────────────────────

export const DND5E_STATS: StatBlock[] = [
  { label: 'FOR', full: 'Force', value: 10 },
  { label: 'DEX', full: 'Dextérité', value: 10 },
  { label: 'CON', full: 'Constitution', value: 10 },
  { label: 'INT', full: 'Intelligence', value: 10 },
  { label: 'SAG', full: 'Sagesse', value: 10 },
  { label: 'CHA', full: 'Charisme', value: 10 },
]

export const PF2E_STATS: StatBlock[] = [
  { label: 'FOR', full: 'Force', value: 10 },
  { label: 'DEX', full: 'Dextérité', value: 10 },
  { label: 'CON', full: 'Constitution', value: 10 },
  { label: 'INT', full: 'Intelligence', value: 10 },
  { label: 'SAG', full: 'Sagesse', value: 10 },
  { label: 'CHA', full: 'Charisme', value: 10 },
]

export const COC_STATS: StatBlock[] = [
  { label: 'FOR', full: 'Force', value: 50 },
  { label: 'AGI', full: 'Agilité', value: 50 },
  { label: 'CON', full: 'Constitution', value: 50 },
  { label: 'INT', full: 'Intelligence', value: 50 },
  { label: 'POU', full: 'Pouvoir', value: 50 },
  { label: 'DEX', full: 'Dextérité', value: 50 },
  { label: 'APP', full: 'Apparence', value: 50 },
  { label: 'ÉDU', full: 'Éducation', value: 50 },
  { label: 'SAN', full: 'Sanité', value: 65 },
]

export const UNIVERSAL_STATS: StatBlock[] = [
  { label: 'PHY', full: 'Physique', value: 3 },
  { label: 'AGI', full: 'Agilité', value: 3 },
  { label: 'MEN', full: 'Mental', value: 3 },
  { label: 'SOC', full: 'Social', value: 3 },
]

export const DND5E_SKILLS = [
  'Acrobaties (DEX)', 'Animalerie (SAG)', 'Arcanes (INT)', 'Athlétisme (FOR)',
  'Déguisement (CHA)', 'Discrétion (DEX)', 'Duperie (CHA)', 'Histoire (INT)',
  'Intimidation (CHA)', 'Interprétation (CHA)', 'Investigation (INT)',
  'Perception (SAG)', 'Persuasion (CHA)', 'Prestidigitation (DEX)',
  'Religion (INT)', 'Survie (SAG)',
]

export const PF2E_SKILLS = [
  'Acrobaties (DEX)', 'Arcanes (INT)', 'Art de la Guerre (SAG)', 'Athlétisme (FOR)',
  'Discrétion (DEX)', 'Diplomatie (CHA)', 'Escroquerie (CHA)', 'Intimidation (CHA)',
  'Médecine (SAG)', 'Nature (SAG)', 'Occultisme (INT)', 'Religion (INT)',
  'Société (CHA)', 'Survie (SAG)', 'Thiururgie (CHA)', 'Falsification (DEX)',
]

export const COC_SKILLS = [
  'Art', 'Bibliothèque', 'Discrétion', 'Escroquerie', 'Équitation', 'Intimider',
  'Langue maternelle', 'Listener', 'Médecine', 'Navigation', 'Occulte',
  'Persuader', 'Photographie', 'Psichologie', 'Premiers secours', 'Recherche',
  'Régler ses comptes', 'Se cacher', 'Surveiller', 'Vigilance',
]

export const UNIVERSAL_SKILLS = [
  'Combat', 'Furtivité', 'Savoir', 'Perception', 'Dialogue', 'Précision',
]

export const CONDITIONS = [
  'Aveuglé', 'Charmed (Charmé)', 'Endurci (Pétrifié)', 'Épuisé', 'Effrayé',
  'Empoisonné', 'Enchaîné', 'Inconscient', 'Paralysé', 'Pétrifié', 'Terrassé',
]

const CONDITION_IDS = [
  'blinded', 'charmed', 'deafened', 'exhaustion', 'frightened', 'poisoned',
  'prone', 'unconscious', 'paralyzed', 'petrified', 'stunned', 'grappled',
]

export function statsFor(system: SystemKey): StatBlock[] {
  switch (system) {
    case 'dnd5e': return DND5E_STATS.map(s => ({ ...s }))
    case 'pathfinder2e': return PF2E_STATS.map(s => ({ ...s }))
    case 'call-of-cthulhu': return COC_STATS.map(s => ({ ...s }))
    case 'universal': return UNIVERSAL_STATS.map(s => ({ ...s }))
  }
}

export function skillsFor(system: SystemKey) {
  const names =
    system === 'dnd5e' ? DND5E_SKILLS :
    system === 'pathfinder2e' ? PF2E_SKILLS :
    system === 'call-of-cthulhu' ? COC_SKILLS : UNIVERSAL_SKILLS
  return names.map(n => ({ name: n, bonus: 0, proficient: false }))
}

export function proficiencyBonusForLevel(level: number, system: SystemKey): number {
  if (system === 'call-of-cthulhu') return 0
  return Math.min(6, 2 + Math.floor((level - 1) / 4))
}

let idCounter = 0
export function newId(): string {
  idCounter += 1
  return `c-${Date.now().toString(36)}-${idCounter}-${Math.random().toString(36).slice(2, 7)}`
}

export function emptySheet(system: SystemKey = 'dnd5e'): CharacterSheet {
  const now = Date.now()
  return {
    id: newId(),
    createdAt: now,
    updatedAt: now,
    source: 'manual',
    system,
    name: 'Nouveau personnage',
    concept: '',
    ancestry: '',
    background: '',
    alignment: 'Neutre',
    level: 1,
    xp: 0,
    portraitPrompt: '',
    ac: 10,
    hp: 10,
    maxHp: 10,
    tempHp: 0,
    hitDice: '1d8',
    speed: 9,
    initiative: 0,
    proficiencyBonus: proficiencyBonusForLevel(1, system),
    deathSaves: { successes: 0, failures: 0 },
    conditions: CONDITION_IDS.map((id, i) => ({ id, label: CONDITIONS[i], checked: false })),
    stats: statsFor(system),
    skills: skillsFor(system),
    savingThrows: [],
    features: [],
    languages: ['Commun'],
    inventory: [],
    currency: { pp: 0, gp: 0, ep: 0, sp: 0, cp: 0 },
    appearance: '',
    personalityTraits: [],
    ideals: '',
    bonds: '',
    flaws: '',
    backstory: '',
    notes: '',
  }
}

// ─── Utilitaires dés ─────────────────────────────────────────────────────────

export function rollDie(sides: number): number {
  return 1 + Math.floor(Math.random() * sides)
}

export function rollStat(): number {
  const dice = [rollDie(6), rollDie(6), rollDie(6), rollDie(6)].sort((a, b) => b - a)
  return dice[0] + dice[1] + dice[2]
}

export function abilityModifier(value: number, system: SystemKey): number {
  if (system === 'call-of-cthulhu') return Math.floor(value / 10) - 5
  if (system === 'universal') return value
  return Math.floor((value - 10) / 2)
}

export function modStr(mod: number): string {
  return mod >= 0 ? `+${mod}` : `${mod}`
}
