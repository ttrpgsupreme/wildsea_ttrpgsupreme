import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { createRequire } from 'node:module'
import { pathToFileURL } from 'node:url'
import { join } from 'node:path'

const root = process.env.FOUNDRY_APP
assert.ok(root, 'Set FOUNDRY_APP to the Foundry v14 resources/app directory')
const read = path => readFileSync(path, 'utf8')
const json = path => JSON.parse(read(path))
await import(pathToFileURL(join(root, 'common/server.mjs')))
globalThis.release = new foundry.config.ReleaseData(json(join(root, 'package.json')).release)
assert.equal(release.generation, 14)
const manifest = new foundry.packages.BaseSystem(json('system.json'))
assert.equal(manifest.availability, CONST.PACKAGE_AVAILABILITY_CODES.VERIFIED)
for (const pack of manifest.packs) assert.ok(readdirSync(pack.path).length)
for (const language of manifest.languages) json(language.path)

globalThis.Handlebars = createRequire(join(root, 'package.json'))('handlebars')
const templates = readdirSync('templates', { recursive: true }).filter(p => p.endsWith('.hbs'))
for (const path of templates) Handlebars.precompile(read(join('templates', path)))

// Simulate the client lifecycle without launching a server or opening a world.
const hooks = new Map()
const listen = (key, fn) => hooks.set(key, fn)
const sheets = new Map()
const defaults = new Map()
const localize = key => key
class Application {
  render() { this.rendered = true }
  close() { this.rendered = false }
}
Object.assign(globalThis, {
  Hooks: { on: listen, once: listen },
  CONFIG: { Actor: {}, Item: {}, TextEditor: { enrichers: [] }, sounds: {} },
  Actor: class {}, Item: class {}, JournalEntry: class {},
  game: { release,
    user: { id: 'test' },
    i18n: { localize },
    settings: {
      registerMenu(scope, key, options) {
        assert.equal(scope, 'wildsea')
        assert.equal(key, 'pdfImporter')
        assert.ok(options.restricted)
      },
      register: (_, key, config) => defaults.set(key, config.default),
      get: (_, key) => defaults.get(key),
    },
  },
})
foundry.appv1 = {
  api: { Application, FormApplication: Application },
  sheets: { ActorSheet: Application, ItemSheet: Application },
}
foundry.applications = {
  api: { DialogV2: class {} },
  apps: { DocumentSheetConfig: {
    registerSheet(cls, scope, sheet, options) {
      assert.equal(scope, manifest.id)
      assert.ok(options.makeDefault)
      for (const type of options.types ?? ['journal']) sheets.set(type, sheet)
    },
  } },
  sheets: { journal: { JournalEntrySheet: Application } },
  handlebars: {
    loadTemplates(paths) {
      for (const path of paths) Handlebars.registerPartial(path, read(path.slice('systems/wildsea/'.length)))
    },
    renderTemplate: (path, data) => Handlebars.compile(read(path.slice('systems/wildsea/'.length)))(data),
  },
}
await import('../wildsea.js')
const bodyClasses = new Set()
globalThis.document = {
  querySelector: () => null,
  body: {
    dataset: {},
    classList: { toggle: (name, on) => on ? bodyClasses.add(name) : bodyClasses.delete(name) },
  },
}
hooks.get('init')()
hooks.get('ready')()
assert.equal(document.body.dataset.wildseaPause, 'ship')
assert.equal(bodyClasses.has('wildsea-still'), false)
const { applyPauseSettings } = await import('../system/config.js')
defaults.set('pauseStyle', 'firefly')
defaults.set('pauseMotion', false)
applyPauseSettings()
assert.equal(document.body.dataset.wildseaPause, 'firefly')
assert.equal(bodyClasses.has('wildsea-still'), true)
const { Actor: actors, Item: items } = json('template.json')
for (const type of [...actors.types, ...items.types, 'journal']) assert.ok(sheets.has(type), type)
const controls = { tokens: { tools: {} } }
hooks.get('getSceneControlButtons')(controls)
const button = controls.tokens.tools.wildseaDicePool
assert.equal(controls.tokens.tools.wildseaDeck.button, true)
assert.equal(typeof game.wildsea.openDeck, 'function')
assert.equal(typeof hooks.get('renderJournalDirectory'), 'function')
assert.equal(hooks.has('renderWildseaPlayerSheet'), false)
assert.equal(hooks.has('renderWildseaShipSheet'), false)
await button.onChange()
assert.equal(game.wildsea.dicePool.rendered, true)
await button.onChange()
assert.equal(game.wildsea.dicePool.rendered, false)

