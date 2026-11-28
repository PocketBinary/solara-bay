import type { CharacterSheet, GeneratorSettings, SystemKey } from '../types'
import { emptySheet, statsFor, skillsFor, proficiencyBonusForLevel, abilityModifier } from './data'

// ─── Prompts système ─────────────────────────────────────────────────────────

export const SYSTEM_PROMPT = `Tu es un maître de jeu expert et un character designer. À partir de la demande de l'utilisateur (concept, image décrite, ou simple idée), tu génères une fiche de personnage complète et équilibrée pour un JDR.

Réponds UNIQUEMENT avec un objet JSON valide (sans markdown, sans commentaire) respectant ce schéma :
{
  "name": "string — nom évocateur et mémorable",
  "concept": "string — classe/archétype principal, ex: Rôdeur niveau 5",
  "ancestry": "string — race/espèce",
  "background": "string — passé du personnage",
  "alignment": "string — alignement en français",
  "level": number,
  "xp": number,
  "stats": [{"label":"FOR","full":"Force","value":number}, ... 6 entrées FOR/DEX/CON/INT/SAG/CHA],
  "ac": number,
  "maxHp": number,
  "hitDice": "string ex: 5d10",
  "speed": number,
  "proficiencyBonus": number,
  "skills": [{"name":"Athlétisme (FOR)","bonus":number,"proficient":true}, ... 8 à 12 compétences],
  "savingThrows": ["FOR","CON"],
  "features": [{"name":"Attaque sournoise","desc":"description concise"}, ... 3 à 6 capacités],
  "languages": ["Commun", ...],
  "inventory": [{"name":"Épée longue","qty":1,"note":"enchantée +1"}, ... 5 à 10 objets],
  "currency": {"pp":0,"gp":number,"ep":0,"sp":0,"cp":0},
  "appearance": "string — description physique visuelle riche (2-4 phrases), utile comme prompt d'illustration",
  "personalityTraits": ["trait 1", "trait 2"],
  "ideals": "string",
  "bonds": "string",
  "flaws": "string",
  "backstory": "string — histoire personnelle cohérente (3-6 phrases)",
  "portraitPrompt": "string — prompt optimisé pour générateur d'image (anglais), style illustration JDR, character reference sheet, full body, neutral background"
}
Règles : valeurs de caractéristiques réalistes (8-20 pour D&D 5e/PF2e, 20-90 pour Cthulhu), bonus de compétence calculés correctement, équipement cohérent avec le concept et le niveau, texte en français sauf portraitPrompt.`

export const IMAGE_PROMPT = `Tu analyses une image de référence de personnage de JDR (character sheet, illustration, photo). Extrais ou déduis toutes les informations visibles : nom si écrit, classe/race, caractéristiques chiffrées lisibles, équipements dessinés, apparence physique. Complète raisonnablement par des valeurs plausibles ce qui n'est pas visible. Réponds UNIQUEMENT avec le même format JSON que celui décrit dans le prompt système.`

// ─── Génération LLM ──────────────────────────────────────────────────────────

