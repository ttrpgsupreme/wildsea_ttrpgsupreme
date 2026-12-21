import { WILDSEA, registerSystemSettings, applyPauseSettings } from './system/config.js'
import {
  loadHandlebarsHelpers,
  loadHandlebarsPartials,
} from './system/preload.js'
import WildseaActor from './system/actor.js'
import { addDiceColor } from './system/dice.js'
import WildseaAspectSheet from './system/sheets/aspect.js'
import WildseaAttributeSheet from './system/sheets/attribute.js'
import WildseaDicePool from './system/applications/dice_pool.js'
import WildseaItem from './system/item.js'
import WildseaJournalSheet from './system/sheets/journal.js'
import WildseaPlayerSheet from './system/sheets/player.js'
import WildseaResourceSheet from './system/sheets/resource.js'
import WildseaShipSheet from './system/sheets/ship.js'
import WildseaShipItemSheet from './system/sheets/ship_item.js'
import WildseaAdversarySheet from './system/sheets/adversary.js'
import { setupEnrichers } from './system/enrichers.js'
import { runMigrations } from './system/migrations.js'
import { registerImporter } from './system/importer/menu.js'
import { registerDeck, openDeck } from './system/deck.js'
import { registerMaps } from './system/maps.js'

import * as WildseaTracks from './system/applications/tracks/index.js'

Hooks.once('init', () => {
  console.log('wildsea | Initializing')

  registerSystemSettings()
  if (game.release.generation >= 14) registerImporter()

  if (game.settings.get('wildsea', 'showDepth'))
    WILDSEA.shipRatings.push('depth')

  CONFIG.wildsea = WILDSEA
  game.wildsea = {}
  registerDeck()
  registerMaps()

  WildseaTracks.setup()

  loadHandlebarsPartials()
  loadHandlebarsHelpers()
  setupEnrichers()

  CONFIG.Actor.documentClass = WildseaActor
  CONFIG.Item.documentClass = WildseaItem

  const { DocumentSheetConfig } = foundry.applications.apps
  const register = (documentClass, sheet, types) =>
    DocumentSheetConfig.registerSheet(documentClass, 'wildsea', sheet, {
      makeDefault: true,
      types,
    })

  register(WildseaActor, WildseaPlayerSheet, ['player'])
  register(WildseaActor, WildseaShipSheet, ['ship'])
  register(WildseaActor, WildseaAdversarySheet, ['hazard'])
  register(WildseaItem, WildseaAspectSheet, ['aspect', 'temporaryTrack'])
  register(WildseaItem, WildseaResourceSheet, ['resource'])
  register(WildseaItem, WildseaShipItemSheet, ['design', 'fitting', 'undercrew'])
  register(WildseaItem, WildseaAttributeSheet, ['attribute'])
  register(JournalEntry, WildseaJournalSheet)
})

Hooks.once('ready', () => {
  applyPauseSettings()
  runMigrations()
  game.wildsea.dicePool = new WildseaDicePool()
})

Hooks.on('renderJournalEntryPageSheet', (_sheet, element) => {
  if (!game.user.isGM) return
  $(element)
    .off('click.wildsea')
    .on('click.wildsea', '.track[data-groups]', async (event) => {
      event.preventDefault()
      const result = await game.wildsea.trackDatabase.showTrackDialog(
        'wildsea.TRACKS.addTrack',
        event.currentTarget.dataset,
      )
      if (!result.cancelled) game.wildsea.trackDatabase.addTrack(result)
    })
})

Hooks.on('getSceneControlButtons', (controls) => {
  const tools = controls.tokens?.tools
  if (!tools) return
  tools.wildseaDeck = {
    name: 'wildseaDeck',
    title: 'Crew journal',
    icon: 'fa-solid fa-compass',
    order: Object.keys(tools).length,
    button: true,
    onChange: () => openDeck(),
  }
  tools.wildseaDicePool = {
    name: 'wildseaDicePool',
    title: 'wildsea.dicePoolTitle',
    icon: 'fa-solid fa-dice',
    order: Object.keys(tools).length,
    button: true,
    onChange: () => game.wildsea.dicePool.toggle(),
  }
})

Hooks.once('diceSoNiceReady', (dice3d) => {
  const dark = '#2e2c20'
  const mid = '#626256'
  const light = '#858778'

  addDiceColor(dice3d, 'wildsea-dark', 'Dark', dark)
  addDiceColor(dice3d, 'wildsea-mid', 'Mid', mid)
  addDiceColor(dice3d, 'wildsea-light', 'Light', light)
})
