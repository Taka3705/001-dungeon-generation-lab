import {it,expect} from 'vitest'
import {animate} from './lessonFrames'
import {lessons,topics} from './lessons'
import {generate} from './generate'
import {reachable,replay} from './events'

for(const topic of topics) it('illustrates and runs '+topic,()=>{
  const s=lessons[topic].settings
  const scenes=animate(topic)
  expect(scenes.length).toBeGreaterThan(2)
  for(const scene of scenes){
    expect(scene.text.length).toBeGreaterThan(0)
    const w=scene.width??s.width, h=scene.height??s.height
    for(const l of scene.lines) {
      expect(l.points.length).toBeGreaterThan(0)
      expect(l.points.every(({x,y})=>x>=0 && y>=0 && x<w && y<h)).toBe(true)
    }
  }
  const map=replay(s.width,s.height,generate(s))
  expect(reachable(map)).toBe(map.rooms.length)
})
it('shows rejected placements and all six wall choices',()=>{
  expect(animate('Random').some(s=>s.reject)).toBe(true)
  const walls=animate('stick')
  expect(walls).toHaveLength(8)
  expect(walls.at(-1)!.lines).toHaveLength(6+11)
})
