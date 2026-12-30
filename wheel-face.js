// The floor and the dashed target stay fixed as the phone pivots about
// its long lower edge. Both displays demonstrate the same landscape grip.
export function buildTilt(root) {
  root.innerHTML = `
    <div class="tiltDemo">
      <div class="tiltScene">
        <div class="tiltFloor"></div>
        <div class="tiltGoal"></div>
        <div class="tiltPhone"><i></i><b></b></div>
      </div>
    </div>`
}

export function tiltPrompt(root, pitch) {
  root.classList.toggle('faceDown', pitch < 0)
  return pitch > 0 ? 'Tilt the top toward you' : 'Tilt the top away from you'
}

// The desktop lesson uses the actual controller layout and hit targets.
export function buildFace(root) {
  root.insertAdjacentHTML('afterbegin', `
    <svg width="0" height="0" aria-hidden="true">
  <symbol id="wc-pause" viewBox="0 0 24 24"><path d="M7 4h4v16H7zM13 4h4v16h-4z"/></symbol>
  <symbol id="wc-play" viewBox="0 0 24 24"><path d="M7 3.5v17L21 12z"/></symbol>
  <symbol id="wc-garage" viewBox="0 0 24 24"><path d="M12 3 2 9v12h4v-9h12v9h4V9zM8 14h8v2H8zM8 18h8v2H8z"/></symbol>
  <symbol id="wc-view" viewBox="0 0 24 24"><path fill-rule="evenodd" d="M2 7h5l2-3h6l2 3h5v13H2zM12 9a4.5 4.5 0 1 0 0 9 4.5 4.5 0 0 0 0-9zM12 11.2a2.3 2.3 0 1 1 0 4.6 2.3 2.3 0 0 1 0-4.6z"/></symbol>
  <symbol id="wc-rear" viewBox="0 0 24 24"><path d="M9 4 1 12l8 8v-5h6a4 4 0 0 1 4 4h4c0-6-3-10-9-10H9z"/></symbol>
  <symbol id="wc-rocket" viewBox="0 0 24 24"><path fill-rule="evenodd" d="M13 1c1 6-4 7-3 11-2-1-3-3-3-5-3 3-5 9-1 13a9 9 0 0 0 13-1c4-6-1-14-6-18Zm0 11c0 3-4 4-4 7a3 3 0 0 0 6 0c0-3-1-5-2-7Z"/></symbol>
  <symbol id="wc-level" viewBox="0 0 24 24"><path d="M10.8 2h2.4v6h-2.4zM10.8 16h2.4v6h-2.4zM2 10.8h6v2.4H2zM16 10.8h6v2.4h-6zM12 10a2 2 0 1 1 0 4 2 2 0 0 1 0-4z"/></symbol>
  <symbol id="wc-drift" viewBox="0 0 32 28"><g transform="rotate(24 19 9)"><rect x="12" y="3" width="16" height="12" rx="3"/><path d="M15 3l2-2h6l2 2M14 15v2m12-2v2M15 11h2m6 0h2"/></g><path d="M10 16c-10 2 2 6-6 10m15-7c-8 2 3 5-5 8"/></symbol>
  <symbol id="wc-arrow" viewBox="0 0 24 24"><path d="M15 4 5 12l10 8z"/></symbol>
    </svg>
    <div id="lights" aria-hidden="true">${'<i></i>'.repeat(15)}</div>
    <div class="caps left">
      <button class="cap" data-tap="pause" id="pauseCap"><i><svg><use href="#wc-pause"/></svg></i><span>Pause</span></button>
      <button class="cap" data-tap="camera"><i><svg><use href="#wc-view"/></svg></i><span>Camera</span></button>
    </div>
    <div class="caps right">
      <button class="cap" id="rearCap" data-tap="rear" aria-pressed="false"><i><svg><use href="#wc-rear"/></svg></i><span>Rear</span></button>
      <button class="cap" id="auxCap" data-tap="center"><i><svg><use href="#wc-level"/></svg></i><span>Recenter</span></button>
    </div>

    <div class="wheelGrip left">
      <div class="steerKeys"><button data-hold="left" aria-label="Steer left"><svg><use href="#wc-arrow"/></svg></button><button data-hold="right" aria-label="Steer right"><svg><use href="#wc-arrow"/></svg></button></div>
      <div role="button" class="drift" data-hold="h"><i><svg><use href="#wc-drift"/></svg></i><span>Drift</span></div>
      <div role="button" class="pad brake" data-hold="b"><span>Brake</span></div>
    </div>
    <div class="wheelGrip right">
      <div class="cityPedals" hidden>
        <button class="cap wheelHorn" data-hold="horn">Horn</button>
        <button class="cap" data-hold="cruise" aria-label="Hold to cruise">Cruise</button>
      </div>
      <div role="button" class="pad gas" data-hold="g"><span>Gas</span></div>
    </div>

  `)
  root.querySelector('#display').insertAdjacentHTML('beforeend', `
    <section id="training" hidden aria-label="Wheel setup">
      <strong id="tStep"></strong>
      <h2 id="tTitle" aria-live="polite"></h2>
      <p id="tDetail"></p>
    </section>`)
}

export const lessons = [
  ['b', 'Tap Brake', 'Bottom left · Slow the car down.'],
  ['h', 'Tap Drift', 'Above Brake · Pull the handbrake to slide.'],
  ['g', 'Tap Gas', 'Right pedal · Accelerate.'],
]

export function showLesson(root, pedals) {
  const index = pedals === null ? -1 : lessons.findIndex((_, i) => !(pedals & (1 << i)))
  for (const [i, [key]] of lessons.entries()) {
    const control = root.querySelector('[data-hold=' + key + ']')
    control.classList.toggle('target', i === index)
    control.classList.toggle('tried', !!(pedals & (1 << i)))
  }
  if (index < 0) return
  root.querySelector('#tStep').textContent = 'Practice · ' + (index + 1) + ' of 3'
  root.querySelector('#tTitle').textContent = lessons[index][1]
  root.querySelector('#tDetail').textContent = lessons[index][2]
}
