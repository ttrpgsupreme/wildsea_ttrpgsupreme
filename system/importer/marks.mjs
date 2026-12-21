import { WILDSEA } from '../config.js'

// The 02C sheets draw filled dots over a background image. Each crossed-out
// aspect box is two strokes. The binding margin shifts the grid by 9 points.
export async function readMarks(pdf, number, ops) {
  const page = await pdf.getPage(number)
  const dots = [], strokes = []
  try {
    const list = await page.getOperatorList()
    let point
    for (const [i, op] of list.fnArray.entries()) {
      const args = list.argsArray[i]
      if (op === ops.transform) point = args.slice(4)
      if (op !== ops.constructPath || !point) continue
      if (args[0] === ops.fill) dots.push(point)
      if (args[0] === ops.stroke && point[0] > 530) strokes.push(point)
    }
  } finally {
    page.cleanup()
  }
  const offset = dots.some(([x, y]) => Math.abs(x - 335) < 2 && Math.abs(y - 387) < 2) ? 0 : 9
  function grid(keys, columns, rows, slots) {
    return Object.fromEntries(keys.map((key, i) => {
      const x = columns[Math.floor(i / rows.length)] + offset
      const y = rows[i % rows.length]
      const value = dots.filter(([dx, dy]) =>
        Math.abs(dy - y) < 3 && dx >= x - 3 && dx <= x + (slots - 1) * 12 + 3).length
      return [key, value]
    }))
  }
  // Edges run across the sheet, unlike skills and languages.
  const edgeRows = ['grace', 'sharps', 'veils', 'iron', 'teeth', null, 'instinct', 'tides']
  const edges = grid(edgeRows, [308, 392, 467], [546, 533, 521], 1)
  delete edges.null
  const skills = grid(WILDSEA.skills, [308, 391, 467], [483, 471, 459, 447, 435, 423], 3)
  const languages = grid(WILDSEA.languages, [335, 467], [387, 375, 363, 351, 339, 328], 3)
  const tracks = [537, 488, 439, 390].map(y =>
    8 - strokes.filter(([, dy]) => Math.abs(y - dy) < 4).length / 2)
  if (languages.lowSour !== 3 || tracks.some(n => !Number.isInteger(n) || n < 1 || n > 8)) {
    throw new Error(`Could not read sheet markings on page ${number}.`)
  }
  return { edges, skills, languages, tracks }
}
