import assert from 'node:assert/strict'
import { test } from 'node:test'
import { backupDue, installContext, month, parsePreferences, requestInstall, standalone } from '../src/install'

test('platform hints and standalone mode', () => {
  assert.deepEqual(installContext('Macintosh Instagram', 'MacIntel', 5), { platform: 'ios', embedded: true })
  assert.deepEqual(installContext('Android Reddit', '', 5), { platform: 'android', embedded: true })
  assert.deepEqual(installContext('Chrome Windows', 'Win32', 0), { platform: 'desktop', embedded: false })
  assert.equal(standalone(false, true), true)
  assert.equal(standalone(true), true)
  assert.equal(standalone(false), false)
})

test('native prompt reports choices and browser errors', async () => {
  for (const outcome of ['accepted', 'dismissed'] as const) {
    const event = Object.assign(new Event('beforeinstallprompt'), {
      prompt: async () => {}, userChoice: Promise.resolve({ outcome }),
    })
    assert.equal(await requestInstall(event), outcome)
    event.prompt = async () => { throw new Error('Unavailable') }
    assert.equal(await requestInstall(event), 'unavailable')
  }
})

test('reminder timing and stale preferences', () => {
  const now = month * 4
  const prefs = parsePreferences(JSON.stringify({ started: now - month }), now)
  assert.equal(backupDue(prefs, 1, now - 1), false)
  assert.equal(backupDue(prefs, 0, now), false)
  assert.equal(backupDue(prefs, 1, now), true)
  assert.equal(backupDue({ ...prefs, snoozed: now - 1 }, 1, now), false)
  for (const raw of [null, 'bad', '{"started":-1}', '{"started":99999999999999}']) {
    assert.equal(backupDue(parsePreferences(raw, now), 1, now), false)
  }
})
