import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { addMissing, readCharacters, readJournals } from '../system/importer/catalog.mjs'
import { joinRuns } from '../system/importer/pdf-text.mjs'

const noop = () => {}
test('same baseline in adjacent columns stays separate', () => {
  const runs = [264, 384].map(x => ({ x, y: 275, text: 'Example', width: 45 }))
  assert.equal(joinRuns(runs).length, 2)
})

test('readable pages only, escaped markup, safe retries and locked packs', async () => {
  const pdf = {
    numPages: 2, fingerprints: ['book'],
    getPage: async n => ({
      cleanup: noop,
      getTextContent: async () => ({
        items: [{ str: n === 1 ? '<sample>' : '2', transform: [1, 0, 0, 10, 0, 0] }],
      }),
    }),
  }
  await assert.rejects(readJournals(pdf, 'Book', 1, 3, noop), /range/)
  await assert.rejects(readCharacters(pdf, noop, {}, noop), /24-page/)
  const { docs, skipped } = await readJournals(pdf, 'Book', 1, 2, noop)
  assert.deepEqual(skipped, [2])
  assert.equal(docs[0].pages[0].text.content, '<p>&lt;sample&gt;</p>')
  const index = []
  const pack = {
    collection: 'world.test', documentName: 'JournalEntry',
    getIndex: async () => index,
    documentClass: { createDocuments: async batch => {
      index.push(...structuredClone(batch))
      return batch
    } },
  }
  const save = () => addMissing(pack, 'JournalEntry', docs, noop)
  assert.match(await save(), /Created 1/)
  index[0].name = 'GM edits'
  assert.match(await save(), /Created 0/)
  assert.equal(index[0].name, 'GM edits')
  index.length = 0
  assert.match(await save(), /Created 1/)
  pack.locked = true
  await assert.rejects(save(), /unlocked/)
})

test('Young Guns 02C against local Foundry PDF.js', { skip: !process.env.YOUNG_GUNS_PDF }, async () => {
  globalThis.DOMMatrix ??= class {}
  Math.sumPrecise ??= values => Array.from(values).reduce((a, b) => a + b, 0)
  const path = join(process.env.FOUNDRY_APP, 'node_modules/@foundryvtt/pdfjs/build/pdf.mjs')
  const pdfjs = await import(pathToFileURL(path))
  const task = pdfjs.getDocument({
    data: new Uint8Array(readFileSync(process.env.YOUNG_GUNS_PDF)), isEvalSupported: false,
  })
  try {
    const pdf = await task.promise
    const actors = await readCharacters(pdf, () => crypto.randomUUID(), pdfjs.OPS, noop)
    assert.equal(new Set(actors.map(a => a.name)).size, 21)
    for (const actor of actors) {
      assert.equal(actor.items.length, 8)
      assert.equal(actor.system.languages.lowSour, 3)
      assert.equal(actor.system.drives.length, 3)
      assert.equal(actor.system.mires.length, 3)
      const total = obj => Object.values(obj).reduce((a, b) => a + b, 0)
      assert.equal(total(actor.system.edges), actor === actors[5] ? 7 : 3)
      assert.equal(total(actor.system.skills) + total(actor.system.languages), 11)
    }
    assert.equal(actors[0].system.skills.hack, 2)
    assert.deepEqual(actors[0].items.slice(0, 4).map(a => a.system.track.max), [4, 4, 3, 3])
    const { docs } = await readJournals(pdf, 'Example', 1, 24, noop)
    assert.equal(docs.length, 24)
  } finally {
    await task.destroy()
  }
})
