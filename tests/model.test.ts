import assert from 'node:assert/strict'
import test from 'node:test'
import { empty, coffee, physicalBag, journalShot, journal, remaining, saveShot, deleteShot, freshness } from '../src/model'
import { dateKey, instant } from '../src/dates'

const id = () => crypto.randomUUID()
function fixtures() {
  const profile = coffee.parse({ id: id(), name: 'Fictional bean', recipe: { dose: 18, yield: 36 } })
  const bag = physicalBag.parse({ id: id(), profile: profile.id, received: 250, date: '2026-01-01' })
  const second = { ...bag, id: id() }
  const shot = journalShot.parse({
    id: id(), bag: bag.id, date: '2026-01-01', at: '2026-01-01T09:00:00.123456+00:00', dose: 18, yield: 36,
  })
  return { data: { ...empty(), profiles: [profile], bags: [bag, second] }, profile, bag, second, shot }
}

test('one dose per ID, exact edit and delete reconciliation, independent bags', () => {
  const { data, bag, second, shot } = fixtures()
  assert.equal(remaining(data, bag), 250)
  const logged = journal.parse(saveShot(data, shot, false))
  assert.equal(remaining(logged, bag), 232)
  assert.equal(remaining(logged, second), 250)
  assert.equal(saveShot(logged, shot, false), logged)
  const edited = journal.parse(saveShot(logged, { ...shot, dose: 20 }, true))
  assert.equal(remaining(edited, bag), 230)
  const deleted = journal.parse(deleteShot(edited, shot.id))
  assert.equal(remaining(deleted, bag), 250)
  assert.equal(saveShot(deleted, shot, false), deleted)
  assert.equal(deleteShot(deleted, shot.id), deleted)
})

test('restore validates references, stock limits, version and missing optional fields', () => {
  const { data, shot, bag, profile } = fixtures()
  assert.equal(journal.parse(data).profiles[0].window, undefined)
  const withShot = saveShot(data, shot, false)
  assert.equal(journal.safeParse({ ...withShot, bags: [] }).success, false)
  assert.equal(journal.safeParse({ ...withShot, version: 2 }).success, false)
  assert.equal(journal.safeParse({ ...withShot, shots: [{ ...shot, dose: 251 }] }).success, false)
  assert.equal(journal.safeParse({ ...withShot, shots: [shot, shot] }).success, false)
  assert.equal(journal.parse({ ...withShot, bags: [{ ...bag, archived: true }] }).shots.length, 1)
  assert.equal(journal.safeParse({ ...withShot, profiles: [{ ...profile, best: id() }] }).success, false)
})

test('freshness handles missing dates, exact boundaries and legacy timestamps', () => {
  const { profile, bag } = fixtures()
  assert.equal(freshness(profile, bag).phase, null)
  const dated = { ...bag, roasted: '2026-01-01' }
  assert.equal(freshness(profile, dated, '2026-01-01').phase, 'Resting')
  assert.equal(freshness(profile, dated, '2026-01-06').phase, 'Peak')
  assert.equal(freshness(profile, dated, '2026-01-21').phase, 'Peak')
  assert.equal(freshness(profile, dated, '2026-01-22').phase, 'Fading')
  assert.equal(freshness({ ...profile, window: [4, 7, 27] }, dated, '2026-01-06').phase, 'Before peak')
  assert.equal(instant('2026-01-01T09:00:00.123456+00:00').toISOString(), '2026-01-01T09:00:00.123Z')
  assert.equal(dateKey('2026-02-29'), false)
})
