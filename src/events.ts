export type Point = { x: number; y: number }
export type Rect = Point & { w: number; h: number }
export type Step =
  | { kind: 'split'; from: Point; to: Point }
  | { kind: 'room'; room: Rect }
  | { kind: 'path'; cells: Point[] }

export const center = (r: Rect) => ({ x: r.x + (r.w >> 1), y: r.y + (r.h >> 1) })

export function replay(width: number, height: number, steps: Step[], count = steps.length) {
  const grid = Array.from({ length: height }, () => Array<number>(width).fill(0))
  const rooms: Rect[] = []
  const splits = []
  for (const step of steps.slice(0, count)) {
    if (step.kind === 'split') splits.push(step)
    if (step.kind === 'room') {
      const r = step.room
      rooms.push(r)
      for (let y = r.y; y < r.y + r.h; y++) grid[y].fill(1, r.x, r.x + r.w)
    }
    if (step.kind === 'path') {
      for (const {x,y} of step.cells) grid[y][x] ||= 2
    }
  }
  return { grid, rooms, splits }
}

export function reachable({grid, rooms}: ReturnType<typeof replay>) {
  if (!rooms.length) return 0
  const seen = grid.map(row => row.map(() => false))
  const queue = [center(rooms[0])]
  while (queue.length) {
    const {x,y} = queue.pop()!
    if (!grid[y]?.[x] || seen[y][x]) continue
    seen[y][x] = true
    queue.push({x:x+1,y}, {x:x-1,y}, {x,y:y+1}, {x,y:y-1})
  }
  return rooms.filter(room => {
    const {x,y} = center(room)
    return seen[y][x]
  }).length
}
