export type Point = { x: number; y: number }
export type Rect = Point & { w: number; h: number }
export type Step =
  | { kind: 'split'; from: Point; to: Point }
  | { kind: 'room'; room: Rect }
  | { kind: 'path'; cells: Point[]; route?: {pair:number; relaxed:boolean; retries:number; policy?:import('./astar').Policy}; role?: 'inner'|'shortcut'|'perimeter'|'maze'|'mesh' }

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

// Measure the carved map, including incidental junctions between corridors.
export function explore({grid, rooms}: ReturnType<typeof replay>) {
  const path:Point[] = []
  if (!rooms.length) return {lengths:[],path}
  const dist = grid.map(row => row.map(() => -1))
  const start = center(rooms[0])
  const queue = [start]
  dist[start.y][start.x] = 0
  for (let i=0; i<queue.length; i++) {
    const {x,y} = queue[i]
    for (const [nx,ny] of [[x+1,y],[x-1,y],[x,y+1],[x,y-1]]) {
      if (!grid[ny]?.[nx] || dist[ny][nx]>=0) continue
      dist[ny][nx] = dist[y][x]+1
      queue.push({x:nx,y:ny})
    }
  }
  const lengths = rooms.map(room => {
    const {x,y} = center(room)
    return dist[y][x]
  })
  let p = center(rooms[rooms.length-1])
  while(dist[p.y][p.x]>=0) {
    path.push(p)
    const {x,y}=p
    if (!dist[y][x]) break
    p = [{x:x-1,y},{x:x+1,y},{x,y:y-1},{x,y:y+1}]
      .find(q=>dist[q.y]?.[q.x]===dist[y][x]-1)!
  }
  return {lengths,path:path.reverse()}
}

export function distances(frame: ReturnType<typeof replay>) {
  return explore(frame).lengths
}

export function reachable(frame: ReturnType<typeof replay>) {
  return distances(frame).filter(n=>n>=0).length
}