async function callLLM(settings: GeneratorSettings, userContent: string | object[], system: string): Promise<any> {
  const { provider, apiKey, model } = settings
  if (!apiKey) throw new Error('Clé API manquante — configurez un fournisseur dans ⚙️ Paramètres, ou laissez "Aucun" pour la génération locale.')

  if (provider === 'openai') {
    const res = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({
        model: model || 'gpt-4o-mini',
        messages: [
          { role: 'system', content: system },
          { role: 'user', content: userContent as any },
        ],
        temperature: 0.9,
        response_format: { type: 'json_object' },
      }),
    })
    if (!res.ok) throw new Error(`OpenAI ${res.status}: ${(await res.text()).slice(0, 300)}`)
    const data = await res.json()
    return JSON.parse(data.choices[0].message.content)
  }

  if (provider === 'anthropic') {
    const res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01',
        'anthropic-dangerous-direct-browser-access': 'true',
      },
      body: JSON.stringify({
        model: model || 'claude-sonnet-4-5',
        max_tokens: 4096,
        system,
        messages: [{ role: 'user', content: userContent as any }],
      }),
    })
    if (!res.ok) throw new Error(`Anthropic ${res.status}: ${(await res.text()).slice(0, 300)}`)
    const data = await res.json()
    return JSON.parse(data.content[0].text.replace(/```json|```/g, ''))
  }

  if (provider === 'gemini') {
    const m = model || 'gemini-2.0-flash'
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${m}:generateContent?key=${apiKey}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: system }] },
        contents: [{ role: 'user', parts: typeof userContent === 'string' ? [{ text: userContent }] : userContent as any }],
        generationConfig: { responseMimeType: 'application/json' },
      }),
    })
    if (!res.ok) throw new Error(`Gemini ${res.status}: ${(await res.text()).slice(0, 300)}`)
    const data = await res.json()
    return JSON.parse(data.candidates[0].content.parts[0].text)
  }

  throw new Error('Fournisseur inconnu')
}

// Fusionne une réponse LLM partielle dans une fiche vierge, en sanitisant tout.
function mergeLlmSheet(raw: any, system: SystemKey, source: 'prompt' | 'image', imageDataUrl?: string): CharacterSheet {
  const base = emptySheet(system)
  const s = (v: any, fb: string) => (typeof v === 'string' && v.trim() ? v.trim() : fb)
  const n = (v: any, fb: number) => (typeof v === 'number' && isFinite(v) ? v : fb)

  const sheet: CharacterSheet = {
    ...base,
    source,
    referenceImage: imageDataUrl ?? base.referenceImage,
    name: s(raw.name, base.name),
    concept: s(raw.concept, ''),
    ancestry: s(raw.ancestry, ''),
    background: s(raw.background, ''),
    alignment: s(raw.alignment, base.alignment),
    level: Math.max(1, Math.min(20, n(raw.level, 1))),
    xp: Math.max(0, n(raw.xp, 0)),
    ac: Math.max(0, Math.min(40, n(raw.ac, 12))),
    hp: 0,
    maxHp: Math.max(1, n(raw.maxHp, 10)),
    hitDice: s(raw.hitDice, '1d8'),
    speed: Math.max(0, n(raw.speed, 9)),
    proficiencyBonus: Math.max(0, Math.min(6, n(raw.proficiencyBonus, proficiencyBonusForLevel(n(raw.level, 1), system)))),
    appearance: s(raw.appearance, ''),
    ideals: s(raw.ideals, ''),
    bonds: s(raw.bonds, ''),
    flaws: s(raw.flaws, ''),
    backstory: s(raw.backstory, ''),
    notes: raw.notes ? String(raw.notes) : '',
    portraitPrompt: s(raw.portraitPrompt, ''),
    currency: raw.currency && typeof raw.currency === 'object'
      ? { pp: n(raw.currency.pp, 0), gp: n(raw.currency.gp, 0), ep: n(raw.currency.ep, 0), sp: n(raw.currency.sp, 0), cp: n(raw.currency.cp, 0) }
      : base.currency,
  }
  sheet.hp = sheet.maxHp

  // Stats
  if (Array.isArray(raw.stats) && raw.stats.length >= 4) {
    const tpl = statsFor(system)
    sheet.stats = tpl.map((t, i) => {
      const match = raw.stats.find((rs: any) => rs && typeof rs.label === 'string' && rs.label.toUpperCase().startsWith(t.label.slice(0, 2)))
      const maxV = system === 'call-of-cthulhu' ? 99 : system === 'universal' ? 10 : 30
      return { ...t, value: match ? Math.max(1, Math.min(maxV, n(match.value, t.value))) : t.value }
    })
  }

  // Skills
  if (Array.isArray(raw.skills) && raw.skills.length) {
    const tpl = skillsFor(system)
    sheet.skills = tpl.map(t => {
      const match = raw.skills.find((rs: any) => rs && typeof rs.name === 'string' &&
        rs.name.toLowerCase().includes(t.name.split(' ')[0].toLowerCase()))
      return match ? { ...t, bonus: n(match.bonus, 0), proficient: !!match.proficient } : t
    })
  }

  if (Array.isArray(raw.savingThrows)) sheet.savingThrows = raw.savingThrows.filter((x: any) => typeof x === 'string').slice(0, 6)
  if (Array.isArray(raw.features)) sheet.features = raw.features
    .filter((f: any) => f && typeof f.name === 'string')
    .map((f: any) => ({ name: s(f.name, 'Capacité'), desc: s(f.desc, '') }))
    .slice(0, 12)
  if (Array.isArray(raw.languages) && raw.languages.length) sheet.languages = raw.languages.filter((x: any) => typeof x === 'string').slice(0, 10)
  if (Array.isArray(raw.inventory)) sheet.inventory = raw.inventory
    .filter((it: any) => it && typeof it.name === 'string')
    .map((it: any) => ({ name: s(it.name, 'Objet'), qty: Math.max(1, n(it.qty, 1)), note: it.note ? String(it.note) : undefined }))
    .slice(0, 20)
  if (Array.isArray(raw.personalityTraits)) sheet.personalityTraits = raw.personalityTraits.filter((x: any) => typeof x === 'string').slice(0, 4)

  return sheet
}

