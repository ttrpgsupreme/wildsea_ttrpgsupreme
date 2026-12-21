async function enlarge(actor, src) {
  try {
    const viewer = new foundry.applications.apps.ImagePopout({
      src,
      uuid: actor.uuid,
      window: { title: actor.name, resizable: true },
    })
    await viewer.render({ force: true })
    if (!game.user.isGM) return
    const header = viewer.element?.querySelector('.window-header')
    if (!header || header.querySelector('.ws-show-art')) return
    const share = document.createElement('button')
    share.type = 'button'
    share.className = 'ws-show-art'
    share.title = 'Show this portrait to all connected players'
    share.innerHTML =
      '<i class="fa-solid fa-eye" aria-hidden="true"></i> Show to everyone'
    share.onclick = (e) => {
      e.stopPropagation()
      if (!game.user.isGM || share.disabled) return
      viewer.shareImage()
      share.disabled = true
      setTimeout(() => {
        share.disabled = false
      }, 1500)
    }
    header.insertBefore(share, header.querySelector(':scope > button'))
  } catch (e) {
    console.error('Wildsea portrait', e)
    ui.notifications.error('Unable to open this portrait.')
  }
}

export function bindPortrait(sheet, html) {
  const actor = sheet.actor ?? sheet.document
  if (!['player', 'ship'].includes(actor?.type)) return
  // The illustrated module supplies its own controls and private gallery from 1.10.
  const library = game.modules.get('wildsea-library')
  if (
    library?.active &&
    !foundry.utils.isNewerVersion('1.10.0', library.version)
  )
    return
  const root = html?.nodeType ? html : html?.[0]
  const image = root?.querySelector('.img img[data-edit="img"]')
  if (!image || image.classList.contains('ws-portrait')) return
  const box = image.parentElement,
    row = box.parentElement,
    identity = box.nextElementSibling
  if (!identity?.querySelector('#name')) return
  const editable = () =>
    actor.isOwner && !actor.pack && sheet.isEditable !== false
  const doc = image.ownerDocument
  const key = 'wildsea-library.layout.' + game.user.id + '.' + actor.type
  const layouts = ['Drawer', 'Panorama', 'Full figure']
  const uri = (src) =>
    src && !/^(?:[a-z]+:|\/)/i.test(src) ? foundry.utils.getRoute(src) : src
  const current = () => actor.img || image.getAttribute('src')
  const report = (e) => {
    console.error(e)
    ui.notifications.error(
      'Could not change this portrait. Check the image path and your permissions.',
    )
  }
  let busy = false
  async function save(src) {
    if (!editable() || busy || !src) return
    busy = true
    try {
      const test = new Image()
      test.src = uri(src)
      await test.decode()
      if (!editable()) throw Error('No longer editable')
      const updated = await actor.update({ img: src })
      if (!updated) throw Error('Portrait update cancelled')
      if (image.isConnected) image.src = uri(src)
      if (pop.matches(':popover-open')) pop.hidePopover()
    } catch (e) {
      report(e)
    } finally {
      busy = false
    }
  }
  box.classList.add('ws-portrait-wrap')
  row.classList.remove('flex', 'flexrow', 'flex0')
  row.classList.add('ws-identity')
  identity.classList.add('ws-nameplate')
  image.classList.add('ws-portrait')
  if (library?.active) image.classList.add('wl-portrait') // Avoid a second edit control with older modules.

  image.title = 'View ' + actor.name
  image.setAttribute('role', 'button')
  image.setAttribute('aria-label', image.title)
  image.tabIndex = 0
  const open = (e) => {
    e.preventDefault()
    e.stopImmediatePropagation()
    void enlarge(actor, uri(current()))
  }
  image.addEventListener('click', open, true)
  image.addEventListener(
    'keydown',
    (e) => {
      if (!e.repeat && ['Enter', ' '].includes(e.key)) open(e)
    },
    true,
  )
  const toggle = doc.createElement('button')
  toggle.type = 'button'
  toggle.className = 'ws-art-tab'
  toggle.innerHTML =
    '<i class="fa-solid fa-image" aria-hidden="true"></i> ' +
    (editable() ? 'Edit portrait' : 'Portrait') +
    ' <span>›</span>'
  toggle.setAttribute('aria-expanded', 'false')
  identity.append(toggle)
  const pop = doc.createElement('div')
  pop.popover = 'auto'
  pop.className = 'ws-portrait-drawer'
  pop.innerHTML =
    '<div class="ws-art-title"><strong></strong><button type="button" aria-label="Close portrait">×</button></div><button type="button" class="ws-art-view" title="Enlarge portrait"><img alt="View portrait"></button><div class="ws-art-controls">' +
    (editable()
      ? '<div class="ws-choices"><button type="button" class="ws-file">Browse files</button></div><details><summary>Enter image path</summary><div class="ws-path"><input type="text" aria-label="Image path" placeholder="Path or https://…"><button type="button">Save</button></div></details>'
      : '') +
    '<label>Sheet layout<select aria-label="Sheet layout">' +
    layouts
      .map((label, i) => '<option value="' + i + '">' + label + '</option>')
      .join('') +
    '</select></label></div>'
  row.append(pop)
  const q = (s) => pop.querySelector(s)
  q('strong').textContent = actor.name
  q('.ws-art-title button').onclick = () => pop.hidePopover()
  q('.ws-art-view').onclick = (e) => {
    pop.hidePopover()
    open(e)
  }
  function position() {
    const rect = row.getBoundingClientRect(),
      win = doc.defaultView
    const right = rect.right + 8,
      left = rect.left - pop.offsetWidth - 8
    pop.style.left =
      Math.max(
        6,
        right + pop.offsetWidth < win.innerWidth
          ? right
          : left >= 6
            ? left
            : win.innerWidth - pop.offsetWidth - 6,
      ) + 'px'
    pop.style.top =
      Math.max(6, Math.min(rect.top, win.innerHeight - pop.offsetHeight - 6)) +
      'px'
  }
  function layout(value) {
    row.dataset.layout = ['0', '1', '2'].includes(value) ? value : '0'
    q('select').value = row.dataset.layout
  }
  try {
    layout(localStorage.getItem(key))
  } catch {
    layout('0')
  }
  q('select').onchange = (e) => {
    layout(e.target.value)
    try {
      localStorage.setItem(key, row.dataset.layout)
    } catch {}
    position()
  }
  toggle.onclick = (e) => {
    e.preventDefault()
    e.stopPropagation()
    q('.ws-art-view img').src = uri(current())
    if (q('input')) q('input').value = current()
    pop.togglePopover()
    if (pop.matches(':popover-open')) position()
  }
  pop.ontoggle = () =>
    toggle.setAttribute('aria-expanded', String(pop.matches(':popover-open')))
  pop.addEventListener('keydown', (e) => e.stopPropagation())
  pop.addEventListener('change', (e) => e.stopPropagation())
  if (!editable()) return

  const file = q('.ws-file')
  if (!game.user.isGM && game.user.can?.('FILES_BROWSE') === false) {
    file.disabled = true
    file.title = 'The GM must grant file browsing access.'
  }
  file.onclick = async () => {
    pop.hidePopover()
    try {
      const Picker = foundry.applications.apps.FilePicker
      const picker = new (Picker.implementation ?? Picker)({
        type: 'image',
        current: current(),
        callback: save,
      })
      await picker.browse()
    } catch (e) {
      report(e)
    }
  }
  q('details').ontoggle = position
  q('.ws-path button').onclick = () => {
    const src = q('input').value.trim()
    if (
      !src ||
      /^(?!https?:)[a-z][a-z0-9+.-]*:/i.test(src) ||
      src.startsWith('//')
    )
      return ui.notifications.warn('Enter a Foundry image path or web address.')
    void save(src)
  }
  q('input').onkeydown = (e) => {
    if (e.key === 'Enter') {
      e.preventDefault()
      q('.ws-path button').click()
    }
  }
}
