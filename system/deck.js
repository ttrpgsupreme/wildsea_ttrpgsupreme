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
  if (current?.el.isConnected) current.el.remove()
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
  for (const hook of ['renderWildseaPlayerSheet', 'renderWildseaShipSheet']) {
    Hooks.on(hook, (app, html) => {
      const root = html[0] ?? html,
        a = app.actor
      if (
        !a ||
        a.pack ||
        a.isToken ||
        !visible(a) ||
        root.querySelector('.wd-launch')
      )
        return
      const name = root.querySelector('input[name="name"]')
      if (!name) return
      const b = document.createElement('button')
      b.type = 'button'
      b.className = 'wd-launch'
      b.innerHTML =
        '<i class="fa-solid fa-compass"></i> ' +
        (a.type === 'ship' ? 'Journey & shipyard' : 'Crew & advancement')
      b.onclick = () => openDeck(a, a.type === 'player' ? 'Advance' : 'Journey')
      name.after(b)
    })
  }
}
class Deck {
  constructor(actor, page) {
    this.el = document.createElement('div')
    this.el.id = 'wildsea-deck'
    this.el.tabIndex = -1
    this.el.role = 'dialog'
    this.el.ariaLabel = 'Crew deck'
    this.page = page || 'Home'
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
      if (e.target.closest('main') && e.target.name !== 'filter')
        this.dirty = true
    }
    el.onclick = (e) => {
      const target = e.target.closest('[data-job]')
      if (target) this.run(this.jobs[target.dataset.job])
    }
    el.onkeydown = (e) => {
      if (e.key === 'Escape') el.remove()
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
        if (this.el.isConnected) this.refresh()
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
    const { el, btn, nav, page } = this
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
    el.innerHTML = `<header><strong><i class="fa-solid fa-compass"></i> Crew deck</strong>
  ${select('Ship', 'ship', options(this.ships), ship?.id)}${select('Sailor', 'pc', options(this.crew), pc?.id)}
  ${nav('Refresh ↻', () => {}, 'wd-refresh')}${nav('✕', () => el.remove())}</header>
  <nav>${pages
    .map(
      (p, i) =>
        '<div><i class="fa-solid fa-' +
        icons[i] +
        '"></i>' +
        nav(
          p,
          () => {
            this.page = p
          },
          p === page ? 'active' : '',
        ) +
        '</div>',
    )
    .join('')}</nav>
  <main>${page === 'Chart' && ship ? '' : `<div class="wd-hero">${focus ? portrait(focus) : ''}<div><small>THE WILDSEA &nbsp; / &nbsp; ${esc(focus?.name || 'Crew deck')}</small><h1>${page}</h1></div>${this.ref(panelPages[page])}</div>`}${view}</main>`
    const main = el.querySelector('main')
    if (this.last === page) main.scrollTop = old
    this.last = page
    for (const k of ['pc', 'ship'])
      el.querySelector('[name="' + k + '"]').onchange = (e) => {
        this[k + 'Id'] = e.target.value
        this.point = null
        this.selectedPin = null
        this.draw()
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
  Journey() {
    const { ship, crew, v, btn, val, need, log, chat } = this
    const station = (label, k) =>
      select(label, k, [['', 'Unassigned'], ...options(crew)], v[k])
    const person = (k) => crew.find((a) => a.id === v[k])?.name || 'Unassigned'
    const setup = ship.isOwner
      ? `<details ${!v.destination ? 'open' : ''}><summary>Plot a voyage · Assign stations</summary>${group(
          field('Destination', 'dest', v.destination),
          gm() ? field('Progress boxes', 'len', v.max || 6, 'number') : '',
          station('Helm', 'helm'),
          station('Watch', 'watch'),
          station('Tending the engine', 'engine'),
          station('Cartography', 'map'),
          station('Weather', 'weather'),
          field('Pathfinding boxes', 'paths', v.paths || 3, 'number'),
        )}${line(
          btn('Set stations', () =>
            ship.setFlag('wildsea', 'voyage', stations()),
          ),
          gm()
            ? btn(
                'Depart',
                () => {
                  const destination = need('dest'),
                    max = range(val('len'))
                  if (!max) throw Error('Choose 1–100 boxes.')
                  if (
                    v.destination &&
                    v.value < v.max &&
                    !ask('End the current voyage? Its log will be kept.')
                  )
                    return false
                  return log('Departing for ' + destination, {
                    'flags.wildsea.voyage': {
                      destination,
                      max,
                      value: 0,
                      landmarks: 0,
                      turn: 0,
                      pending: false,
                      action: '',
                      result: '',
                      ...stations(),
                    },
                  })
                },
                'primary',
              )
            : 'Ask the Firefly to depart.',
        )}</details>`
      : ''
    function stations() {
      if (val('helm') && val('helm') === val('watch'))
        throw Error('Choose different sailors for helm and watch.')
      return {
        helm: val('helm'),
        watch: val('watch'),
        engine: val('engine'),
        map: val('map'),
        weather: val('weather'),
        paths: range(val('paths')) || 3,
      }
    }
    const watcher = crew.find((a) => a.id === v.watch) || this.pc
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
    const active = v.destination
      ? `<article>${heading(v.destination, 'Watch ' + v.turn + ' · ' + (v.action || 'Ready to depart'))}
   ${line(gm() ? progress(v.value, v.max) : 'Under way', this.ref(72))}<p>Helm · ${esc(person('helm'))} &emsp; Watch · ${esc(person('watch'))}</p>
   ${v.result ? '<h3>' + esc(v.result) + '</h3>' : ''}
   ${
     !ship.isOwner
       ? 'Observer view · A ship owner runs the watch.'
       : v.pending
         ? line(
             btn('Roll watch', () => resolve(false), 'primary'),
             this.ref(73),
             watcher?.isOwner
               ? '<details><summary>Discover · ' +
                   esc(watcher.name) +
                   '</summary>' +
                   group(
                     supplies('chart'),
                     supplies('whisper'),
                     field('Discovery', 'discovery'),
                   ) +
                   line(
                     btn('Record discovery', () => resolve(true)),
                     this.ref(74),
                   ) +
                   '</details>'
               : '',
           )
         : v.value >= v.max
           ? heading('Arrived', v.destination)
           : group(
               ...['Cut a Path', 'Forge Ahead', 'Drop Anchor'].map(
                 (a, i) =>
                   `<div>${btn(
                     a,
                     async () => {
                       const next = sail(v, a)
                       await log(a, { 'flags.wildsea.voyage': next })
                       if (i < 2) await chat(ship.name + ' · ' + a)
                       else this.page = 'Montage'
                     },
                     'primary',
                   )}<p>${['+1 · You can usually steer clear.', '+2 · Expect a close encounter.', 'Stop for a montage. No watch roll.'][i]}</p></div>`,
               ),
             )
   }
   </article>`
      : ''
    const logs = Object.values(flag(ship, 'log', {})).sort(
      (a, b) => b.at - a.at,
    )
    return (
      active +
      setup +
      (v.destination ? this.stations() : '') +
      (gm() ? this.threatPanel() : '') +
      heading('Captain’s log') +
      (ship.isOwner
        ? line(
            field('Entry', 'note'),
            btn('Record', () => log(need('note'))),
          )
        : '') +
      cards(
        logs,
        (t) =>
          `<small>${esc(new Date(t.at).toLocaleString())} · ${esc(t.by)}</small><p>${esc(t.text)}</p>`,
      )
    )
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
      'Firefly only',
      this.ref(73),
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
        'Spend up to three minor milestones or one major per montage task. A major marks three boxes.',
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
    const preview = () => {
      const old = parts.find((t) => t.id === val('replace'))
      const row = stock.find((t) => t.id === val('addition'))
      const item = row?.item
      const { projected, spent, valid } = refit(
        list,
        old?.id,
        item,
        ratings,
        budget,
      )
      const engineNeeded =
        old?.system.type === 'bite' &&
        item?.type === 'design' &&
        !parts.some((t) => t.system.type === 'engine') &&
        this.api?.needsEngine?.(item.name)
      const ok =
        !engineNeeded &&
        valid &&
        item &&
        (!old ||
          (old.type === item.type && old.system.type === item.system.type)) &&
        !(
          item.type === 'design' &&
          ['size', 'frame'].includes(item.system.type) &&
          parts.some(
            (t) => t.system.type === item.system.type && t.id !== old?.id,
          )
        )
      const box = this.el.querySelector('.wd-preview')
      box.innerHTML = `<strong>${spent} / ${budget} stakes</strong> · ${Object.entries(
        projected,
      )
        .map(([k, v]) => esc(k) + ' ' + ratings[k].max + ' → ' + v)
        .join(' · ')}
    ${row?.page ? this.ref(row.page, row.book) : ''}<p>${!item ? 'Select an upgrade.' : !valid ? 'Check budget and existing damage.' : engineNeeded ? 'Install an engine first.' : !ok ? 'Replace a matching component of the same kind.' : 'Check design requirements with your Firefly.'}</p>`
      this.el.querySelector('.wd-install').disabled = !ok
      return ok ? { old, item } : null
    }
    this.after = () => {
      if (!a.isOwner) return
      for (const k of ['addition', 'replace'])
        this.el.querySelector('[name=' + k + ']').onchange = preview
      preview()
    }
    const install = async () => {
      const change = preview()
      if (!change) return false
      const { old, item } = change
      if (
        !ask(
          'Install ' +
            item.name +
            (old
              ? ' in place of ' +
                old.name +
                '? The old component and its condition will be removed.'
              : '?'),
        )
      )
        return false
      const [created] = await a.createEmbeddedDocuments('Item', [
        {
          ...item,
          sort: Math.max(0, ...list.map((i) => i.sort || 0)) + 100000,
        },
      ])
      if (old)
        try {
          await old.delete()
        } catch (e) {
          await created.delete()
          throw e
        }
    }
    const upgrades = a.isOwner
      ? `<article>${line(
          field('Total stakes', 'budget', budget, 'number'),
          btn('Set budget', () =>
            a.setFlag('wildsea', 'budget', range(need('budget'), 9999)),
          ),
          stock.length
            ? ''
            : '<p>Create a design, fitting or undercrew in the Items directory to add it to this list.</p>',
        )}
  ${group(select('Install or recruit', 'addition', [['', 'Select a component'], ...stock.map((t) => [t.id, t.item.system.type + ' · ' + t.name + ' (' + t.item.system.stakes + ')'])]), select('Replace', 'replace', [['', 'Keep all parts'], ...options(parts)]))}
  <div class="wd-preview"></div>${btn('Install', install, 'primary wd-install')}</article>`
      : ''
    return (
      heading(
        'Refit & recruit',
        refit(list, null, null, ratings, budget).spent +
          ' stakes fitted · ' +
          budget +
          ' total',
      ) +
      upgrades +
      heading('Repairs') +
      group(
        ...Object.entries(ratings).map(([k, r]) =>
          line(
            k,
            progress(r.value, r.max || 1),
            a.isOwner
              ? btn(
                  'Repair',
                  () =>
                    a.update({
                      ['system.ratings.' + k + '.value']: r.value - 1,
                    }),
                  '',
                  r.value <= r.burn,
                )
              : '',
          ),
        ),
      ) +
      cards(parts, (t) =>
        line(
          portrait(t),
          btn(t.name, () => t.sheet.render(true)),
          esc(t.system.stakes) + ' stakes',
          a.isOwner && t.system.damaged
            ? btn('Repair', () => t.update({ 'system.damaged': false }))
            : '',
        ),
      ) +
      heading('Ship garden') +
      (a.isOwner && gardens.length
        ? line(
            select('Plant', 'plant', options(gardens)),
            btn('Plant', () =>
              a.createEmbeddedDocuments('Item', [
                gardens.find((t) => t.id === val('plant')).item,
              ]),
            ),
          )
        : '') +
      cards(
        list.filter((t) => t.type === 'aspect'),
        (t) => this.track(t),
      )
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
