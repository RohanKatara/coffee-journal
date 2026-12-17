import { z } from 'zod'
import { dateKey, instant, roastAge } from './dates'
import { purchaseLink } from './purchase'

const id = z.uuid()
const name = z.string().trim().min(1).max(120)
const note = z.string().max(4000).default('')
const url = z.string().max(2048).refine(value => !purchaseLink(value).error).default('')
const day = z.string().refine(dateKey, 'Invalid calendar date')
const stamp = z.string().max(64).refine(value =>
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,9})?(Z|[+-]\d{2}:\d{2})$/.test(value) &&
  Number.isFinite(instant(value).getTime()), 'Invalid timestamp')
const amount = z.number().min(0.01).max(100000).multipleOf(0.01)
const reading = z.number().min(0.01).max(1000).multipleOf(0.01)
const rating = z.number().int().min(1).max(5).nullish()
const recipe = z.object({ dose: reading, yield: reading, seconds: reading.nullish(), grind: reading.nullish() })
const window = z.tuple([z.number().int().min(0).max(365), z.number().int().min(0).max(365), z.number().int().min(0).max(365)])
  .refine(([rest, start, end]) => rest <= start && start <= end, 'Freshness days must be in order')
export const coffee = z.object({
  id, name, brand: z.string().trim().max(120).default(''), roast: z.enum(['', 'Light', 'Medium-light', 'Medium', 'Medium-dark', 'Dark']).default(''),
  recipe, fadingGrind: reading.nullish(), zeroPoint: z.number().min(-20).max(99).nullish(),
  window: window.nullish(), notes: note, url, rating, best: id.nullish(),
})
export const physicalBag = z.object({
  id, profile: id, best: id.nullish(), notes: note.optional(), url: url.optional(), received: amount, adjustment: z.number().min(-100000).max(100000).multipleOf(0.01).default(0),
  date: day, roasted: day.nullish(), archived: z.boolean().default(false), price: z.number().min(0).max(100000).nullish(),
})
export const journalShot = recipe.extend({
  id, bag: id, at: stamp, date: day, rating, notes: note, age: z.number().int().min(0).nullish(),
  phase: z.enum(['Resting', 'Before peak', 'Peak', 'Fading']).nullish(),
})
export const collection = z.object({
  id, kind: z.enum(['Regular', 'Wishlist']), profile: id.nullish(), name, brand: z.string().trim().max(120).default(''), url, notes: note,
})
export const journal = z.object({
  format: z.literal('coffee-journal'), version: z.literal(1),
  profiles: z.array(coffee).max(5000), bags: z.array(physicalBag).max(20000),
  shots: z.array(journalShot).max(50000), collections: z.array(collection).max(5000),
  retiredShots: z.array(id).max(50000).default([]),
  currency: z.enum(['USD', 'EUR', 'GBP', 'INR', 'CAD', 'AUD', 'JPY']).default('USD'),
}).superRefine((data, ctx) => {
  const profiles = new Map(data.profiles.map(profile => [profile.id, profile]))
  const bags = new Map(data.bags.map(bag => [bag.id, bag]))
  const shots = new Map(data.shots.map(shot => [shot.id, shot]))
  const spent = new Map<string, number>()
  const retired = new Set(data.retiredShots)
  const fail = (message: string) => ctx.addIssue({ code: 'custom', message })
  if (profiles.size !== data.profiles.length || bags.size !== data.bags.length ||
    shots.size !== data.shots.length || retired.size !== data.retiredShots.length ||
    new Set(data.collections.map(entry => entry.id)).size !== data.collections.length) fail('Duplicate record IDs')
  for (const shot of data.shots) {
    if (!bags.has(shot.bag) || retired.has(shot.id)) fail('Invalid shot reference')
    spent.set(shot.bag, (spent.get(shot.bag) ?? 0) + hundredths(shot.dose))
  }
  for (const bag of data.bags) {
    if (bag.best && shots.get(bag.best)?.bag !== bag.id) fail('Invalid bag best shot')
    if (!profiles.has(bag.profile)) fail('Missing bean profile')
    if (hundredths(bag.received) + hundredths(bag.adjustment) < (spent.get(bag.id) ?? 0)) fail('A bag would have negative stock')
  }
  for (const profile of data.profiles) {
    const shot = profile.best ? shots.get(profile.best) : undefined
    if (profile.best && (!shot || bags.get(shot.bag)?.profile !== profile.id)) fail('Invalid best shot reference')
  }
  for (const entry of data.collections) {
    if (entry.profile && !profiles.has(entry.profile)) fail('Invalid collection reference')
  }
})

export type Journal = z.infer<typeof journal>
export type Profile = z.infer<typeof coffee>
export type Bag = z.infer<typeof physicalBag>
export type Shot = z.infer<typeof journalShot>
export type Entry = z.infer<typeof collection>

export const empty = (): Journal => ({
  format: 'coffee-journal', version: 1, profiles: [], bags: [], shots: [], collections: [], retiredShots: [], currency: 'USD',
})
const hundredths = (grams: number) => Math.round(grams * 100)

export function remaining(data: Journal, bag: Bag) {
  const used = data.shots.reduce((total, shot) => shot.bag === bag.id ? total + hundredths(shot.dose) : total, 0)
  return (hundredths(bag.received) + hundredths(bag.adjustment) - used) / 100
}

export function freshness(profile: Profile, bag: Bag, date?: string) {
  const age = roastAge(bag.roasted, date)
  if (age == null) return { age, phase: null }
  const [rest, start, end] = profile.window ?? [4, 5, 20]
  const phase = age > end ? 'Fading' : age >= start ? 'Peak' : age <= rest ? 'Resting' : 'Before peak'
  return { age, phase } as const
}

export function saveShot(data: Journal, shot: Shot, editing: boolean): Journal {
  const existing = data.shots.find(row => row.id === shot.id)
  if (data.retiredShots.includes(shot.id) || (existing && !editing)) return data
  if (editing && !existing) throw new Error('This shot no longer exists.')
  const bag = data.bags.find(row => row.id === shot.bag)
  if (!bag || ((bag.archived || bag.date > shot.date) && existing?.bag !== bag.id)) {
    throw new Error('Select a bag that was available on the shot date.')
  }
  if (existing && existing.bag !== bag.id) throw new Error('A shot stays linked to its original bag.')
  return { ...data, shots: upsert(data.shots, shot) }
}

export function deleteShot(data: Journal, id: string): Journal {
  if (!data.shots.some(shot => shot.id === id)) return data
  return {
    ...data, shots: data.shots.filter(shot => shot.id !== id),
    retiredShots: [...data.retiredShots, id],
    bags: data.bags.map(bag => bag.best === id ? { ...bag, best: null } : bag),
    profiles: data.profiles.map(profile => profile.best === id ? { ...profile, best: null } : profile),
  }
}

export function upsert<T extends { id: string }>(rows: T[], value: T) {
  return rows.some(row => row.id === value.id)
    ? rows.map(row => row.id === value.id ? value : row)
    : [...rows, value]
}
