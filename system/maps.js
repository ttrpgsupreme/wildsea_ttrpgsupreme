const maps = [
  ['crown-crossing', 'Crown Crossing', 'Treetop paths'],
  ['sawprow', 'Sawprow', 'Ship deck'],
  ['common-floor', 'Common Floor', 'Bare timber'],
  ['hanging-wharf', 'Hanging Wharf', 'Trading platform'],
  ['drowned-courtyard', 'Drowned Courtyard', 'Overgrown ruins']
]

const path = (id, thumb = false) => `systems/wildsea/assets/maps/${id}${thumb ? '-thumb' : ''}.webp`

export function registerMaps() {
  Hooks.on('renderSceneDirectory', (_app, html) => {
    if (!game.user.isGM) return
    const header = (html?.[0] ?? html)?.querySelector?.('.directory-header')
    if (!header || header.querySelector('.ws-maps-launch')) return
    const button = document.createElement('button')
    button.type = 'button'
    button.className = 'wj-launch ws-maps-launch'
    button.innerHTML = '<i class="fa-solid fa-map"></i><span>Wildsea Maps</span>'
    button.onclick = openMaps
    header.append(button)
  })
}

function openMaps() {
  if (!game.user.isGM || document.getElementById('ws-maps')) return
  const dialog = document.createElement('dialog')
  dialog.id = 'ws-maps'
  dialog.setAttribute('aria-label', 'Wildsea Maps')
  dialog.innerHTML = `
    <header><strong>Wildsea Maps</strong><button aria-label="Close">×</button></header>
    <main>
      <nav aria-label="Choose a map">${maps.map(([id, name, terrain]) =>
        `<button><img alt="" src="${foundry.utils.getRoute(path(id, true))}"><span>${name}<small>${terrain}</small></span></button>`
      ).join('')}</nav>
      <figure><img></figure>
    </main>
    <footer>
      <label><input type="checkbox"> Square grid · 24 × 16</label>
      <button>Create Scene</button>
    </footer>`
  const preview = dialog.querySelector('figure')
  const choices = [...dialog.querySelectorAll('nav button')]
  const grid = dialog.querySelector('input')
  const create = dialog.querySelector('footer button')
  let selected
  function select(index) {
    selected = maps[index]
    choices.forEach((button, i) => button.setAttribute('aria-pressed', String(i === index)))
    const [id, name] = selected
    preview.firstElementChild.alt = name
    preview.firstElementChild.src = foundry.utils.getRoute(path(id))
  }
  choices.forEach((button, i) => { button.onclick = () => select(i) })
  grid.onchange = () => preview.classList.toggle('square', grid.checked)
  dialog.querySelector('header button').onclick = () => dialog.close()
  dialog.onclose = () => dialog.remove()
  create.onclick = async () => {
    if (create.disabled || !game.user.isGM) return
    create.disabled = true
    const [id, name] = selected
    try {
      // Foundry 14 converts this v13 background into the scene's initial level on creation.
      const scene = await Scene.create({
        name, thumb: path(id, true), background: { src: path(id) },
        width: 1536, height: 1024, active: false, navigation: false, tokenVision: false,
        grid: { size: 64, type: grid.checked ? CONST.GRID_TYPES.SQUARE : CONST.GRID_TYPES.GRIDLESS }
      })
      if (scene) {
        dialog.close()
        ui.notifications.info(`Created ${name} in Scenes.`)
      }
    } catch (error) {
      ui.notifications.error(`Could not create ${name}: ${error.message}`)
    } finally {
      create.disabled = false
    }
  }
  select(0)
  document.body.append(dialog)
  dialog.showModal()
}
