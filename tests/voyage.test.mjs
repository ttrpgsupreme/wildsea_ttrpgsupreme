import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  sail,
  watch,
  threat,
  advance,
  refit,
  transfer,
} from '../system/voyage.mjs'

test('Watch and threat use the three result bands', () => {
  const dice = [1, 2, 3, 4, 5, 6]
  assert.deepEqual(dice.map(watch), [
    'Nature',
    'Nature',
    'Nature',
    'Order',
    'Order',
    'Peace',
  ])
  assert.deepEqual(dice.map(threat), [
    'Immediate danger',
    'Immediate danger',
    'Immediate danger',
    'Danger with a reward',
    'Danger with a reward',
    'Safe opportunity',
  ])
})

test('Movement respects pending watch, anchor, and arrival', () => {
  const v = { destination: 'Port', turn: 0, value: 0, max: 3 }
  const first = sail(v, 'Forge Ahead')
  assert.equal(first.value, 2)
  assert.throws(() => sail(first, 'Cut a Path'))
  const anchor = sail({ ...first, pending: false }, 'Drop Anchor')
  assert.equal(anchor.value, 2)
  assert.equal(anchor.pending, false)
  const last = sail(anchor, 'Forge Ahead')
  assert.equal(last.value, 3)
  assert.throws(() => sail({ ...last, pending: false }, 'Cut a Path'))
  assert.equal(sail(v, 'Cut a Path').value, 1)
  assert.equal(v.value, 0)
})

test('Milestone projects allow either a major or up to three minors', () => {
  const major = { subtype: 'major' },
    minor = { subtype: 'minor' },
    project = { value: 0, max: 6 }
  for (const bad of [[], [major, minor], [major, major], Array(4).fill(minor)])
    assert.throws(() => advance(project, bad))
  const next = advance(project, [minor, minor, minor])
  assert.equal(next.value, 3)
  assert.equal(advance(next, [major]).value, 6)
  assert.equal(advance({ ...next, value: 5 }, [major]).value, 6)
})

test('Refits check stakes and damage including burned boxes exactly once', () => {
  const part = (id, value) => ({
    id,
    type: 'design',
    system: { stakes: 2, ratingMods: [{ rating: 'seals', value }] },
  })
  const list = [part('a', 3)],
    ratings = { seals: { value: 3, burn: 1 } }
  assert.equal(refit(list, 'a', part('b', 2), ratings, 2).valid, true)
  assert.equal(refit(list, 'a', part('b', 1), ratings, 2).valid, false)
  assert.equal(refit(list, null, part('b', 7), ratings, 3).valid, false)
  assert.equal(refit(list, null, part('b', 7), ratings, 4).projected.seals, 8)
})

test('Transfers require ownership and roll back a failed source deletion', async () => {
  let created = false
  const source = {
    isOwner: true,
    type: 'resource',
    toObject: () => ({ _id: 'old' }),
    delete: async () => {
      throw Error('locked')
    },
  }
  const recipient = {
    isOwner: false,
    createEmbeddedDocuments: async (_, rows) => {
      assert.equal(rows[0]._id, undefined)
      created = true
      return [{ delete: async () => (created = false) }]
    },
  }
  await assert.rejects(transfer(source, recipient), /owner/)
  recipient.isOwner = true
  await assert.rejects(transfer(source, recipient), /locked/)
  assert.equal(created, false)
})
