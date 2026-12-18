import assert from 'node:assert/strict'

// Use the projected route's first point so the test covers viewBox,
// element order and scale changes independently of the layout calculation.
export async function checkStartLines(maps){
  const marks=await maps.evaluateAll(nodes=>nodes.map(svg=>{
    const route=svg.querySelector('path')
    const [edge,line]=svg.querySelectorAll('.startLine polyline')
    const p=route.getPointAtLength(0),[a,b]=line.points
    const style=getComputedStyle(line),outline=getComputedStyle(edge)
    const bounds=line.getBoundingClientRect()
    return {
      error:Math.hypot((a.x+b.x)/2-p.x,(a.y+b.y)/2-p.y),
      aligned:edge.getAttribute('points')===line.getAttribute('points'),
      contrast:outline.stroke!==style.stroke&&parseFloat(outline.strokeWidth)>parseFloat(style.strokeWidth),
      width:parseFloat(style.strokeWidth)*(style.vectorEffect==='non-scaling-stroke'?1:line.getScreenCTM().a),
      length:Math.hypot(bounds.width,bounds.height)
    }
  }))
  assert.ok(marks.length)
  for(const mark of marks){
    assert.ok(mark.aligned&&mark.error<.1,'Start not on the timing line')
    assert.ok(mark.contrast&&mark.width>=1.5&&mark.length>=5,'Indistinct start line')
  }
}

// Measure rendered pixels, not world metres. A path can have a nonzero
// bounding box yet be too thin to see on a long circuit.
export async function minimapTest(page) {
  if (await page.locator('#hud.practice').count()) {
    const empty = await page.locator('#mapbox .startLine polyline').evaluateAll(lines => lines.every(l => !l.points.length))
    assert.ok(empty, 'Practice must not show a timing line')
  } else await checkStartLines(page.locator('#mapbox .map'))
  const map = await page.evaluate(() => {
    const svg = document.querySelector('#mapbox .map')
    const line = svg.querySelector('.mapLine'), edge = svg.querySelector('.mapEdge')
    const player = svg.querySelector('[data-player]')
    const width = path => {
      const style = getComputedStyle(path)
      return parseFloat(style.strokeWidth) * (style.vectorEffect==='non-scaling-stroke' ? 1 : path.getScreenCTM().a)
    }
    const bounds = line.getBoundingClientRect(), dot = player.getBoundingClientRect()
    return {
      route:width(line), border:width(edge), contrast:getComputedStyle(line).stroke!==getComputedStyle(edge).stroke,
      aligned:line.getAttribute('d')===edge.getAttribute('d'),
      visible:bounds.width>40 && bounds.height>20 && bounds.left>=0 && bounds.bottom<=innerHeight,
      driver:dot.width>4 && svg.lastElementChild===player,
      clear:document.querySelector('#rivals').getBoundingClientRect().bottom<=bounds.top &&
        [...document.querySelectorAll('.touch button')].every(button=>{
          const r=button.getBoundingClientRect()
          return !r.width || r.left>=bounds.right || r.top>=bounds.bottom
        })
    }
  })
  assert.ok(map.visible && map.driver,'Missing circuit or player marker')
  assert.ok(map.aligned && map.contrast && map.route>=2 && map.border>=map.route+1.5,'Indistinct route or border')
  assert.ok(map.clear,'Leaderboard or pedal covers the map')
}
