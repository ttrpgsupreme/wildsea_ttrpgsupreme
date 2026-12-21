export const range = (n, max = 100) =>
  Math.max(0, Math.min(max, Math.trunc(Number(n) || 0)))
export const band = (n) => (n === 6 ? 2 : n >= 4 ? 1 : 0)
export const watch = (n) => ['Nature', 'Order', 'Peace'][band(n)]
export const threat = (n) =>
  ['Immediate danger', 'Danger with a reward', 'Safe opportunity'][band(n)]

export function sail(v, action, result) {
  const progress = { 'Cut a Path': 1, 'Forge Ahead': 2, 'Drop Anchor': 0 }
  if (
    !Object.hasOwn(progress, action) ||
    !v.destination ||
    v.value >= v.max ||
    v.pending
  )
    throw Error('Finish the current watch or start a new voyage.')
  return {
    ...v,
    value: Math.min(v.max, v.value + progress[action]),
    action,
    pending: action !== 'Drop Anchor',
    result: result || '',
    turn: v.turn + 1,
  }
}

export function advance(project, milestones) {
  const major = milestones.filter((m) => m.subtype === 'major').length
  if (
    !milestones.length ||
    milestones.length > 3 ||
    (major && milestones.length > 1)
  )
    throw Error(
      'Each task accepts either 1 major milestone or 1–3 minor milestones.',
    )
  const value = project.value + (major ? 3 : milestones.length)
  return { ...project, value: Math.min(value, project.max) }
}

export function refit(items, remove, add, ratings, budget) {
  const next = items.filter(
    (i) =>
      ['design', 'fitting', 'undercrew'].includes(i.type) && i.id !== remove,
  )
  if (add) next.push(add)
  const projected = Object.fromEntries(Object.keys(ratings).map((k) => [k, 1]))
  let spent = 0
  for (const item of next) {
    spent += Number(item.system.stakes) || 0
    for (const mod of item.system.ratingMods ?? []) {
      if (Object.hasOwn(projected, mod.rating))
        projected[mod.rating] = range(
          projected[mod.rating] + Number(mod.value),
          8,
        )
    }
  }
  const valid =
    spent <= budget &&
    !Object.entries(projected).some(([k, n]) => n < Number(ratings[k].value))
  return { projected, spent, valid }
}

export async function transfer(item, to) {
  if (
    !item?.isOwner ||
    !to?.isOwner ||
    item.parent === to ||
    item.type !== 'resource'
  )
    throw Error('Both inventories require owner access.')
  const copy = item.toObject()
  delete copy._id
  const [created] = await to.createEmbeddedDocuments('Item', [copy])
  try {
    await item.delete()
  } catch (error) {
    await created.delete()
    throw error
  }
}
