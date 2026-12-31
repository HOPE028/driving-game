// The computer's side of the phone's menu. The garage keeps every choice.
// This passes on what the phone asks for and reports back what is set.
export class PhoneMenu {
  // `game` reads and changes the real garage. See main.js.
  constructor(game, send) {
    this.game = game
    this.send = send
    this.want = {}
    this.next = 0
  }
  cancel() {
    // Settle may still be awaiting a model. Clear its original queue too.
    for (const name of Object.keys(this.want)) delete this.want[name]
    this.told = null
  }
  receive([name, value]) {
    const { game, want } = this, garage = game.garage
    if (name === 'rematchCrash') {
      if (game.canSetRematch) game.rematchCrash(value)
      return
    }
    if (name === 'repair') {
      if (game.paused && game.pauseId === value) game.repair()
      return
    }
    if (name === 'setting') {
      if (game.paused && game.pauseId === value[0]) {
        game.setting(value[1], value[2])
        this.next = 0
      }
      return
    }
    if (name === 'garage') return game.exit()
    if (name === 'resume' || name === 'restart' || name === 'again') return game[name]()
    if (game.choosingRace) {
      if (['difficulty', 'laps', 'contact', 'crashSimulator', 'startAgain', 'cancelAgain'].includes(name)) {
        game.editRace(name, value)
        this.next = 0
      }
      return
    }
    if (!garage && !game.loading) return
    if (game.lobby) {
      // Garage previews and delayed garage commands never change a live room.
      if (['lobbyCar', 'lobbyTrack', 'laps', 'contact', 'crashSimulator', 'race', 'leave'].includes(name)) {
        game.lobbyAction(name, value)
        // Reply even if the computer rejected a change during a countdown.
        this.told = null
        this.next = 0
      }
    } else if (name === 'paint') game.paint(...value)
    else if (name === 'difficulty') game.rules({ aiDifficulty: value })
    else if (name === 'laps') game.rules({ aiLaps: value })
    else if (name === 'contact') game.rules({ aiContact: value })
    else if (name === 'crashSimulator') game.rules({ aiCrashSimulator: value })
    else if (name === 'lookCar' || name === 'lookTrack') {
      if (garage && !this.busy) game.look(name === 'lookCar' ? 'car' : 'track', value)
    } else if (name === 'go') want.go = { kind: value[0], car: value[1], city: value[2] }
    else if (name === 'join') want.go = { kind: 'join', code: value[0], car: value[1] }
    else if (name === 'create') want.go = { kind: 'create', car: value }
    else if (name === 'car' || name === 'track' || name === 'mapDetail' || name === 'rain') want[name] = value
    this.settle()
  }
  get busy() { return !!this.working || Object.keys(this.want).length > 0 }
  // Cars and tracks take time to load. Keep only the newest of each choice,
  // and start the race last.
  async settle() {
    const { game, want } = this
    if (this.working || !game.garage || game.lobby) return
    this.working = true
    try {
      while (game.garage) {
        if (want.car !== undefined) {
          const id = this.loadingCar = want.car
          delete want.car
          await game.setCar(id)
          this.loadingCar = null
        } else if (want.track !== undefined || want.mapDetail !== undefined) {
          // A phone may change both while a car is loading. Build once
          // and acknowledge the actual detail, including a texture fallback.
          const id = this.loadingTrack = want.track ?? game.describe().track
          const detail = this.loadingDetail = want.mapDetail
          delete want.track
          delete want.mapDetail
          await game.setTrack(id, detail)
          this.loadingTrack = this.loadingDetail = null
        } else if (want.rain !== undefined) {
          const on = want.rain
          delete want.rain
          game.setRain(on)
        } else if (want.go) {
          const { kind, code, car, city } = want.go
          delete want.go
          // The one they chose may have failed to load.
          if (car !== game.describe().car) continue
          await game.go(kind, code, city)
          break
        } else break
      }
    } finally {
      this.working = false
      this.loadingCar = this.loadingTrack = this.loadingDetail = null
      this.next = 0
    }
  }
  describe() {
    const { game, want } = this, now = game.describe()
    return {
      ...now,
      car: want.car ?? this.loadingCar ?? now.car,
      track: want.track ?? this.loadingTrack ?? now.track,
      mapDetail: want.mapDetail ?? this.loadingDetail ?? now.mapDetail,
      rain: want.rain ?? now.rain,
      going: want.go?.kind ?? '',
      busy: +(this.busy || game.loading),
    }
  }
  // Once per frame. `phone` names the connected phone, or is empty.
  update(now, phone) {
    if (!phone) {
      this.told = this.phone = null
      return
    }
    // Choices also wait for loading that started on the computer. Once a
    // race is running, whatever was left has been overtaken.
    if (this.busy && !this.working) {
      if (this.game.garage) this.settle()
      else if (!this.game.loading) for (const name of Object.keys(this.want)) delete this.want[name]
    }
    if (now < this.next && this.phone === phone) return
    this.next = now + 100
    const packet = { type: 'menu', ...this.describe() }, text = JSON.stringify(packet)
    if (this.phone === phone && this.told === text) return
    this.phone = phone
    this.told = text
    this.send(packet)
  }
}