// ─── Générateur local (sans API) ─────────────────────────────────────────────
// Moteur procédural : tables de noms, archétypes, traits, équipé par classe.

const FIRST_NAMES = ['Thalia', 'Bram', 'Ysolde', 'Korgath', 'Nyx', 'Aldric', 'Sable', 'Fenwick', 'Mira', 'Dorne', 'Vespera', 'Cael', 'Rowan', 'Zéphyrine', 'Grimjaw', 'Elowen', 'Varro', 'Lysandre', 'Orsik', 'Sylvara']
const LAST_NAMES = ['Cendrelune', 'Ferbois', 'Nuit-Vive', 'Bras-de-Foudre', 'Chantebrume', 'Givre-acier', 'Ombrevent', 'Emberlyn', 'Tournebraise', 'Valcor', 'Pudefer', 'Hautoie', 'Marchenuit', 'Braisefer', 'Venteloquve']

interface Archetype {
  concept: string; hd: string; primary: string[];
  weapons: string[]; gear: string[]; features: { name: string; desc: string }[]
  skillNames: string[]; saves: string[]; gold: [number, number]
}

const ARCHETYPES: Archetype[] = [
  {
    concept: 'Guerrier Vétéran', hd: '1d10', primary: ['FOR', 'CON'],
    weapons: ['Épée longue', 'Bouclier en acier', 'Javelines (4)'],
    gear: ['Armure de mailles', 'Sac à dos', 'Corde de chanvre (15 m)', 'Tente', 'Rations (5 jours)'],
    features: [
      { name: 'Retour d’adresse', desc: 'Une fois par repos court, récupérez tous vos dés de vie dépensés.' },
      { name: 'Action supplémentaire', desc: 'Attaquez deux fois au lieu d’une lorsque vous prenez l’action Attaquer.' },
    ],
    skillNames: ['Athlétisme (FOR)', 'Intimidation (CHA)', 'Survie (SAG)'], saves: ['FOR', 'CON'], gold: [20, 80],
  },
  {
    concept: 'Mage Arcaniste', hd: '1d6', primary: ['INT'],
    weapons: ['Dague rituelle', 'Bâton de noyer'],
    gear: ['Livre de sorts', 'Composantes (boîte)', 'Robe de jais brodée', 'Baguette d’identification', 'Encre et plumes'],
    features: [
      { name: 'Recouvrement arcanaque', desc: 'Récupérez des emplacements de sort lors d’un repos court.' },
      { name: 'Sorts préparés', desc: 'Main brûlante, Bouclier, Missile magique, Image mineure.' },
    ],
    skillNames: ['Arcanes (INT)', 'Histoire (INT)', 'Investigation (INT)'], saves: ['INT', 'SAG'], gold: [10, 40],
  },
  {
    concept: 'Rôdeur des Terres Sauvages', hd: '1d10', primary: ['DEX', 'SAG'],
    weapons: ['Arc long', 'Carquois (20 flèches)', 'Deux épées courtes'],
    gear: ['Veste de cuir cloutée', 'Piège à loups', 'Corde', 'Silex et amadou', 'Grignardage pour compagnon animal'],
    features: [
      { name: 'Compagnon animal', desc: 'Un corbeau nommé Ombré qui sert d’éclaireur.' },
      { name: 'Ennemi juré', desc: '+2 aux jets d’attaque et de sauvegarde contre les morts-vivants.' },
    ],
    skillNames: ['Discrétion (DEX)', 'Survie (SAG)', 'Perception (SAG)', 'Animalerie (SAG)'], saves: ['FOR', 'DEX'], gold: [15, 60],
  },
  {
    concept: 'Prêtresse de la Lumière', hd: '1d8', primary: ['SAG', 'CHA'],
    weapons: ['Masse d’armes', 'Bouclier en bois sacré'],
    gear: ['Symbole sacré en argent', 'Armure de cuir cloutée', 'Livret de prières', 'Encensoir', 'Eau bénite (x2)'],
    features: [
      { name: 'Canalisation de divinité', desc: 'Soins en zone ou renvoi des morts-vivants, 1/repos court.' },
      { name: 'Sorts de soutien', desc: 'Mot de guérison, Assistance, Lumière, Bouclier de foi.' },
    ],
    skillNames: ['Médecine (SAG)', 'Religion (INT)', 'Persuasion (CHA)', 'Intuition (SAG)'], saves: ['SAG', 'CHA'], gold: [20, 50],
  },
  {
    concept: 'Roublard des Bas-Fonds', hd: '1d8', primary: ['DEX', 'CHA'],
    weapons: ['Dagues (2)', 'Fronde'],
    gear: ['Outils de voleur', 'Tenue sombre', 'Corde fine', 'Crochet et échelle', 'Set de faux jeux'],
    features: [
      { name: 'Attaque sournoise', desc: '+1d6 dégâts supplémentaires contre une cible vulnérable.' },
      { name: 'Habileté rusée', desc: 'Escalade et course rapide sur surfaces verticales.' },
    ],
    skillNames: ['Discrétion (DEX)', 'Duperie (CHA)', 'Prestidigitation (DEX)', 'Investigation (INT)'], saves: ['DEX', 'INT'], gold: [10, 100],
  },
  {
    concept: 'Barde Ambulant', hd: '1d8', primary: ['CHA', 'DEX'],
    weapons: ['Rapière', 'Luth en bois d’if'],
    gear: ['Costume de scène', 'Carnet de chansons', 'Armure de cuir', 'Dés truqués (souvenir)'],
    features: [
      { name: 'Inspiration bardique', desc: 'Un allié gagne un d6 à ajouter à son jet, 1/repos court.' },
      { name: 'Versatilité', desc: 'Proficiente en deux compétences supplémentaires.' },
    ],
    skillNames: ['Interprétation (CHA)', 'Persuasion (CHA)', 'Histoire (INT)', 'Arcanes (INT)'], saves: ['DEX', 'CHA'], gold: [15, 70],
  },
]

