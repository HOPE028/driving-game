import assert from 'node:assert/strict'

// Measure rendered pixels, not world metres. A path can have a nonzero
// bounding box yet be too thin to see on a long circuit.
export async function minimapTest(page) {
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
