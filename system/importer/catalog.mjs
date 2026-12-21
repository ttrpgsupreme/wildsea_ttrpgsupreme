import { readMarks } from './marks.mjs'
import { textRuns, joinRuns, cleanText, escapeHTML } from './pdf-text.mjs'

export async function linesOn(pdf, number) {
  const page = await pdf.getPage(number)
  try {
    return joinRuns(textRuns(await page.getTextContent()))
      .map(line => ({ ...line, text: cleanText(line.text) }))
      .filter(line => line.text)
  } finally {
    page.cleanup()
  }
}

// Baselines in PDF points, measured from the bottom of the Young Guns 02C sheets.
export function character(lines, page, randomID, { edges, skills, languages, tracks }) {
  const field = (y, left, right) => lines
    .filter(run => run.x >= left && run.x < right && Math.abs(run.y - y) < 4)
    .map(run => run.text).join(' ')
  const [bloodline, origin, post] = [366, 354, 342].map(y => field(y, 0, 200))
  const slim = y => ({ id: randomID(), text: field(y, 0, 245) })
  const drives = [213, 197, 181].map(slim)
  const mires = [124, 100, 76].map(y => ({
    ...slim(y), track: { max: 2, value: 0, burn: 0 },
  }))
  const aspects = [543, 494, 445, 396].map((y, i) => {
    const name = field(y, 530, 720)
    const details = lines.filter(run => run.x >= 530 && run.y < y - 5 && run.y > y - 44)
      .sort((a, b) => b.y - a.y).map(run => run.text).join(' ')
    return {
      name, type: 'aspect',
      system: { details: escapeHTML(details), track: { max: tracks[i], value: 0, burn: 0 } },
    }
  })
  const resources = lines.filter(run => run.x >= 250 && run.x < 510 && run.y > 40 && run.y < 290)
    .map(({ x, y, text }) => ({
      name: text, type: 'resource',
      system: { type: y > 165 ? (x < 370 ? 'salvage' : 'specimen') : (x < 370 ? 'whisper' : 'chart') },
    }))
  if (!bloodline || !origin || !post || [...drives, ...mires].some(row => !row.text)
    || aspects.some(item => !item.name || !item.system.details) || resources.length !== 4) {
    throw new Error(`Unexpected Young Guns layout on page ${page}. Check that you selected edition 02C.`)
  }
  return {
    name: [bloodline, origin, post].join(' '), type: 'player',
    system: { bloodline, origin, post, drives, mires, edges, skills, languages },
    items: [...aspects, ...resources],
    flags: { wildsea: { pdfSource: `young-guns-02c:${page}` } },
  }
}

export async function readCharacters(pdf, randomID, ops, status) {
  if (pdf.numPages !== 24 || !(await linesOn(pdf, 1)).some(row => /the wildsea/i.test(row.text))) {
    throw new Error('Select the 24-page Wildsea Young Guns 02C PDF.')
  }
  const actors = []
  for (let n = 4; n <= 24; n++) {
    status(`Reading character sheet ${n - 3} of 21…`)
    actors.push(character(await linesOn(pdf, n), n, randomID, await readMarks(pdf, n, ops)))
  }
  return actors
}

export async function readJournals(pdf, title, start, end, status) {
  if (!title || !Number.isInteger(start) || !Number.isInteger(end)
    || start < 1 || end < start || end > pdf.numPages) {
    throw new Error(`Enter a title and a page range within 1–${pdf.numPages}.`)
  }
  const docs = [], skipped = []
  for (let n = start; n <= end; n++) {
    status(`Reading PDF page ${n} of ${end}…`)
    const lines = await linesOn(pdf, n)
    if (!lines.some(line => /\p{L}/u.test(line.text))) {
      skipped.push(n)
      continue
    }
    const content = lines.map(line => escapeHTML(line.text)).join('<br>')
    docs.push({
      name: `${title} · ${String(n).padStart(3, '0')}`,
      flags: { wildsea: { pdfSource: `${pdf.fingerprints[0]}:${n}` } },
      pages: [{ name: `Page ${n}`, type: 'text', text: { format: 1, content: `<p>${content}</p>` } }],
    })
  }
  if (!docs.length) throw new Error('No readable text in this range. Scanned pages require OCR.')
  return { docs, skipped }
}

export async function addMissing(pack, type, docs, status) {
  if (pack.documentName !== type || pack.locked) {
    throw new Error(`Check that ${pack.collection} is an unlocked ${type} compendium.`)
  }
  const index = await pack.getIndex({ fields: ['flags.wildsea.pdfSource'] })
  const names = new Set(index.map(row => row.name))
  const sources = new Set(index.map(row => row.flags?.wildsea?.pdfSource))
  const missing = docs.filter(doc => !names.has(doc.name) && !sources.has(doc.flags.wildsea.pdfSource))
  let count = 0
  for (let i = 0; i < missing.length; i += 10) {
    status(`Saving to ${pack.collection} (${count}/${missing.length})…`)
    const batch = missing.slice(i, i + 10)
    const saved = await pack.documentClass.createDocuments(batch, { pack: pack.collection })
    if (saved.length !== batch.length) throw new Error('Incomplete write. Check the pack and rerun to fill gaps.')
    count += saved.length
  }
  return `Created ${count} in ${pack.collection}. Kept ${docs.length - count} existing entries.`
}