const ANCESTRIES = [
  { name: 'Humain', bonus: 'Polyvalent — +1 à toutes les caractéristiques', speed: 9 },
  { name: 'Elfe', bonus: 'Vision dans le noir, sens aiguisés (+2 DEX)', speed: 9 },
  { name: 'Nain', bonus: 'Robuste (+2 CON), résistance au poison', speed: 7 },
  { name: 'Halfelin', bonus: 'Chance (+2 DEX), agile', speed: 7 },
  { name: 'Demi-Orque', bonus: 'Endurance implacable (+2 FOR)', speed: 9 },
  { name: 'Tieffelin', bonus: 'Résistance fire (+2 CHA)', speed: 9 },
  { name: 'Dragonborn', bonus: 'Souffle élémentaire (+2 FOR, +1 CHA)', speed: 9 },
  { name: 'Gnome', bonus: 'Esprit vif (+2 INT), illusionniste né', speed: 7 },
]

const BACKGROUNDS = ['Orphelin des rues', 'Noble déchu', 'Soldat mercenaire', 'Érudit de bibliothèque', 'Chasseur de primes', 'Artisan itinérant', 'Héritier maudit', 'Marin rescapé', 'Garde de cité', 'Pèlerin repentant']
const ALIGNMENTS = ['Loyal Bon', 'Neutre Bon', 'Chaotique Bon', 'Loyal Neutre', 'Absolument Neutre', 'Chaotique Neutre', 'Loyal Mauvais', 'Neutre Mauvais', 'Chaotique Mauvais']
const TRAITS = [
  'Je parle aux animaux avant les gens.', 'Rien ne me fait plus peur que le silence.',
  'Je collectionne les dettes et je les paie toujours.', 'Je mens mal mais je mens souvent.',
  'Je cite un proverbe douteux à chaque occasion.', 'Je dors moins de quatre heures par nuit.',
  'Je négocie même quand je n’ai rien à vendre.', 'La loyauté est mon unique religion.',
]
const IDEALS = ['Liberté — personne ne décide à ma place.', 'Devoir — ma parole vaut contrat.', 'Connaissance — tout peut être appris, tout.', 'Vengeance — la liste est longue, je suis patient.', 'Miséricorde — même les monstres pleurent.']
const BONDS = ['Je cherche le village dont on m’a chassé enfant.', 'Mon mentor a disparu dans les mines de Ferdelune.', 'Je protège ma petite sœur comme un rempart.', 'Une dette de sang lie ma famille depuis trois générations.']
const FLAWS = ['Je sous-estime systématiquement mes adversaires.', 'L’or disparaît de mes poches aussi vite qu’il y entre.', 'Je ne pardonne rien, jamais.', 'Quand tout s’effondre, je fuis en premier.']
const APPEARANCES = [
  'Silhouette élancée, manteau voyageur rapiécé, regard clair et direct, cicatrice fine traversant le sourcil gauche.',
  'Épaules larges, bras noueux, crase ras, peau basanée marquée de tatouages runiques sur les avant-bras.',
  'Cheveux longs attachés en tresse, sourire en coin permanent, doigts tachés d’encre et bagoux multiples.',
  'Grande stature voûtée, capuche toujours relevée, voix douce, mains gantées même en été.',
]
const STORYHOOKS = [
  'Rescapé·e d’un massacre dont il/elle est le seul témoin, {name} cherche la vérité derrière le silence des autorités.',
  'Autrefois prometteur·se, {name} a quitté son ordre après un serment brisé — et quelqu’un, quelque part, n’a pas oublié.',
  '{name} poursuit une carte héritée d’un inconnu mourant ; elle promet une fortune, ou une malédiction.',
  'Exilé·e pour un crime qu’il/elle n’a pas commis, {name} monnaie sa survie en aventures bien payées.',
]

