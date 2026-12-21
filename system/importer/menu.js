import { withPDF } from './pdf-source.mjs'
import { addMissing, readCharacters, readJournals } from './catalog.mjs'

let running = false

async function runImport(form, status) {
  const file = form.querySelector('[name=pdf]').files[0]
  if (!file) throw new Error('Choose a local PDF.')
  const actors = form.querySelector('[name=mode]').value === 'actors'
  const type = actors ? 'Actor' : 'JournalEntry'
  const name = actors ? 'wildsea-young-guns' : 'wildsea-pdf-library'
  const label = actors ? 'Wildsea · Young Guns' : 'Wildsea · PDF Library'
  status('Opening PDF…')
  const { docs, skipped } = await withPDF({ data: new Uint8Array(await file.arrayBuffer()) }, async (pdf, pdfjs) => {
    if (actors) {
      return { docs: await readCharacters(pdf, () => foundry.utils.randomID(), pdfjs.OPS, status), skipped: [] }
    }
    const title = form.querySelector('[name=title]').value.trim() || file.name.replace(/\.pdf$/i, '')
    const start = Number(form.querySelector('[name=start]').value || 1)
    const end = Number(form.querySelector('[name=end]').value || pdf.numPages)
    return readJournals(pdf, title, start, end, status)
  })

  const pack = game.packs.get(`world.${name}`) ??
    await foundry.documents.collections.CompendiumCollection.createCompendium({
      name, label, type, ownership: { PLAYER: 'NONE', TRUSTED: 'NONE', ASSISTANT: 'NONE' },
    })
  const result = await addMissing(pack, type, docs, status)
  return skipped.length ? `${result} No text on pages ${skipped.join(', ')}.` : result
}

export function registerImporter() {
  class Importer extends foundry.applications.api.DialogV2 {
    constructor(options = {}) {
      const content = document.createElement('div')
      content.innerHTML = `
          <p>Choose a PDF you own. It stays on this device. Extracted documents are saved in world compendiums. Existing entries are preserved.</p>
          <label>Source PDF <input type="file" name="pdf" accept="application/pdf,.pdf" required></label>
          <label>Import as
            <select name="mode">
              <option value="actors">Young Guns 02C · 21 player actors</option>
              <option value="journal">PDF Library · text journals by page</option>
            </select>
          </label>
          <p data-actors>Review the edges on PDF page 9. Its sheet has extra marks. Only named edges are imported.</p>
          <fieldset data-journal hidden>
            <legend>PDF pages (leave blank for the entire book)</legend>
            <label>Book title <input type="text" name="title" placeholder="Use filename"></label>
            <label>First page <input type="number" min="1" name="start"></label>
            <label>Last page <input type="number" min="1" name="end"></label>
          </fieldset>
          <p role="status" aria-live="polite"></p>`
      super({
        ...options,
        window: { title: 'Wildsea PDF Import' },
        position: { width: 500 },
        form: { closeOnSubmit: false },
        content,
        buttons: [{ action: 'import', label: 'Import PDF', default: true,
          callback: (_event, _button, app) => app.importPDF() }],
      })
      this.addEventListener('render', () => {
        const mode = this.element.querySelector('[name=mode]')
        mode.addEventListener('change', () => {
          this.element.querySelector('[data-journal]').hidden = mode.value !== 'journal'
          this.element.querySelector('[data-actors]').hidden = mode.value === 'journal'
          this.setPosition({ height: 'auto' })
        })
      })
    }

    async importPDF() {
      if (!game.user.isGM || running) return
      running = true
      const output = this.element.querySelector('[role=status]')
      const status = message => { output.textContent = message }
      try {
        const result = await runImport(this.element, status)
        status(result)
        ui.notifications.info('Wildsea import complete.')
      } catch (error) {
        console.error('wildsea | PDF import failed', error)
        status(error.message)
        ui.notifications.error('Wildsea import stopped. Check the importer for details.')
      } finally {
        running = false
      }
    }
  }

  game.settings.registerMenu('wildsea', 'pdfImporter', {
    name: 'Wildsea PDF Import', label: 'Open Importer', restricted: true,
    hint: 'Build player actors or a searchable journal library from local PDFs.',
    icon: 'fa-solid fa-book-open', type: Importer,
  })
}