const { rollPool } = await import('../system/dice.js')
globalThis.Roll = class {
  constructor(formula) { this.formula = formula }
  async evaluate() {
    const values = this.formula === '3d6dh1kh' ? [6, 4, 4] : [6]
    this.total = values.at(-1)
    this.dice = [{ results: values.map(result => ({ result })) }]
    return this
  }
}
const [roll, outcome] = await rollPool({ skillDice: 3, cut: 1 })
assert.equal(roll.formula, '3d6dh1kh')
assert.equal(outcome.twist, true)
assert.equal(outcome.resultText, 'conflict')
assert.equal(outcome.results.find(r => r.cut).result, 6)
const [fallback, zero] = await rollPool({ ratingDice: 1, cut: 2 })
assert.equal(fallback.formula, '1d6kh')
assert.equal(zero.resultText, 'conflict')
console.log('Passed Foundry', release.version, 'manifest,', templates.length, 'templates, registration, controls and dice checks')

Handlebars.registerHelper({
  localize,
  concat: (...args) => args.slice(0, -1).join(''),
  eq: (a, b) => a === b,
  gt: (a, b) => a > b,
})
globalThis.ChatMessage = { getSpeaker: () => ({}), create: data => data }
const pool = game.wildsea.dicePool
pool.actor = { system: { edges: { grace: 1 }, skills: { hack: 2 } },
  items: new Map([['test', { name: 'Copper & Glass' }]]) }
const message = await pool.doRoll({
  edge: 'grace', skillLanguage: 'skills.hack', advantage: 0, cut: 1,
  aspect: 'test', impact: 'High',
})
assert.equal(message.author, game.user.id)
assert.equal(message.rolls[0].formula, '3d6dh1kh')
assert.match(message.content, /wildsea.twist/)
assert.match(message.content, /High impact/)
assert.match(message.content, /Copper &amp; Glass/)
assert.match(message.content, /wd-apply/)

const ship = new (sheets.get('ship'))()
ship.actor = { system: actors.ship }
const event = { preventDefault() {}, currentTarget: { dataset: { rating: 'speed' } } }
foundry.applications.api = { DialogV2: { wait: () => null } }
assert.equal(await ship.ratingRoll(event), undefined)
foundry.applications.api.DialogV2.wait = ({ buttons, content }) => {
  assert.doesNotMatch(content, /<form/)
  const form = { rating: { value: 'seals' }, cut: { value: '0' } }
  return buttons[0].callback(null, { form })
}
const shipMessage = await ship.ratingRoll(event)
assert.match(shipMessage.content, /wildsea.seals/)
assert.equal(shipMessage.rolls.length, 1)
console.log('Passed player and ship chat rolls and dialog cancellation')

Application.prototype.getData = function () {
  return { actor: this.actor, item: this.item, editable: true }
}
Handlebars.registerHelper({
  editor: () => '',
  selectOptions: () => '',
  ne: (a, b) => a !== b,
  not: value => !value,
  and: (...args) => args.slice(0, -1).every(Boolean),
  or: (...args) => args.slice(0, -1).some(Boolean),
  lt: (a, b) => a < b,
  lte: (a, b) => a <= b,
  gte: (a, b) => a >= b,
})
for (const model of [actors, items]) {
  for (const type of model.types) {
    const sheet = new (sheets.get(type))()
    const system = {}
    for (const key of model[type].templates ?? []) {
      foundry.utils.mergeObject(system, structuredClone(model.templates[key]))
    }
    foundry.utils.mergeObject(system, structuredClone(model[type]))
    if (model === actors) {
      const itemTypes = Object.fromEntries(items.types.map(key => [key, []]))
      sheet.actor = { type, system, items: [], itemTypes }
    } else sheet.item = { type, system, effects: [] }
    const context = await sheet.getData()
    const html = await foundry.applications.handlebars.renderTemplate(sheet.template, context)
    assert.match(html, /<form class="wildsea">/, type)
  }
}
console.log('Rendered all actor and item sheet types with simulated client data')