function pick<T>(arr: T[]): T { return arr[Math.floor(Math.random() * arr.length)] }
function rand(min: number, max: number): number { return min + Math.floor(Math.random() * (max - min + 1)) }
function roll3d6(): number { return rand(3, 18) }

function generateLocal(prompt: string, system: SystemKey): CharacterSheet {
  const sheet = emptySheet(system)
  sheet.source = 'prompt'

  // Détection légère du concept dans le prompt
  const p = prompt.toLowerCase()
  let arch = pick(ARCHETYPES)
  if (/mage|sorci|sorc|wizard|ensorcel/.test(p)) arch = ARCHETYPES[1]
  else if (/guerri|combatt|barbare|chevali|fight|warrior/.test(p)) arch = ARCHETYPES[0]
  else if (/rôdeur|rodeur|ranger|chasseur|archer/.test(p)) arch = ARCHETYPES[2]
  else if (/pretre|prêtre|clerc|paladin|dieux/.test(p)) arch = ARCHETYPES[3]
  else if (/voleur|roublard|vadi|rogue|larzin/.test(p)) arch = ARCHETYPES[4]
  else if (/barde|bard|minstr|musicien/.test(p)) arch = ARCHETYPES[5]

  let anc = pick(ANCESTRIES)
  if (/elfe|elf/.test(p)) anc = ANCESTRIES[1]
  else if (/nain|dwarf/.test(p)) anc = ANCESTRIES[2]
  else if (/orque|half-?orc/.test(p)) anc = ANCESTRIES[4]
  else if (/tieffelin|tiefling|démon/.test(p)) anc = ANCESTRIES[5]
  else if (/halflin|halfelin|lapin/.test(p)) anc = ANCESTRIES[3]
  else if (/dragonborn|drakonide/.test(p)) anc = ANCESTRIES[6]
  else if (/gnome/.test(p)) anc = ANCESTRIES[7]

  // Nom extrait du prompt ("je m'appelle X") ou tiré des tables
  const nameMatch = prompt.match(/(?:nom|m'appelle|appelle-moi|name[:\s]+)\s*["']?([A-ZÀ-ſ][\w'’\- ]{2,24})["']?/i)
  sheet.name = nameMatch ? nameMatch[1].trim() : `${pick(FIRST_NAMES)} ${pick(LAST_NAMES)}`
  sheet.concept = arch.concept
  sheet.ancestry = anc.name
  sheet.background = pick(BACKGROUNDS)
  sheet.alignment = pick(ALIGNMENTS)
  sheet.level = 1
  sheet.xp = 0
  sheet.hitDice = arch.hd
  sheet.speed = anc.speed
  sheet.proficiencyBonus = 2

  // Caractéristiques : 3d6, boost des primaires
  sheet.stats = statsFor(system).map(st => {
    let v = roll3d6()
    if (arch.primary.includes(st.label)) v = Math.min(18, v + 2)
    return { ...st, value: v }
  })
  const dexMod = abilityModifier(sheet.stats.find(s => s.label === 'DEX' || s.label === 'AGI')?.value ?? 10, system)
  const conMod = abilityModifier(sheet.stats.find(s => s.label === 'CON')?.value ?? 10, system)
  sheet.ac = 10 + dexMod + (arch.weapons.some(w => /bouclier/.test(w)) ? 2 : 0) + (/mailles|cuir|armure/.test(arch.gear.join()) ? 2 : 0)
  sheet.maxHp = Math.max(2, 10 + conMod)
  sheet.hp = sheet.maxHp
  sheet.initiative = dexMod

  // Compétences : celles de l'archétype deviennent compétentes
  sheet.skills = skillsFor(system).map(sk => {
    const prof = arch.skillNames.includes(sk.name)
    const statLabel = sk.name.match(/\(([A-ZÉ]{3})\)/)?.[1]
    const mod = statLabel ? abilityModifier(sheet.stats.find(s => s.label === statLabel)?.value ?? 10, system) : 0
    return { ...sk, proficient: prof, bonus: prof ? mod + 2 : mod }
  }).sort((a, b) => Number(b.proficient) - Number(a.proficient)).slice(0, 12)
  sheet.savingThrows = arch.saves

  sheet.features = [...arch.features]
  sheet.languages = ['Commun', anc.name !== 'Humain' ? pick(['Elfique', 'Nain', 'Commun des langues', 'Infernal']) : 'Supernal'].filter(Boolean)
  sheet.inventory = [...arch.weapons.map(w => ({ name: w, qty: 1 })), ...arch.gear.map(g => ({ name: g, qty: 1 }))]
  sheet.currency.gp = rand(arch.gold[0], arch.gold[1])

  sheet.appearance = pick(APPEARANCES)
  sheet.personalityTraits = [pick(TRAITS), pick(TRAITS)].filter((v, i, a) => a.indexOf(v) === i)
  sheet.ideals = pick(IDEALS)
  sheet.bonds = pick(BONDS)
  sheet.flaws = pick(FLAWS)
  sheet.backstory = pick(STORYHOOKS).replace('{name}', sheet.name.split(' ')[0])
  sheet.notes = `Généré localement à partir du prompt : « ${prompt.slice(0, 120)}${prompt.length > 120 ? '…' : ''} »`
  sheet.portraitPrompt = `tabletop RPG character reference sheet, ${arch.concept.toLowerCase()}, ${anc.name.toLowerCase()} fantasy race, full body turnaround, front side back views, detailed costume, accessories and equipment labeled, painterly digital illustration, muted earthy palette, parchment background, concept art, high detail`

  return sheet
}

// ─── API publique ────────────────────────────────────────────────────────────

export async function generateFromPrompt(prompt: string, system: SystemKey, settings: GeneratorSettings): Promise<CharacterSheet> {
  if (settings.provider !== 'none' && settings.apiKey) {
    const raw = await callLLM(settings, `Concept demandé : ${prompt}\nSystème de jeu : ${system}`, SYSTEM_PROMPT)
    return mergeLlmSheet(raw, system, 'prompt')
  }
  // Simulation de latence réseau pour l'UX
  await new Promise(r => setTimeout(r, 600))
  return generateLocal(prompt, system)
}

export async function generateFromImage(imageDataUrl: string, hint: string, system: SystemKey, settings: GeneratorSettings): Promise<CharacterSheet> {
  if (settings.provider !== 'none' && settings.apiKey && supportsVision(settings)) {
    const raw = await callLLM(settings, visionContent(imageDataUrl, hint), `${SYSTEM_PROMPT}\n\n${IMAGE_PROMPT}`)
    return mergeLlmSheet(raw, system, 'image', imageDataUrl)
  }
  // Fallback local : analyse basique de l'image + génération procédurale
  await new Promise(r => setTimeout(r, 800))
  const sheet = generateLocal(hint || 'personnage illustré', system)
  sheet.source = 'image'
  sheet.referenceImage = imageDataUrl
  sheet.notes = `Fiche créée à partir d'une image de référence.${hint ? ` Indices fournis : « ${hint} »` : ''} (Ajoutez une clé API vision dans les paramètres pour une extraction automatique du contenu de l'image.)`
  return sheet
}

function supportsVision(s: GeneratorSettings): boolean {
  if (s.provider === 'openai') return /gpt-4o|gpt-4-turbo|chatgpt-4o/.test(s.model || 'gpt-4o-mini')
  if (s.provider === 'anthropic') return true
  if (s.provider === 'gemini') return true
  return false
}

function visionContent(imageDataUrl: string, hint: string): object[] {
  const b64 = imageDataUrl.split(',')[1]
  const mime = imageDataUrl.split(',')[0].match(/:(.*?);/)?.[1] ?? 'image/png'
  const text = `Analyse cette image de personnage / fiche de JDR. ${hint ? `Indices de l'utilisateur : ${hint}.` : ''} Génère la fiche JSON complète.`
  return [
    { type: 'text', text },
    { type: 'image_url', image_url: { url: `data:${mime};base64,${b64}` } },
  ]
}
