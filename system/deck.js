import {
  range,
  watch,
  threat,
  sail,
  advance,
  refit,
  transfer,
} from './voyage.mjs'

const esc = (x) =>
  String(x ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
const owned = (a) => {
  if (!a?.isOwner) throw Error('Owner permission required.')
}
const flag = (a, k, d) => a?.getFlag('wildsea', k) ?? d
const uid = () => foundry.utils.randomID()
const items = (a) => Array.from(a?.items ?? [])
const progress = (n, max) =>
  `<progress max="${esc(max)}" value="${esc(n)}"></progress><b>${esc(n)} / ${esc(max)}</b>`
const portrait = (a) => `<img src="${esc(a.img)}" alt="">`
const field = (label, id, value = '', type = 'text') =>
  `<label>${esc(label)}<input type="${type}" name="${id}" value="${esc(value)}" maxlength="240"></label>`
const select = (label, id, opts, value) =>
  `<label>${esc(label)}<select name="${id}">${opts
    .map((row) => {
      const [k, v] = Array.isArray(row) ? row : [row, row]
      return `<option value="${esc(k)}" ${k === value ? 'selected' : ''}>${esc(v)}</option>`
    })
    .join('')}</select></label>`
const options = (rows) => rows.map((a) => [a.id, a.name])
const cards = (rows, fn) =>
  rows.map((a, i) => `<article>${fn(a, i)}</article>`).join('')
const line = (...parts) => `<div class="wd-line">${parts.join('')}</div>`
const group = (...parts) => `<div class="wd-grid">${parts.join('')}</div>`
const heading = (title, desc = '') =>
  `<h2>${esc(title)}</h2><p>${esc(desc)}</p>`
const ask = (message) => window.confirm(message)
const gm = () => game.user.isGM
const visible = (a) => a.testUserPermission(game.user, 'OBSERVER')
const panelPages = {
  Home: 34,
  Journey: 71,
  Montage: 60,
  Advance: 96,
  Shipyard: 165,
  Stores: 92,
  Chart: 74,
  Firefly: 201,
}
const icons = [
  'house',
  'compass',
  'campground',
  'seedling',
  'anchor',
  'boxes-stacked',
  'map',
  'fire',
]
let current
export function openDeck(actor, page) {
  if (current?.el.isConnected) {
    if (current.dirty && !ask('Discard your unfinished journal edits?')) return
    current.el.remove()
  }
  current = new Deck(actor, page)
  return current.open()
}
export function registerDeck() {
  game.wildsea.openDeck = openDeck
  Hooks.on('renderChatMessageHTML', (_message, html) => {
    const button = html.querySelector('.wd-roll .wd-apply')
    if (!button) return
    button.onclick = async () => {
      const targets = game.actors
        .filter((a) => a.isOwner)
        .flatMap((a) =>
          items(a)
            .filter((t) => t.system.track?.value < t.system.track?.max)
            .map((t) => [t.uuid, a.name + ' / ' + t.name]),
        )
      if (!targets.length)
        return ui.notifications.warn('No open tracks on owned actors.')
      const id = await foundry.applications.api.DialogV2.prompt({
        window: { title: 'Mark one box' },
        content: select('Target', 'target', targets),
        ok: {
          label: 'Mark',
          callback: (_event, b) => b.form.elements.target.value,
        },
        rejectClose: false,
      })
      if (!id) return
      const item = await fromUuid(id)
      owned(item)
      const track = item.system.track
      if (track.value < track.max)
        await item.update({ 'system.track.value': track.value + 1 })
    }
  })
  for (const hook of [
    'updateActor',
    'createItem',
    'deleteItem',
    'updateItem',
    'createActor',
    'deleteActor',
  ]) {
    Hooks.on(hook, (doc) => {
      if (
        current?.el.isConnected &&
        !current.busy &&
        (doc.parent?.documentName === 'Actor' || doc.documentName === 'Actor')
      )
        current.refresh()
    })
  }
  Hooks.on('renderJournalDirectory', launcher)
  Hooks.on('renderSidebarTab', (app, html) => {
    if ((app.tabName ?? app.id) === 'journal') launcher(app, html)
  })
}
const voyagePhase = (v) =>
  !v.destination
    ? 'setup'
    : v.pending
      ? 'watch'
      : v.value >= v.max
        ? 'arrived'
        : 'helm'
const paths = {
  Home: 'M3 11 12 3l9 8M5 10v11h14V10M10 21v-7h4v7',
  Journey: 'M12 2a10 10 0 1 0 .01 0M16.8 7.2l-3 6.6-6.6 3 3-6.6z',
  Shipyard:
    'M12 7v14M8 11h8M3 14c1 9 17 9 18 0M1 16l2-3 3 2m12 0 3-2 2 3M12 2a2.6 2.6 0 1 0 .01 0',
  Stores: 'M3 7l9-5 9 5v10l-9 5-9-5zM3 7l9 5 9-5m-9 5v10M8 4.5l9 5v4',
  Montage: 'M2 20 12 4l10 16H2zm7 0 3-6 3 6M10 2l2 2 2-2',
  Advance: 'M4 20C3 8 10 4 21 3c-1 11-4 17-17 17zm0 0 12-12M8 16v-5m3 2h5',
  Chart: 'm2 5 7-3 6 3 7-3v17l-7 3-6-3-7 3zM9 2v17m6-14v17',
  Firefly:
    'M8 16C-4 5 15-2 18 8c1 4-1 6-2 8H8zm1 3h6m-5 3h4M12 16V9m-3 1 3 2 3-2',
  log: 'M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14',
  sail: 'M2 17h20l-4 4H6zM11 17V2l9 12h-9M8 6l-5 8h5z',
  fast: 'M2 16h20l-4 4H6zM9 13 14 3l6 10zM3 6h6M1 10h5',
  watch: 'M2 12Q12-2 22 12 12 26 2 12zm10-4a4 4 0 1 0 .01 0',
  helm: 'M12 5a7 7 0 1 0 .01 0M12 2v20M2 12h20M5 5l14 14M19 5 5 19',
  gear: 'M3 3l4 1 3 5 11 10-2 2L8 11 3 8zM15 8l5-5 1 4-4 5M3 19l6-6 2 2-6 6z',
  refresh: 'M20 11a8 8 0 1 0-2 7M20 4v7h-7',
  close: 'M5 5l14 14M5 19 19 5',
  go: 'M4 12h16m-7-7 7 7-7 7',
  plus: 'M4 12h16M12 4v16',
  list: 'M3 5h2m4 0h12M3 12h2m4 0h12M3 19h2m4 0h12',
}
const glyph = (k) =>
  `<svg class="wj-icon" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linejoin="round" stroke-linecap="round"><path d="${paths[k]}"/></svg>`
const titleCase = (s) => String(s ?? '').replace(/^./, (c) => c.toUpperCase())
function launcher(_app, html) {
  const root = html?.[0] ?? html
  const header = root?.querySelector?.('.directory-header')
  if (!header || header.querySelector('.wj-launch')) return
  const launch = document.createElement('button')
  launch.type = 'button'
  launch.className = 'wj-launch'
  launch.innerHTML = glyph('Journey') + '<span>Crew Journal</span>'
  launch.onclick = () => openDeck(null, 'Journey')
  header.append(launch)
}

class Deck {
  constructor(actor, page) {
    this.el = document.createElement('div')
    this.el.id = 'wildsea-deck'
    this.el.tabIndex = -1
    this.el.role = 'dialog'
    this.el.ariaLabel = 'Crew journal'
    this.page = page || 'Journey'
    this.shipId = actor?.type === 'ship' ? actor.id : undefined
    this.pcId = actor?.type === 'player' ? actor.id : game.user.character?.id
    const library = game.modules.get('wildsea-library')
    this.api = library?.active ? library.api : undefined
    if (this.api?.campaign) {
      const base = foundry.utils.getRoute('modules/wildsea-library/art') + '/'
      this.el.style.setProperty(
        '--wd-art',
        'url("' + base + 'canopy-strip.webp")',
      )
      this.el.dataset.illustrated = ''
      for (const [key, art] of Object.entries({
        banner: 'verdancy-strip',
        logo: 'crest',
        land: 'canopy',
        lines: 'lines',
        rust: 'rust',
        grove: 'grove',
      }))
        this.el.style.setProperty(
          '--wc-' + key,
          'url("' + base + art + '.webp")',
        )
    }
    this.jobs = []
  }
  async open() {
    const el = this.el
    document.body.append(el)
    el.focus()
    this.draw()
    el.oninput = (e) => {
      if (
        e.target.closest('main') &&
        !['filter', 'partsQuery', 'partsType', 'replace'].includes(
          e.target.name,
        )
      )
        this.dirty = true
    }
    el.onclick = (e) => {
      const target = e.target.closest('[data-job]')
      if (target) this.run(this.jobs[target.dataset.job])
    }
    el.onkeydown = (e) => {
      if (
        e.key === 'Escape' &&
        (!this.dirty || ask('Discard unfinished edits and close?'))
      )
        el.remove()
      e.stopPropagation()
    }
    el.onpointerdown = (e) => {
      if (
        !e.target.closest('header') ||
        e.target.closest('button,select,input,a')
      )
        return
      const x = e.clientX - el.offsetLeft,
        y = e.clientY - el.offsetTop
      el.setPointerCapture(e.pointerId)
      el.onpointermove = (ev) => {
        el.style.left =
          range(ev.clientX - x, innerWidth - el.offsetWidth) + 'px'
        el.style.top = range(ev.clientY - y, innerHeight - 50) + 'px'
      }
      el.onlostpointercapture = () => (el.onpointermove = null)
    }
    this.api?.bindSources?.(el)
    if (this.api?.campaign) {
      try {
        this.catalog = await this.api.campaign()
        if (this.el.isConnected && !this.dirty) this.draw()
      } catch (e) {
        ui.notifications.warn('Library catalog unavailable. ' + e.message)
      }
    }
  }
  refresh() {
    if (this.dirty) {
      this.el.querySelector('.wd-refresh').textContent = 'Updates available ↻'
      this.stale = true
    } else this.draw()
  }
  async run(job) {
    if (this.busy || !job) return
    if (
      this.dirty &&
      job.navigation &&
      !ask('Discard unfinished edits and continue?')
    )
      return
    if (this.stale && !job.navigation) {
      ui.notifications.warn('Data changed. Refresh before saving.')
      return
    }
    this.busy = true
    try {
      const result = await job()
      if (result !== false && this.el.isConnected) this.draw()
    } catch (e) {
      console.error(e)
      ui.notifications.error(e.message)
    } finally {
      this.busy = false
    }
  }
  btn = (label, fn, cls = '', disabled = false) =>
    `<button type="button" class="${cls}" data-job="${this.jobs.push(fn) - 1}" ${disabled ? 'disabled' : ''}>${esc(label)}</button>`
  nav = (label, fn, cls) =>
    this.btn(label, Object.assign(fn, { navigation: true }), cls)
  val = (k) => this.el.querySelector('[name="' + k + '"]')?.value.trim() ?? ''
  need = (k) => {
    const v = this.val(k)
    if (!v) throw Error('Complete the required field first.')
    return v
  }
  ref = (page, book = 'core') => this.api?.ref?.(book, page) ?? ''
  log = async (text, data = {}) => {
    owned(this.ship)
    await this.ship.update({
      ...data,
      ['flags.wildsea.log.' + uid()]: {
        text,
        at: Date.now(),
        by: game.user.name,
      },
    })
  }
  chat = async (text, roll, secret = false) =>
    ChatMessage.create({
      content: `<div class="wd-message">${esc(text)}</div>`,
      ...(roll ? { rolls: [roll] } : {}),
      ...(secret
        ? { whisper: ChatMessage.getWhisperRecipients('GM').map((u) => u.id) }
        : {}),
    })
  draw() {
    this.stale = false
    this.dirty = false
    const { el, page } = this
    const old = el.querySelector('main')?.scrollTop || 0
    const filter = this.val('filter')
    this.jobs = []
    const all = game.actors.filter(
      (a) => ['player', 'ship'].includes(a.type) && visible(a),
    )
    this.ships = all.filter((a) => a.type === 'ship')
    this.crew = all.filter((a) => a.type === 'player')
    const choose = (rows, id) =>
      rows.find((a) => a.id === id) || rows.find((a) => a.isOwner) || rows[0]
    this.ship = choose(this.ships, this.shipId)
    if (this.ship?.id !== this.shipId) {
      this.yard = null
      this.chapter = null
      this.dockTab = null
      this.planning = false
    }
    this.pc = choose(this.crew, this.pcId)
    const { ship, pc } = this
    this.shipId = ship?.id
    this.pcId = pc?.id
    this.v = flag(ship, 'voyage', {})
    const focus = page === 'Advance' ? pc : ship
    const pages = Object.keys(panelPages).filter((k) => gm() || k !== 'Firefly')
    const view = !pages.includes(page)
      ? ''
      : !ship && ['Journey', 'Chart', 'Shipyard'].includes(page)
        ? heading(
            'No ship in sight',
            'Create a ship or ask the Firefly for observer access.',
          )
        : !pc && page === 'Advance'
          ? heading('Choose a sailor', 'Create a player actor to begin.')
          : this[page]()
    const journal = ['Journey', 'Shipyard'].includes(page) && ship
    el.dataset.page = page
    const navigation = [
      'Journey',
      'Chart',
      'Shipyard',
      'Stores',
      'Montage',
      'Advance',
      'Firefly',
      'Home',
    ].filter((k) => pages.includes(k))
    const tabs = navigation
      .map((p) => {
        const group = {
          Journey: 'Navigation',
          Shipyard: 'Vessel',
          Montage: 'Crew',
          Firefly: 'Firefly',
          Home: 'Overview',
        }[p]
        return (
          (group && p !== 'Firefly' && p !== 'Home'
            ? `<small>${group}</small>`
            : '') +
          `<button type="button" data-job="${
            this.jobs.push(
              Object.assign(
                () => {
                  this.page = p
                },
                { navigation: true },
              ),
            ) - 1
          }" class="${p === page ? 'active' : ''}" ${p === page ? 'aria-current="page"' : ''}>${glyph(p)}${p}</button>`
        )
      })
      .join('')
    const iconControl = (label, icon, fn, cls = '') =>
      `<button type="button" aria-label="${label}" title="${label}" data-job="${this.jobs.push(Object.assign(fn, { navigation: true })) - 1}" class="${cls}">${glyph(icon)}</button>`
    el.innerHTML = `<nav aria-label="Crew journal"><div class="wj-mast">${glyph('Journey')}<span>The Wildsea<small>Crew journal</small></span></div>
      ${tabs}<div class="wj-foot">${glyph('sail')}<span>${esc(ship?.name || 'No vessel')}</span></div></nav>
      <header><strong>${glyph('log')} ${page === 'Home' ? 'Crew journal' : page}</strong>
      ${select('Ship', 'ship', options(this.ships), ship?.id)}
      ${['Home', 'Advance', 'Stores', 'Montage', 'Journey'].includes(page) ? select('Sailor', 'pc', options(this.crew), pc?.id) : ''}
      ${iconControl('Refresh', 'refresh', () => {}, 'wd-refresh')}
      ${iconControl('Close journal', 'close', () => el.remove())}</header>
      <main>${journal || (page === 'Chart' && ship) ? '' : `<div class="wd-hero">${focus ? portrait(focus) : ''}<div><small>THE WILDSEA &nbsp; / &nbsp; ${esc(focus?.name || 'Crew journal')}</small><h1>${page}</h1></div>${this.ref(panelPages[page])}</div>`}${view}</main>`
    const main = el.querySelector('main')
    const key = [
      page,
      ship?.id,
      this.chapter,
      this.dockTab,
      this.planning,
      voyagePhase(this.v),
    ].join('/')
    if (this.last === key) main.scrollTop = old
    this.last = key
    for (const k of ['pc', 'ship']) {
      const picker = el.querySelector('[name="' + k + '"]')
      if (!picker) continue
      picker.onchange = (e) => {
        if (
          this.busy ||
          (this.dirty && !ask('Discard unfinished edits and switch?'))
        ) {
          e.target.value = this[k + 'Id']
          return
        }
        this[k + 'Id'] = e.target.value
        if (k === 'ship') {
          this.point = null
          this.selectedPin = null
          this.chapter = null
          this.planning = false
          this.dockTab = null
          this.yard = null
        }
        this.draw()
      }
    }

    const search = el.querySelector('[name=filter]')
    if (search) {
      search.value = filter
      this.filter(filter)
      search.oninput = () => this.filter(search.value)
    }
    this.after?.()
    this.after = null
  }
  filter(q) {
    for (const row of this.el.querySelectorAll('[data-index]'))
      row.hidden = !row.dataset.index.toLowerCase().includes(q.toLowerCase())
  }
  Home() {
    const { ship, pc, nav, v, btn } = this
    const links = [
      [
        'Journey',
        v.destination
          ? v.destination + (gm() ? ' · ' + v.value + '/' + v.max : '')
          : 'Set a course and take watch.',
      ],
      ['Montage', 'Choose tasks and track projects.'],
      [
        'Advance',
        flag(pc, 'training', null)?.title || 'Spend milestones on a new goal.',
      ],
      ['Shipyard', 'Refit your ship and tend the garden.'],
      ['Stores', 'Share cargo and use ingredients.'],
      ['Chart', 'Plot a route between discoveries.'],
    ]
    if (gm()) links.push(['Firefly', 'Browse encounters, notes and tracks.'])
    return (
      heading(
        'Welcome aboard',
        ship
          ? 'Aboard ' + ship.name + ' · ' + (pc?.name || 'Choose a sailor')
          : 'Choose an owned sailor or ship in the header.',
      ) +
      '<div class="wd-grid">' +
      cards(
        links,
        ([p, desc], i) =>
          '<i class="fa-solid fa-' +
          icons[i + 1] +
          '"></i> ' +
          nav(
            p,
            () => {
              this.page = p
            },
            'primary',
          ) +
          '<p>' +
          esc(desc) +
          '</p>',
      ) +
      '</div>' +
      line(
        ...[ship, pc]
          .filter(Boolean)
          .map((a) => btn('Open ' + a.name, () => a.sheet.render(true))),
        this.api && gm() ? btn('Open library', () => this.api.open()) : '',
      )
    )
  }
  sections(tabs, current, change) {
    return (
      '<div class="wj-tabs">' +
      tabs
        .map((t) =>
          this.nav(t, () => change(t), current === t ? 'selected' : ''),
        )
        .join('') +
      '</div>'
    )
  }
  banner(kicker, title, sub, icon, page) {
    return `<div class="wj-banner"><div class="wj-emblem">${glyph(icon)}</div><div><small>${esc(kicker)}</small><h1>${esc(title)}</h1><p>${esc(sub)}</p></div>${this.ref(page)}</div>`
  }
  Journey() {
    const { ship, crew, v, btn, val, need, log, chat } = this
    const phase = voyagePhase(v)
    const chapter = this.chapter || 'Passage'
    const logs = Object.values(flag(ship, 'log', {})).sort(
      (a, b) => b.at - a.at,
    )

    const station = (label, k) =>
      select(label, k, [['', 'Unassigned'], ...options(crew)], v[k])
    const stationFields =
      () => `<div class="wj-duo">${station('At the helm', 'helm')}${station('On watch', 'watch')}</div>
      <div class="wj-label">Optional stations</div>
      <div class="wj-duo">${station('Engine', 'engine')}${station('Weather', 'weather')}${station('Cartography', 'map')}${field('Pathfinding boxes', 'paths', v.paths || 3, 'number')}</div>`
    function stations() {
      if (val('helm') && val('helm') === val('watch'))
        throw Error('Choose different sailors for helm and watch.')
      const paths = Number(val('paths'))
      if (!Number.isInteger(paths) || paths < 1 || paths > 100)
        throw Error('Choose 1–100 pathfinding boxes.')
      return {
        helm: val('helm'),
        watch: val('watch'),
        engine: val('engine'),
        map: val('map'),
        weather: val('weather'),
        paths,
      }
    }
    const record = (t) =>
      `<div class="wj-entry"><time>${esc(new Date(t.at).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }))}<small>${esc(new Date(t.at).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' }))}</small></time><div>${esc(t.text)}<small>${esc(t.by)}</small></div></div>`
    const tabs = this.sections(
      ['Passage', 'Stations', 'Captain’s log'],
      chapter,
      (k) => {
        this.chapter = k
        this.planning = false
      },
    )
    const current = this.banner(
      ship.name,
      v.destination || 'Plan a journey',
      v.destination
        ? phase === 'arrived'
          ? 'Arrived'
          : phase === 'watch'
            ? 'Watch ' + v.turn + ' · ' + v.action
            : 'At the helm · Watch ' + (v.turn + 1)
        : 'Choose a destination and assign your crew.',
      'Journey',
      71,
    )
    if (chapter === 'Captain’s log') {
      return (
        current +
        tabs +
        `<div class="wj-sheet">${heading('Captain’s log', logs.length ? 'Shared with everyone aboard.' : 'Your first departure will appear here.')}
      ${
        ship.isOwner
          ? line(
              field('New entry', 'note'),
              btn('Record', () => log(need('note')), 'primary'),
            )
          : ''
      }
      ${logs.map(record).join('')}</div>`
      )
    }
    if (chapter === 'Stations' && v.destination) {
      return (
        current +
        tabs +
        `<div class="wj-sheet">${heading('Change the watch', 'Rotate the helm and lookout before your next move.')}
      ${
        ship.isOwner
          ? stationFields() +
            line(
              btn(
                'Save stations',
                async () => {
                  await ship.update(
                    Object.fromEntries(
                      Object.entries(stations()).map(([k, value]) => [
                        'flags.wildsea.voyage.' + k,
                        value,
                      ]),
                    ),
                  )
                  this.chapter = 'Passage'
                },
                'primary',
              ),
            )
          : this.roster()
      }${this.stations()}</div>`
      )
    }
    if (!v.destination || this.planning) {
      if (!gm() || !ship.isOwner)
        return (
          current +
          tabs +
          heading(
            'Awaiting departure',
            'The Firefly can start a voyage for this ship.',
          )
        )
      const course = () => {
        const destination = need('dest'),
          max = Number(val('len'))
        if (!Number.isInteger(max) || max < 1 || max > 100)
          throw Error('Choose 1–100 progress boxes.')
        return { destination, max }
      }
      const step = (n) => {
        const root = this.el
        if (n > 0) course()
        if (n === 2) {
          const team = stations()
          const sailor = (k) =>
            crew.find((a) => a.id === team[k])?.name || 'Unassigned'
          root.querySelector('.wj-review').innerHTML =
            `<h2>${esc(course().destination)}</h2><p>${course().max} progress boxes · Firefly only</p>${[
              ['Helm', 'helm'],
              ['Watch', 'watch'],
              ['Engine', 'engine'],
              ['Weather', 'weather'],
              ['Cartography', 'map'],
            ]
              .map(
                ([label, k]) =>
                  `<div><span>${label}</span><b>${esc(sailor(k))}</b></div>`,
              )
              .join('')}`
        }
        root
          .querySelectorAll('[data-step]')
          .forEach((el) => (el.hidden = +el.dataset.step !== n))
        root
          .querySelectorAll('.wj-steps b')
          .forEach((el, i) => el.classList.toggle('now', i === n))
        root.querySelector('main').scrollTop = 0
        root
          .querySelector(
            '[data-step="' + n + '"] input,[data-step="' + n + '"] select',
          )
          ?.focus({ preventScroll: true })
        return false
      }
      const depart = async () => {
        const setup = { ...course(), ...stations() }
        if (
          v.destination &&
          phase !== 'arrived' &&
          !ask('End the current passage? The log will be kept.')
        )
          return false
        await log('Departing for ' + setup.destination, {
          'flags.wildsea.voyage': {
            ...setup,
            value: 0,
            landmarks: 0,
            turn: 0,
            pending: false,
            action: '',
            result: '',
          },
        })
        this.planning = false
        this.chapter = 'Passage'
      }
      const back = () =>
        v.destination
          ? btn('Cancel', () => {
              this.planning = false
            })
          : ''
      return (
        this.banner(
          ship.name,
          'Plan a journey',
          'Prepare the crew for a new passage.',
          'sail',
          70,
        ) +
        (!v.destination
          ? this.sections(
              ['Passage', 'Captain’s log'],
              chapter,
              (k) => (this.chapter = k),
            )
          : '') +
        `<div class="wj-sheet wj-plan"><div class="wj-steps"><b class="now">01 &nbsp; Course</b><b>02 &nbsp; Stations</b><b>03 &nbsp; Review</b></div>
        <div data-step="0">${heading('Where are you headed?', 'Set the destination and decide how many boxes the crew must mark to arrive.')}
        <div class="wj-duo">${field('Destination', 'dest', '')}${field('Progress boxes · Firefly only', 'len', 6, 'number')}</div>
        <div class="wj-hint">${glyph('Chart')}<span>A short route takes fewer boxes. Allow more for detours or difficult terrain. ${this.ref(71)}</span></div>
        <footer>${back()}${btn('Assign stations →', () => step(1), 'primary')}</footer></div>
        <div data-step="1" hidden>${heading('Who’s on duty?', 'Choose one sailor to steer and another to keep watch. You can fill both roles later.')}
         ${stationFields()}<footer>${btn('← Course', () => step(0))}${btn('Review voyage →', () => step(2), 'primary')}</footer></div>
        <div data-step="2" hidden><div class="wj-review"></div>
        <footer>${btn('← Stations', () => step(1))}${btn('Depart', depart, 'primary')}</footer></div></div>`
      )
    }

    const watcher = v.watch ? crew.find((a) => a.id === v.watch) : this.pc
    const carried = watcher?.isOwner
      ? items(watcher).filter((t) => t.type === 'resource')
      : []
    const supplies = (k) =>
      select(k, k, [
        ['', 'Select ' + k],
        ...options(carried.filter((t) => t.system.type === k)),
      ])
    const resolve = async (discover) => {
      const current = flag(ship, 'voyage', {})
      if (!current.pending || current.turn !== v.turn)
        throw Error('This watch has already been resolved.')
      const roll = discover ? null : await new Roll('1d6').evaluate()
      const result = discover
        ? 'Discovery · ' + need('discovery')
        : 'Watch · ' + watch(roll.total) + ' (' + roll.total + ')'
      if (discover) {
        const chosen = ['chart', 'whisper'].map((k) =>
          carried.find((t) => t.id === need(k) && t.system.type === k),
        )
        if (chosen.some((i) => !i))
          throw Error(
            'Choose a chart and whisper from the watcher’s inventory.',
          )
        if (
          !ask(
            'Spend ' +
              chosen.map((t) => t.name).join(' and ') +
              ' to make this discovery?',
          )
        )
          return false
        const restore = chosen.map((t) => t.toObject())
        await watcher.deleteEmbeddedDocuments(
          'Item',
          chosen.map((t) => t.id),
        )
        try {
          await log(result, {
            'flags.wildsea.voyage.pending': false,
            'flags.wildsea.voyage.result': result,
          })
        } catch (error) {
          await watcher.createEmbeddedDocuments('Item', restore, {
            keepId: true,
          })
          throw error
        }
      } else
        await log(result, {
          'flags.wildsea.voyage.pending': false,
          'flags.wildsea.voyage.result': result,
        })
      await chat(ship.name + ' · ' + result, roll)
    }
    const choose = async (action) => {
      const state = flag(ship, 'voyage', {})
      if (
        state.turn !== v.turn ||
        state.pending ||
        state.destination !== v.destination
      )
        throw Error('The voyage has changed. Refresh the journal.')
      const next = sail(state, action)
      await log(action, { 'flags.wildsea.voyage': next })
      if (action === 'Drop Anchor') this.page = 'Montage'
      else await chat(ship.name + ' · ' + action)
    }
    const actions = [
      [
        'Cut a Path',
        'sail',
        '+1 progress',
        'Travel carefully. You can usually avoid a sighting.',
      ],
      [
        'Forge Ahead',
        'fast',
        '+2 progress',
        'Move fast and face what lies ahead.',
      ],
      [
        'Drop Anchor',
        'Shipyard',
        'Montage',
        'Stop to recover or work on a project. Skip the watch.',
      ],
    ]
    const moves = `<div class="wj-actions">${actions
      .map(
        ([name, icon, cost, hint]) =>
          `<button type="button" aria-label="${name}" data-job="${this.jobs.push(() => choose(name)) - 1}">${glyph(icon)}<small>${cost}</small><strong>${name}</strong><span>${hint}</span>${glyph('go')}</button>`,
      )
      .join('')}</div>`
    const canDiscover =
      watcher?.isOwner &&
      ['chart', 'whisper'].every((k) =>
        carried.some((i) => i.system.type === k),
      )
    const watchChoices = `<div class="wj-watch">${glyph('watch')}<div><h3>Look to the horizon</h3><p>Roll a die to see what the crew encounters.</p></div>${btn('Roll watch', () => resolve(false), 'primary')}</div>
     ${
       canDiscover
         ? `<details><summary>Discover · ${esc(watcher.name)}</summary><p>Spend one chart and one whisper to describe a discovery. ${this.ref(74)}</p>${group(supplies('chart'), supplies('whisper'), field('Discovery', 'discovery'))}${btn('Record discovery', () => resolve(true), 'primary')}</details>`
         : '<p class="wj-mute">To make a discovery, you need permission to use both items in the lookout’s inventory — one chart and one whisper.</p>'
     }`
    const done = phase === 'arrived'
    const next = done
      ? 'Landfall'
      : phase === 'watch'
        ? 'Resolve the watch'
        : 'Choose your approach'
    const track = gm()
      ? `<div class="wj-progress"><small>Progress</small><div>${Array.from({ length: range(v.max) }, (_, i) => `<span class="${i < v.value ? 'ink' : ''}"></span>`).join('')}</div><b>${range(v.value)} / ${range(v.max)}</b></div>`
      : ''
    return (
      current +
      tabs +
      track +
      `<div class="wj-columns"><div class="wj-flow">
     <div class="wj-line"><h2>${next}</h2>${this.ref(done ? 77 : phase === 'watch' ? 73 : 72)}</div>
     ${v.result ? `<p class="wj-result">${glyph('watch')} Last sighting &nbsp; <b>${esc(v.result)}</b></p>` : ''}
     ${
       done
         ? `<p>You’ve reached ${esc(v.destination)}. The voyage remains in your log.</p>` +
           line(
             btn('Read log', () => {
               this.chapter = 'Captain’s log'
             }),
             btn(
               'Open chart',
               () => {
                 this.page = 'Chart'
               },
               'primary',
             ),
           )
         : !ship.isOwner
           ? '<p>Following the voyage as an observer. A ship owner chooses the next action.</p>'
           : phase === 'watch'
             ? watchChoices
             : moves
     }
     ${!done ? this.stations() : ''}
     ${gm() && !done ? `<div class="wj-private"><small>Firefly · Private threat roll</small>${this.threatPanel()}</div>` : ''}
     </div><div class="wj-rail"><div class="wj-line"><h3>On duty</h3>${btn(
       'Change',
       () => {
         this.chapter = 'Stations'
       },
       'wj-link',
     )}</div>
      ${this.roster()}<div class="wj-line"><h3>Latest entries</h3>${btn(
        'Full log',
        () => {
          this.chapter = 'Captain’s log'
        },
        'wj-link',
      )}</div>
      ${logs.slice(0, 2).map(record).join('')}
     </div></div>
     <footer class="wj-bottom">${btn(
       'View chart',
       () => {
         this.page = 'Chart'
       },
       'wj-link',
     )}${
       gm() && ship.isOwner
         ? btn(
             'Plan new voyage',
             () => {
               this.planning = true
             },
             done ? 'primary' : '',
           )
         : ''
     }</footer>`
    )
  }
  roster() {
    return [
      ['helm', 'Helm', 'helm'],
      ['watch', 'Watch', 'watch'],
      ['engine', 'Engine', 'gear'],
      ['map', 'Cartography', 'Chart'],
      ['weather', 'Weather', 'Journey'],
    ]
      .map(([k, label, icon]) => {
        if (!this.v[k] && !['helm', 'watch'].includes(k)) return ''
        const a = this.crew.find((t) => t.id === this.v[k])
        return `<div class="wj-sailor">${glyph(icon)}<div><small>${label}</small><b>${esc(a?.name || 'Unassigned')}</b></div></div>`
      })
      .join('')
  }
  stations() {
    const { crew, ship, v, btn, chat, log, need } = this
    const actor = (k) => crew.find((a) => a.id === v[k])
    const cart = actor('map'),
      engine = actor('engine'),
      weather = actor('weather')
    const fuel = items(engine).filter((t) => t.type === 'resource')
    const power = async (action) => {
      const t = fuel.find((t) => t.id === need('fuel'))
      if (!t || !ask(action + ' using ' + t.name + '?')) return false
      const original = t.toObject()
      await t.delete()
      try {
        await log(
          action + ' · ' + t.name,
          action === 'Overload +1'
            ? { 'flags.wildsea.voyage.value': Math.min(v.max, v.value + 1) }
            : {},
        )
      } catch (error) {
        await engine.createEmbeddedDocuments('Item', [original], {
          keepId: true,
        })
        throw error
      }
    }
    const forecast = async () => {
      const roll = await new Roll('1d6').evaluate()
      const result =
        roll.total === 6
          ? 'Clear skies'
          : roll.total >= 4
            ? 'Unchanged'
            : 'Worsening weather'
      await log(result)
      await chat(weather.name + ' · ' + result, roll)
    }
    const landmark = async () => {
      const n = (v.landmarks || 0) + 1
      let chart
      if (n >= v.paths) {
        owned(cart)
        ;[chart] = await cart.createEmbeddedDocuments('Item', [
          {
            type: 'resource',
            name: 'Chart of ' + v.destination,
            system: { type: 'chart', tags: 'Cartography' },
          },
        ])
      }
      try {
        await log(
          chart ? 'Completed ' + chart.name : 'Landmark · ' + need('landmark'),
          { 'flags.wildsea.voyage.landmarks': chart ? 0 : n },
        )
      } catch (error) {
        if (chart) await chart.delete()
        throw error
      }
    }
    if (!cart && !engine && !weather) return ''
    return (
      '<details><summary>Other stations</summary>' +
      this.ref(75) +
      (weather
        ? line(
            esc(weather.name),
            'Weather',
            ship.isOwner ? btn('Forecast', forecast) : '',
          )
        : '') +
      (engine
        ? line(
            esc(engine.name),
            'Engine',
            engine.isOwner && ship.isOwner
              ? line(
                  select('Fuel or padding', 'fuel', options(fuel)),
                  btn(
                    'Overload +1',
                    () => power('Overload +1'),
                    '',
                    !v.pending || v.value >= v.max,
                  ),
                  btn('Muffle', () => power('Muffle')),
                )
              : '',
          )
        : '') +
      (cart
        ? line(
            esc(cart.name),
            'Pathfinding',
            progress(v.landmarks || 0, v.paths || 3),
            cart.isOwner && ship.isOwner
              ? line(
                  field('Landmark', 'landmark'),
                  btn('Mark landmark', landmark),
                )
              : '',
          )
        : '') +
      '</details>'
    )
  }
  threatPanel() {
    return line(
      ...['Threat · 1d', 'Charted · 2d'].map((label, i) =>
        this.btn(label, async () => {
          if (!gm()) return
          const roll = await new Roll(i ? '2d6kh' : '1d6').evaluate()
          await this.chat('Threat · ' + threat(roll.total), roll, true)
        }),
      ),
      this.page === 'Firefly' ? 'Firefly only' : '',
      this.page === 'Journey' && this.v.pending ? '' : this.ref(73),
    )
  }
  Montage() {
    const { pc, crew, btn, val, need } = this
    const tasks = [
      'Exploration',
      'Acquisition',
      'Recovery',
      'Creation',
      'Project',
      'Milestone project',
    ]
    return (
      heading(
        'Around the table',
        'Each sailor chooses a task. Resolve the fiction together before marking progress.',
      ) +
      (pc?.isOwner
        ? line(
            select('Task', 'task', tasks),
            field('Intent', 'intent'),
            btn(
              'Commit task',
              () =>
                pc.setFlag('wildsea', 'task', {
                  name: val('task'),
                  intent: need('intent'),
                }),
              'primary',
            ),
          )
        : '') +
      cards(crew, (a) => {
        const task = flag(a, 'task', null)
        return line(
          portrait(a),
          btn(a.name, () => a.sheet.render(true)),
          task ? esc(task.name + ' · ' + task.intent) : 'Choosing…',
          task
            ? this.ref([60, 61, 62, 63, 64, 96][tasks.indexOf(task.name)])
            : '',
          task && a.isOwner
            ? btn('Resolve', async () => {
                await this.chat(
                  a.name + ' · ' + task.name + ' · ' + task.intent,
                )
                await a.unsetFlag('wildsea', 'task')
              })
            : '',
        )
      }) +
      (pc ? this.tracks(pc) : '')
    )
  }
  tracks(a) {
    const { btn, need, val } = this
    const tracks = items(a).filter((t) => t.type === 'temporaryTrack')
    return (
      heading('Projects & benefits · ' + a.name) +
      (a.isOwner
        ? line(
            select('Kind', 'kind', ['Project', 'Benefit', 'Injury']),
            field('Name', 'title'),
            field('Boxes', 'boxes', 4, 'number'),
            btn('Create', () =>
              a.createEmbeddedDocuments('Item', [
                {
                  name: need('title'),
                  type: 'temporaryTrack',
                  system: {
                    type: val('kind'),
                    track: {
                      max: range(val('boxes'), 8) || 1,
                      value: 0,
                      burn: 0,
                    },
                  },
                },
              ]),
            ),
          )
        : '') +
      cards(tracks, (t) => this.track(t))
    )
  }
  track(t) {
    const { max, value, burn = 0 } = t.system.track
    const adjust = (n) =>
      t.update({
        'system.track.value': Math.max(burn || 0, range(value + n, max)),
      })
    return line(
      this.btn(t.name, () => t.sheet.render(true)),
      progress(value, max),
      t.isOwner
        ? this.btn('−', () => adjust(-1), '', value <= burn) +
            this.btn('+', () => adjust(1), '', value >= max)
        : '',
      value >= max ? (t.system.type === 'Benefit' ? 'Spent' : 'Complete') : '',
    )
  }
  Advance() {
    const { pc: a, btn, need, val } = this,
      s = a.system
    const project = flag(a, 'training', null)
    const aspects = items(a).filter((i) => i.type === 'aspect')
    const ranks = (type) =>
      Object.entries(s[type])
        .filter(([, v]) => v < 3)
        .map(([k, v]) => [
          type + '.' + k,
          game.i18n.localize('wildsea.' + k) + ' · ' + v + ' → ' + (v + 1),
        ])
    const choices = [
      ...ranks('skills'),
      ...ranks('languages'),
      ...aspects
        .filter((i) => i.system.track.max < 8)
        .map((i) => ['track.' + i.id, 'Extend ' + i.name]),
      ['develop', 'Develop an aspect'],
      ['combine', 'Combine two aspects'],
      ['custom', 'New custom aspect'],
    ]
    const library = this.catalog?.aspects ?? []
    const spend = async () => {
      const chosen = s.milestones.filter(
        (m, i) => this.el.querySelector('[name=m' + i + ']')?.checked,
      )
      const next = advance(project, chosen)
      if (
        !ask(
          'Spend ' +
            chosen.map((m) => m.text).join(', ') +
            ' for ' +
            next.value +
            '/' +
            next.max +
            ' progress?',
        )
      )
        return false
      const patch = {
        'system.milestones': s.milestones.filter((m) => !chosen.includes(m)),
        'flags.wildsea.training': next,
      }
      if (next.value === next.max) {
        const [type, key] = next.code.split('.')
        const t = aspects.find((i) => i.id === key)
        if (type === 'track') {
          if (!t || t.system.track.max >= 8)
            throw Error('Check the aspect on your sheet.')
          patch.items = [
            { _id: key, 'system.track.max': t.system.track.max + 1 },
          ]
        } else if (['skills', 'languages'].includes(type)) {
          if (!(s[type][key] < 3)) throw Error('Rank unavailable.')
          patch['system.' + type + '.' + key] = s[type][key] + 1
        } else if (type === 'library') {
          const data = library.find((i) => i.id === key)
          if (!data)
            throw Error('Enable the library before completing this project.')
          patch.items = [{ ...data.item, _id: uid() }]
        } else if (type === 'custom') {
          patch.items = [
            {
              _id: uid(),
              name: next.title,
              type: 'aspect',
              system: {
                type: next.kind,
                details: esc(next.details),
                track: { max: next.boxes, value: 0, burn: 0 },
              },
            },
          ]
        }
        patch['flags.wildsea.history.' + uid()] = {
          title: next.title,
          at: Date.now(),
          manual: ['combine', 'develop'].includes(type),
        }
        patch['flags.wildsea.training'] = null
      }
      await a.update(patch)
    }
    const start = () => {
      const code = val('goal'),
        id = val('aspect')
      const option = library.find((i) => i.id === id)
      const custom = ['custom', 'combine', 'develop'].includes(code)
      const title = option
        ? option.name
        : custom
          ? need('description')
          : choices.find((c) => c[0] === code)[1]
      const details = val('rules'),
        kind = val('aspectKind'),
        boxes = range(val('aspectSize'), 8) || (kind === 'Companion' ? 4 : 5)
      return a.setFlag('wildsea', 'training', {
        title,
        details,
        kind,
        boxes,
        code: option ? 'library.' + id : code,
        max: option || ['custom', 'combine'].includes(code) ? 6 : 3,
        value: 0,
      })
    }
    return (
      heading(
        'Milestone project',
        'For each montage task, spend 1–3 minor milestones or 1 major milestone. A major marks three boxes.',
      ) +
      (project
        ? `<article>${heading(project.title)}${line(progress(project.value, project.max))}
   ${
     a.isOwner
       ? cards(
           s.milestones,
           (m, i) =>
             `<label><input type="checkbox" name="m${i}"> ${esc(m.text)} · ${esc(m.subtype)}</label>`,
         ) +
         line(
           btn('Review spend', spend, 'primary', !s.milestones.length),
           btn(
             'Abandon',
             () =>
               ask('Abandon this project without refunding milestones?') &&
               a.unsetFlag('wildsea', 'training'),
           ),
         )
       : ''
   }</article>`
        : a.isOwner
          ? `<article>${select('Goal · three boxes per rank, extension or development', 'goal', choices)}
   ${field('Custom aspect, combination or development details', 'description')}
   <details><summary>Custom aspect rules</summary>${group(select('Type', 'aspectKind', ['Trait', 'Gear', 'Companion']), field('Rules', 'rules'), field('Final track length', 'aspectSize', '', 'number'))}<p>Start at five boxes for traits and gear, four for companions. Enter the final length after applying your rules. ${this.ref(91)}</p></details>
   ${library.length ? select('Or learn a library aspect · six boxes', 'aspect', [['', 'Use goal above'], ...library.map((i) => [i.id, i.group + ' / ' + i.name])]) : ''}
   <p>New aspects and combinations cost six. Finish custom details, combinations and developments on the sheet.</p>${btn('Start project', start, 'primary')}</article>`
          : '') +
      heading('Advancement history') +
      cards(
        Object.values(flag(a, 'history', {})).sort((x, y) => y.at - x.at),
        (t) =>
          esc(
            new Date(t.at).toLocaleDateString() +
              ' · ' +
              t.title +
              (t.manual ? ' · Finish on sheet' : ''),
          ),
      ) +
      heading('Aspects') +
      cards(aspects, (t) => this.track(t))
    )
  }
  Shipyard() {
    const { ship: a, btn, val, need } = this
    const list = items(a),
      parts = list.filter((t) =>
        ['design', 'fitting', 'undercrew'].includes(t.type),
      )
    const budget = flag(
      a,
      'budget',
      a.flags?.['wildsea-library']?.build?.budget ?? a.system.stakes.max,
    )
    // Only use items the current user can inspect. No system compendium is required.
    const stock = this.catalog?.ships?.length
      ? this.catalog.ships
      : Array.from(game.items ?? [])
          .filter(
            (t) =>
              ['design', 'fitting', 'undercrew'].includes(t.type) && visible(t),
          )
          .map((t) => ({
            id: t.id,
            name: t.name,
            item: {
              type: t.type,
              name: t.name,
              img: t.img,
              system: t.toObject().system,
            },
          }))
    const gardens = this.catalog?.gardens || []
    const ratings = a.system.ratings
    const state = (this.yard ??= {
      query: '',
      kind: '',
      type: '',
      choice: '',
      replace: '',
    })
    const installed = refit(list, null, null, ratings, budget).spent
    const available = budget - installed
    const tab = this.dockTab || 'Refit'
    const header = this.banner(
      'Shipyard · ' + parts.length + ' installed',
      a.name,
      available >= 0
        ? available +
            ' stakes available · ' +
            installed +
            ' of ' +
            budget +
            ' spent'
        : -available + ' stakes over budget',
      'Shipyard',
      165,
    )
    const plants = list.filter((t) => t.type === 'aspect')
    const menu = this.sections(
      ['Refit', 'Installed', 'Repairs', 'Garden'],
      tab,
      (k) => (this.dockTab = k),
    )
    const partRow = (
      t,
    ) => `<div class="wj-part">${portrait(t)}<div><small>${esc(titleCase(t.system.type))}</small>${btn(
      t.name,
      () => {
        t.sheet.render(true)
        return false
      },
      'wj-link',
    )}</div><b>${esc(t.system.stakes)} stakes</b>
     ${t.system.damaged && a.isOwner ? btn('Repair', () => t.update({ 'system.damaged': false }), 'primary') : t.system.damaged ? 'Damaged' : ''}</div>`
    if (tab === 'Installed')
      return (
        header +
        menu +
        `<div class="wj-sheet">${heading('On board', 'Open a component to inspect its details.')}
      ${parts.length ? parts.map(partRow).join('') : '<p>No components installed yet.</p>'}</div>`
      )
    if (tab === 'Repairs') {
      const broken = parts.filter((t) => t.system.damaged)
      return (
        header +
        menu +
        `<div class="wj-sheet">${heading('Damage report', 'Repair one marked box at a time. Burned boxes require separate recovery.')}
      ${Object.entries(ratings)
        .map(
          ([
            k,
            r,
          ]) => `<div class="wj-damage"><b>${esc(titleCase(k))}</b><div>${Array.from({ length: r.max }, (_, i) => `<i class="${i < r.burn ? 'burned' : i < r.value ? 'marked' : ''}"></i>`).join('')}</div>
      <span>${r.value ? 'Marked ' + Number(r.value) : 'Clear'}</span>
      ${a.isOwner && r.value > r.burn ? btn('Repair', () => a.update({ ['system.ratings.' + k + '.value']: r.value - 1 }), 'primary') : ''}</div>`,
        )
        .join('')}
      ${broken.length ? heading('Damaged components') + broken.map(partRow).join('') : ''}</div>`
      )
    }
    if (tab === 'Garden')
      return (
        header +
        menu +
        `<div class="wj-sheet">${heading('Ship garden', 'Track growth and tend your plants between watches.')}
      ${
        a.isOwner && gardens.length
          ? line(
              select('Choose a plant', 'plant', options(gardens)),
              btn(
                'Plant',
                () =>
                  a.createEmbeddedDocuments('Item', [
                    gardens.find((t) => t.id === val('plant')).item,
                  ]),
                'primary',
              ),
            )
          : ''
      }
      ${plants.length ? cards(plants, (t) => this.track(t)) : '<p>No plants aboard.</p>'}</div>`
      )
    const funds = a.isOwner
      ? `<details class="wj-funds" ${!budget ? 'open' : ''}><summary>Set stake budget</summary>${line(
          field('Total stakes', 'budget', budget, 'number'),
          btn(
            'Set budget',
            () => {
              const n = Number(need('budget'))
              if (!Number.isInteger(n) || n < 0 || n > 9999)
                throw Error('Enter 0–9999 whole stakes.')
              return a.setFlag('wildsea', 'budget', n)
            },
            'primary',
          ),
        )}</details>`
      : ''
    if (!a.isOwner)
      return (
        header +
        menu +
        heading(
          'Viewing the ship',
          'The owner can refit this vessel. Use Installed to inspect the current parts.',
        ) +
        parts.map(partRow).join('')
      )
    if (!stock.length)
      return (
        header +
        menu +
        funds +
        heading(
          'Stock the shipyard',
          'Create a design, fitting or undercrew in the Items directory to add it to this list.',
        )
      )
    const categories = () =>
      [
        ...new Set(
          stock
            .filter((r) => !state.kind || r.item.type === state.kind)
            .map((r) => r.item.system.type || r.item.type),
        ),
      ].sort()
    const kindTabs = [
      ['', 'All'],
      ['design', 'Designs'],
      ['fitting', 'Fittings'],
      ['undercrew', 'Undercrew'],
    ]
    const categoryOptions = () => [
      ['', 'All categories'],
      ...categories().map((k) => [k, titleCase(k)]),
    ]
    const currentRatings = Object.entries(ratings)
      .map(
        ([k, r]) =>
          `<div><span>${esc(titleCase(k))}</span><b>${Number(r.max)}</b></div>`,
      )
      .join('')
    const vault = stock.map((row, i) => {
      const t = row.item
      return `<button type="button" class="wj-stock" data-part="${i}">${t.img ? portrait(t).replace('<img ', '<img loading="lazy" ') : glyph('gear')}<span><small>${esc(titleCase(t.system.type || t.type))}</small><b>${esc(t.name)}</b></span><strong>${Number(t.system.stakes) || 0}<small>stake${Number(t.system.stakes) === 1 ? '' : 's'}</small></strong></button>`
    })
    const evaluate = () => {
      const row = stock.find((t) => t.id === state.choice)
      if (!row) return null
      const item = row.item
      const matches = parts.filter(
        (t) => t.type === item.type && t.system.type === item.system.type,
      )
      const required =
        item.type === 'design' &&
        ['size', 'frame'].includes(item.system.type) &&
        matches.length > 0
      const old = matches.find((t) => t.id === state.replace)
      const { projected, spent, valid } = refit(
        list,
        old?.id,
        item,
        ratings,
        budget,
      )
      const problem =
        required && !old
          ? 'Choose the component to replace.'
          : old?.system.type === 'bite' &&
              !parts.some((t) => t.system.type === 'engine') &&
              this.api?.needsEngine?.(item.name)
            ? 'Install an engine first.'
            : spent > budget
              ? 'You need ' + (spent - budget) + ' more stakes.'
              : !valid
                ? 'Repair damage before lowering this rating.'
                : ''
      return { row, item, matches, old, projected, spent, problem, required }
    }
    const install = async (confirmed = false) => {
      const change = evaluate()
      if (!change || change.problem) return false
      const { item, old, spent } = change
      if (!confirmed) {
        const panel = this.el.querySelector('.wj-confirm')
        panel.querySelector('p').textContent =
          (old
            ? 'Replace ' +
              old.name +
              ' with ' +
              item.name +
              '? This removes the original component and its condition.'
            : 'Install ' + item.name + '?') +
          ' This brings the total to ' +
          spent +
          ' of ' +
          budget +
          ' stakes.'
        panel.hidden = false
        this.el.querySelector('.wd-install').hidden = true
        panel.querySelector('.primary').focus()
        return false
      }
      owned(a)
      const [created] = await a.createEmbeddedDocuments('Item', [
        {
          ...item,
          sort: Math.max(0, ...list.map((i) => i.sort || 0)) + 100000,
        },
      ])
      if (old)
        try {
          await old.delete()
        } catch (error) {
          await created.delete()
          throw error
        }
      state.choice = ''
      state.replace = ''
      this.dockTab = 'Installed'
    }
    this.after = () => {
      const q = (s) => this.el.querySelector(s)
      const results = q('.wj-results'),
        preview = q('.wj-preview'),
        commit = q('.wd-install')
      const paint = () => {
        q('.wj-confirm').hidden = true
        commit.hidden = false
        const evaluation = evaluate()
        commit.disabled = !evaluation || !!evaluation.problem
        for (const b of results.querySelectorAll('[data-part]'))
          b.setAttribute(
            'aria-pressed',
            String(stock[b.dataset.part].id === state.choice),
          )
        if (!evaluation) {
          preview.innerHTML = `<div class="wj-base">${glyph('Shipyard')}<h3>Current ratings</h3><p>Select a part to compare it with your ship.</p></div>
          <div class="wj-ratings">${currentRatings}</div><div class="wj-account"><div>Spent<b>${Number(installed)}</b></div><div>Available<b>${Number(available)}</b></div></div>`
          return
        }
        const { row, item, matches, old, projected, spent, problem, required } =
          evaluation
        const delta = spent - installed
        const details = String(item.system.details || '')
          .split('<small>')[0]
          .replace(/<[^>]*>/g, ' ')
          .replace(/\s+/g, ' ')
          .trim()
        const mods = Object.keys(projected)
          .map((k) => {
            const n = ratings[k].max,
              m = projected[k]
            return `<div class="${m > n ? 'gain' : m < n ? 'loss' : ''}"><span>${esc(titleCase(k))}</span><b>${n === m ? m : n + ' → ' + m}</b></div>`
          })
          .join('')
        preview.innerHTML = `<small>${esc(titleCase(item.system.type))}</small><h2>${esc(item.name)}</h2>
        <div class="wj-desc"></div>${row.page ? this.ref(row.page, row.book) : ''}
        ${matches.length ? select('Replace a matching part', 'replace', [['', required ? 'Select a part' : 'Keep existing parts'], ...options(matches)], old?.id) : ''}
        <div class="wj-ratings">${mods}</div>
        <div class="wj-account"><div>Net cost<b>${delta > 0 ? '+' : ''}${delta}</b></div><div>Stakes left<b>${budget - spent}</b></div></div>
        <p class="${problem ? 'wj-error' : 'wj-mute'}">${esc(problem || 'Review the changes before confirming.')}</p>`
        preview.querySelector('.wj-desc').textContent = details
        const replace = preview.querySelector('select')
        if (replace)
          replace.onchange = () => {
            state.replace = replace.value
            paint()
            q('[name=replace]')?.focus()
          }
      }
      const filter = () => {
        const query = state.query.toLowerCase().trim()
        const hits = stock
          .map((t, i) => ({ i, t }))
          .filter(
            ({ t }) =>
              (!state.kind || state.kind === t.item.type) &&
              (!state.type ||
                state.type === (t.item.system.type || t.item.type)) &&
              (t.name + ' ' + t.item.system.type + ' ' + t.item.type)
                .toLowerCase()
                .includes(query),
          )
        results.innerHTML =
          hits.map(({ i }) => vault[i]).join('') ||
          '<p>No matches. Try a different name or category.</p>'
        q('.wj-count').textContent = hits.length + ' of ' + stock.length
        if (!hits.some(({ t }) => t.id === state.choice)) {
          state.choice = ''
          state.replace = ''
        }
        paint()
      }
      for (const tab of this.el.querySelectorAll('[data-kind]'))
        tab.onclick = () => {
          state.kind = tab.dataset.kind
          state.type = ''
          const group = q('[name=partsType]')
          group.replaceChildren(
            ...categoryOptions().map(
              ([code, label]) => new Option(label, code),
            ),
          )
          for (const other of this.el.querySelectorAll('[data-kind]'))
            other.setAttribute('aria-pressed', String(other === tab))
          filter()
        }
      results.onclick = (e) => {
        const b = e.target.closest('[data-part]')
        if (!b) return
        state.choice = stock[b.dataset.part].id
        state.replace = ''
        paint()
        if (this.el.clientWidth < 820)
          preview.scrollIntoView({ block: 'nearest' })
      }
      q('[name=partsQuery]').oninput = (e) => {
        state.query = e.target.value
        filter()
      }
      q('[name=partsType]').onchange = (e) => {
        state.type = e.target.value
        filter()
      }
      filter()
      results
        .querySelector('[aria-pressed=true]')
        ?.scrollIntoView({ block: 'nearest' })
    }
    return (
      header +
      menu +
      funds +
      `<div class="wj-yard">
     <div><div class="wj-line"><h3>01 &nbsp; Find a component</h3><small class="wj-count"></small></div>
      <div class="wj-types">${kindTabs.map(([k, label]) => `<button type="button" aria-pressed="${k === state.kind}" data-kind="${k}">${label}</button>`).join('')}</div><div class="wj-controls">${field('Search', 'partsQuery', state.query, 'search')}${select('Category', 'partsType', categoryOptions(), state.type)}</div>
      <div class="wj-results"></div>
     </div>
     <div class="wj-inspect"><h3>02 &nbsp; Review refit</h3><div class="wj-preview" aria-live="polite"></div>${btn('Install', install, 'primary wd-install', true)}
      <div class="wj-confirm" hidden><p></p>${line(
        btn('Back', () => {
          this.el.querySelector('.wj-confirm').hidden = true
          this.el.querySelector('.wd-install').hidden = false
          return false
        }),
        btn('Confirm installation', () => install(true), 'primary'),
      )}</div></div>
    </div>`
    )
  }
  Stores() {
    const { ship, pc, crew, btn, val, need } = this
    const owners = [pc, ship, ...crew.filter((a) => a !== pc)].filter(
      (a) => a?.isOwner,
    )
    const inventory = (a) => items(a).filter((t) => t.type === 'resource')
    const send = async (t, a) => {
      if (!a || !t) throw Error('Choose a resource and recipient.')
      if (!ask('Move ' + t.name + ' to ' + a.name + '?')) return false
      await transfer(t, a)
    }
    this.after = () => {
      let source
      for (const card of this.el.querySelectorAll('[draggable=true]')) {
        card.ondragstart = (e) => {
          source = card.dataset.resource
          e.dataTransfer.setData('text/plain', source)
        }
        card.ondragend = () => (source = null)
      }
      for (const zone of this.el.querySelectorAll('[data-owner]')) {
        zone.ondragover = (e) => {
          if (source) e.preventDefault()
        }
        zone.ondrop = (e) => {
          if (!source) return
          e.preventDefault()
          const t = owners.flatMap(inventory).find((i) => i.uuid === source)
          const to = owners.find((a) => a.id === zone.dataset.owner)
          if (t?.parent !== to) this.run(() => send(t, to))
        }
      }
    }
    const craft = async () => {
      const owner = owners.find((a) => a.id === val('maker'))
      owned(owner)
      const used = inventory(owner).filter(
        (t) => this.el.querySelector('[name=c' + t.id + ']')?.checked,
      )
      const name = need('product'),
        kind = val('recipe'),
        tags = val('tags')
      if (
        !ask(
          kind +
            ' · ' +
            name +
            ' for ' +
            owner.name +
            '\nConsume ' +
            (used.map((t) => t.name).join(', ') || 'nothing') +
            '?',
        )
      )
        return false
      const [result] = await owner.createEmbeddedDocuments('Item', [
        {
          name,
          type: 'resource',
          system: {
            type: val('type'),
            tags,
            details: esc(kind + ' · ' + used.map((t) => t.name).join(', ')),
          },
        },
      ])
      if (used.length)
        try {
          await owner.deleteEmbeddedDocuments(
            'Item',
            used.map((t) => t.id),
          )
        } catch (e) {
          await result.delete()
          throw e
        }
    }
    return (
      heading(
        'Cargo & trade',
        'Drag a resource between inventories you own. For other transfers ask the Firefly. Check ingredients under the maker before creating an item.',
      ) +
      (owners.length
        ? `<details><summary>Cook, craft or record a find</summary>${group(select('Maker', 'maker', options(owners)), select('Action', 'recipe', ['Gather', 'Cook', 'Craft', 'Concoct']), field('Result', 'product'), field('Tags & quality', 'tags'), select('Resource', 'type', CONFIG.wildsea.resourceTypes))}${line(btn('Review creation', craft, 'primary'), this.ref(63))}</details>`
        : '') +
      group(
        ...owners.map(
          (a) =>
            `<section data-owner="${a.id}">${heading(a.name)}${inventory(a)
              .map(
                (
                  t,
                ) => `<article draggable="true" data-resource="${esc(t.uuid)}">
  ${line(
    portrait(t),
    btn(t.name, () => t.sheet.render(true)),
    `<input aria-label="Consume ingredient" name="c${t.id}" type="checkbox">`,
  )}
  <p>${esc(t.system.type)} · ${esc(t.system.tags)}</p>
  ${
    owners.length > 1
      ? line(
          select(
            'Move to',
            'to' + t.id,
            options(owners.filter((b) => b !== a)),
          ),
          btn('Move', () =>
            send(
              t,
              owners.find((b) => b.id === val('to' + t.id)),
            ),
          ),
        )
      : ''
  }</article>`,
              )
              .join('')}</section>`,
        ),
      )
    )
  }
  Chart() {
    const { ship, btn, val, need, log } = this
    const pins = Object.entries(flag(ship, 'pins', {}))
    const index = new Map(pins)
    const route = flag(ship, 'route', []).filter((id) => index.has(id))
    const last = route.at(-1)
    const course = flag(ship, 'routeName', 'Uncharted waters')
    const coord = (p) =>
      `${String(range(p.x)).padStart(2, '0')} E · ${String(range(p.y)).padStart(2, '0')} S`
    const pos = (p) =>
      `left:clamp(21px,${range(p.x)}%,100% - 21px);top:clamp(21px,${range(p.y)}%,100% - 21px)`
    const mapPoints = route.map((id) => index.get(id))
    const path = mapPoints.map((p) => range(p.x) + ',' + range(p.y)).join(' ')
    const rose = `<svg class="wc-rose" viewBox="-52 -60 104 112" aria-hidden="true">
     <circle r="35"/><circle r="39" stroke-dasharray="1 3"/><circle r="29"/>
     ${Array.from(
       { length: 8 },
       (_, i) => `<g transform="rotate(${45 * i}) scale(${i % 2 ? 0.59 : 1})">
      <path d="M-7 -7 L0 -43 L7 -7 L0 0Z" fill="#ebe1bc"/><path d="M0 0V-43L7 -7Z" fill="#244b41"/></g>`,
     ).join('')}
     <circle r="4" fill="#d6a34a"/><text y="-47" text-anchor="middle">N</text></svg>`
    const selectPin = (id) => {
      const root = this.el
      const selected = index.get(id)
      for (const node of root.querySelectorAll('[data-chart-id]')) {
        node.classList.toggle('chosen', node.dataset.chartId === id)
        node
          .querySelector('button')
          ?.setAttribute('aria-pressed', String(node.dataset.chartId === id))
      }
      for (const detail of root.querySelectorAll('[data-detail]'))
        detail.hidden = detail.dataset.detail !== id
      const readout = root.querySelector('.wc-position')
      readout.textContent = selected ? coord(selected) : 'Select a point'
      this.selectedPin = id
      this.point = null
      root.querySelector('.wc-target').hidden = true
    }
    this.after = () => {
      const map = this.el.querySelector('.wd-map')
      const current = index.has(this.selectedPin)
        ? this.selectedPin
        : last || pins[0]?.[0] || ''
      selectPin(current)
      for (const node of this.el.querySelectorAll('[data-chart-id]')) {
        node.querySelector('button').onclick = () => {
          selectPin(node.dataset.chartId)
          if (node.classList.contains('wc-pin')) {
            const entry = this.el.querySelector('.wc-entry.chosen')
            if (entry)
              entry.parentElement.scrollTop =
                entry.offsetTop - entry.parentElement.offsetTop
          }
        }
      }
      if (!ship.isOwner) return
      const pick = (x, y) => {
        selectPin('')
        this.point = { x: range(x), y: range(y) }
        const marker = map.querySelector('.wc-target')
        marker.style.cssText = pos(this.point)
        marker.hidden = false
        this.el.querySelector('.wc-position').textContent = coord(this.point)
        this.el.querySelector('.wc-add').open = true
        this.dirty = true
      }
      map.onclick = (e) => {
        if (e.target.closest('button')) return
        const r = map.getBoundingClientRect()
        pick(
          ((e.clientX - r.left) * 100) / r.width,
          ((e.clientY - r.top) * 100) / r.height,
        )
      }
      map.onkeydown = (e) => {
        if (e.target !== map) return
        const step = {
          ArrowLeft: [-1, 0],
          ArrowRight: [1, 0],
          ArrowUp: [0, -1],
          ArrowDown: [0, 1],
        }[e.key]
        if (!step) return
        e.preventDefault()
        const { x, y } = this.point || { x: 50, y: 50 }
        pick(x + step[0], y + step[1])
      }
    }
    const add = async () => {
      if (!this.point) throw Error('Pick a position on the chart.')
      const pin = {
        ...this.point,
        name: need('location'),
        note: val('annotation'),
        link: val('link'),
      }
      const id = uid()
      await log('Charted ' + pin.name, { ['flags.wildsea.pins.' + id]: pin })
      this.selectedPin = id
    }
    const begin = () => {
      const name = need('newroute')
      if (
        route.length &&
        !ask(
          'Start a new course? This clears the plotted line and keeps all discoveries and log entries.',
        )
      )
        return false
      return log('Set course · ' + name, {
        'flags.wildsea.routeName': name,
        'flags.wildsea.route': [],
      })
    }
    const pinButton = (
      id,
      p,
      i,
      marker,
    ) => `<div data-chart-id="${esc(id)}" class="${marker ? 'wc-pin ' + (p.x < 18 ? 'west' : p.x > 82 ? 'east' : '') + (p.y > 80 ? ' south' : '') : 'wc-entry'} ${id === last ? 'here' : ''}" ${marker ? `style="${pos(p)}"` : ''}>
        <button type="button" title="${esc(p.name)} · ${coord(p)}" aria-label="Inspect ${esc(p.name)}"><b>${id === last ? '⚓' : i + 1}</b><span>${esc(p.name)}</span></button>
      </div>`
    const detail = (
      id,
      p,
    ) => `<div data-detail="${esc(id)}" class="wc-detail" hidden>
       <small>${id === last ? 'SHIP POSITION' : 'DISCOVERY'} &nbsp; / &nbsp; ${coord(p)}</small>
       <h3>${esc(p.name)}</h3>${p.note ? `<p>${esc(p.note)}</p>` : ''}
       ${line(
         p.link
           ? btn('Open record', async () => {
               const doc = await fromUuid(p.link)
               if (doc?.visible) doc.sheet.render(true)
               else
                 ui.notifications.warn(
                   'Record unavailable or access restricted.',
                 )
               return false
             })
           : '',
         ship.isOwner && id !== last
           ? btn(
               'Sail here',
               () =>
                 log('Reached ' + p.name, {
                   'flags.wildsea.route': [...route, id],
                 }),
               'primary',
             )
           : '',
       )}
       ${
         ship.isOwner
           ? `<details><summary>Edit discovery</summary>
        ${field('Location', 'name' + id, p.name)}${field('Annotation', 'note' + id, p.note)}${field('Document UUID', 'uuid' + id, p.link)}
        ${line(
          btn('Save', () =>
            ship.update({
              ['flags.wildsea.pins.' + id]: {
                ...p,
                name: need('name' + id),
                note: val('note' + id),
                link: val('uuid' + id),
              },
            }),
          ),
          btn(
            'Remove',
            () =>
              ask('Remove ' + p.name + ' and its stops on this route?') &&
              ship.update({
                ['flags.wildsea.pins.-=' + id]: null,
                'flags.wildsea.route': route.filter((k) => k !== id),
              }),
          ),
        )}
       </details>`
           : ''
       }
      </div>`
    return `<div class="wc-banner"><div class="wc-seal" aria-hidden="true">⚓</div><div><small>SHIP’S CHART &nbsp; / &nbsp; ${esc(ship.name)}</small><h1>${esc(course)}</h1></div>${this.ref(74)}</div>
    <div class="wc-status"><strong>${last ? 'Anchored at ' + esc(index.get(last).name) : 'No position recorded'}</strong>
     <small>${route.length} ${route.length === 1 ? 'stop' : 'stops'} &nbsp; · &nbsp; ${pins.length} ${pins.length === 1 ? 'discovery' : 'discoveries'}</small></div>
    <div class="wc-layout"><div>
      <div class="wd-map" role="group" aria-label="Route chart. ${ship.isOwner ? 'Click or use arrow keys to place a discovery.' : 'Choose a discovery to inspect it.'}" tabindex="0">
       <svg class="wc-grid" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
        <defs><radialGradient id="wc-clear"><stop offset="0.45" stop-color="black"/><stop offset="1" stop-color="white" stop-opacity="0"/></radialGradient>
        <mask id="wc-fog"><rect width="100" height="100" fill="white"/>${pins.map(([, p]) => `<ellipse cx="${range(p.x)}" cy="${range(p.y)}" rx="22" ry="32" fill="url(#wc-clear)"/>`).join('')}</mask></defs>
        <rect width="100" height="100" fill="#f0e5c8" opacity=".45" mask="url(#wc-fog)"/>
        ${route.length > 1 ? `<polyline points="${path}" stroke="#243f37" stroke-width="5"/><polyline points="${path}" stroke="#ffe1a0" stroke-width="2.5" stroke-dasharray="6 7"/>` : ''}</svg>
       ${rose}${pins.map(([id, p], i) => pinButton(id, p, i, true)).join('')}
       <em class="wc-target" hidden>✛</em>
      </div>
      <div class="wc-key"><span>◆ Discovery &nbsp; ⚓ Ship &nbsp; ┄ Route</span><b class="wc-position"></b></div>
      ${
        ship.isOwner
          ? `<details class="wc-add" ${pins.length ? '' : 'open'}><summary>Plot a discovery</summary>
       <p>Click the chart or use its arrow keys. Everyone who can view the ship can read these notes.</p>
       ${group(field('Location', 'location'), field('Annotation', 'annotation'))}
       ${line(field('Journal, scene or actor UUID', 'link'), btn('Place pin', add, 'primary'))}</details>
       <details><summary>Start a new route</summary>${line(field('Route name', 'newroute'), btn('Begin route', begin, 'primary'))}</details>`
          : ''
      }
    </div>
    <aside><h3>Discoveries</h3><div class="wc-index">${pins.map(([id, p], i) => pinButton(id, p, i, false)).join('')}</div>
     <div data-detail="" class="wc-help">${ship.isOwner ? 'Choose a point on the chart, then enter a name to place your pin.' : 'The crew has yet to chart a location.'}</div>
     ${pins.map(([id, p]) => detail(id, p)).join('')}</aside></div>`
  }

  Firefly() {
    const { crew, btn, val, need, chat, catalog, ref } = this
    const db = game.wildsea.trackDatabase
    const tracks = Object.values(db.getTrackData())
    const rows = [
      ...game.actors
        .filter((a) => a.type === 'hazard')
        .map((a) => ({
          name: a.name,
          img: a.img,
          category: a.system.traits,
          doc: a,
        })),
      ...(catalog?.cards || []),
    ]
    const roll = async (list) => {
      if (!list.length) throw Error('No matches.')
      const r = await new Roll('1d' + list.length).evaluate()
      const t = list[r.total - 1]
      await chat(
        t.name +
          ' · ' +
          t.category +
          (t.page ? ' · ' + t.book + ' p. ' + t.page : ''),
        r,
        true,
      )
    }
    const show = async (t) => {
      if (t.doc) return t.doc.sheet.render(true)
      if (t.pack)
        return (await game.packs.get(t.pack).getDocument(t.id)).sheet.render(
          true,
        )
      return this.api.open(t.book, t.page)
    }
    const overview = cards(crew, (a) =>
      line(
        portrait(a),
        btn(a.name, () => a.sheet.render(true)),
        esc(
          items(a)
            .filter((t) => t.type === 'aspect')
            .map(
              (t) =>
                t.name + ' ' + t.system.track.value + '/' + t.system.track.max,
            )
            .join(' · '),
        ),
        esc(
          a.system.mires.map((m) => m.text + ' ' + m.track.value).join(' · '),
        ),
        items(a).filter((t) => t.type === 'resource').length + ' resources',
      ),
    )
    const table = game.tables?.contents ?? []
    const tables = Object.entries(catalog?.tables ?? {})
    const suggested = tables.find(
      ([name]) =>
        name
          .toLowerCase()
          .startsWith((this.v.destination || '$').toLowerCase()) &&
        name.endsWith(this.v.result?.split(' · ')[1]?.split(' (')[0] || '$'),
    )
    return (
      heading('Crew condition') +
      overview +
      this.threatPanel() +
      `<details><summary>Session notes & tracks</summary>
   ${line(
     field('Private session note', 'secret'),
     btn('Send to GMs', () => chat(need('secret'), null, true)),
   )}
   ${line(
     field('Track', 'track'),
     field('Length', 'length', 6, 'number'),
     select('Visibility', 'visibility', ['open', 'hidden', 'secret']),
     btn('Add track', () =>
       db.addTrack({
         label: need('track'),
         groups: String(range(val('length')) || 1),
         visibility: val('visibility'),
       }),
     ),
   )}
   ${cards(tracks, (t) =>
     line(
       esc(t.label),
       esc(t.visibility),
       progress(t.value, t.max),
       btn('−', () => db.markTrack(t.id, false, -1)),
       btn('+', () => db.markTrack(t.id)),
     ),
   )}</details>` +
      heading(
        'Firefly tables',
        'Generated prompts are whispered to GMs. World tables follow their own draw settings.',
      ) +
      (tables.length
        ? line(
            select(
              'Regional watch & prompts',
              'regional',
              tables.map(([k]) => k),
              suggested?.[0],
            ),
            btn(
              'Roll prompt',
              () => roll(catalog.tables[val('regional')]),
              'primary',
            ),
          )
        : '') +
      (table.length
        ? line(
            select('World table', 'table', options(table)),
            btn('Draw', () => game.tables.get(val('table')).draw()),
          )
        : '') +
      heading(
        'Field guide',
        rows.length +
          ' entries · Filter by name, type or region. Roll from the matches to pick a prompt.',
      ) +
      line(
        field('Search', 'filter'),
        btn(
          'Roll matching entry',
          () =>
            roll(
              rows.filter(
                (t, i) =>
                  !this.el.querySelector('[data-row="' + i + '"]').hidden,
              ),
            ),
          'primary',
        ),
        this.api ? btn('Library', () => this.api.open()) : '',
      ) +
      rows
        .map(
          (
            t,
            i,
          ) => `<article data-row="${i}" data-index="${esc([t.name, t.category, t.tags, t.book].join(' '))}">
    ${line(
      t.img ? `<img loading="lazy" alt="" src="${esc(t.img)}">` : '',
      btn(t.name, () => show(t)),
      esc(t.category),
      t.page ? ref(t.page, t.book) : '',
      t.item && this.ship?.isOwner
        ? btn('Add to stores', () =>
            this.ship.createEmbeddedDocuments('Item', [t.item]),
          )
        : '',
    )}</article>`,
        )
        .join('')
    )
  }
}
