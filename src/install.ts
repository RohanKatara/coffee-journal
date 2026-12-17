export type Platform = 'ios' | 'android' | 'desktop'

export interface InstallEvent extends Event {
  prompt(): Promise<unknown>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

export function installContext(agent: string, device: string, touches: number) {
  const platform: Platform = /iPhone|iPad|iPod/i.test(agent) || (device === 'MacIntel' && touches > 1)
    ? 'ios' : /Android/i.test(agent) ? 'android' : 'desktop'
  return { platform, embedded: /Instagram|Reddit|\bwv\b/i.test(agent) }
}

export function standalone(displayMode: boolean, ios?: boolean) {
  return displayMode || ios === true
}

export async function requestInstall(event: InstallEvent) {
  try {
    await event.prompt()
    return (await event.userChoice).outcome
  } catch {
    return 'unavailable'
  }
}

export const month = 30 * 24 * 60 * 60 * 1000
const key = 'coffee-journal:presentation:v1'
type Preferences = { hideInstall?: boolean; hideGuide?: boolean; started?: number; snoozed?: number }

export function parsePreferences(raw: string | null, now = Date.now()): Preferences {
  try {
    const value = JSON.parse(raw ?? '{}')
    const date = (field: unknown) => typeof field === 'number' && Number.isFinite(field) && field > 0 && field <= now ? field : undefined
    return {
      hideInstall: value?.hideInstall === true,
      hideGuide: value?.hideGuide === true,
      started: date(value?.started),
      snoozed: date(value?.snoozed),
    }
  } catch {
    return {}
  }
}

export function readPreferences() {
  try { return parsePreferences(localStorage.getItem(key)) } catch { return {} }
}

export function writePreferences(change: Preferences) {
  try { localStorage.setItem(key, JSON.stringify({ ...readPreferences(), ...change })) } catch { /* In-memory preferences still apply. */ }
}

export function backupDue(prefs: Preferences, shots: number, now = Date.now()) {
  return shots > 0 && prefs.started != null && now - Math.max(prefs.started, prefs.snoozed ?? 0) >= month
}
