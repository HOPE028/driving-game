import { useCallback, useEffect, useRef, useState } from 'react'
import { AppState, Pressable, StatusBar, StyleSheet, Text, Vibration, View } from 'react-native'
import { WebView } from 'react-native-webview'
import * as Haptics from 'expo-haptics'
import * as ScreenOrientation from 'expo-screen-orientation'
import { useKeepAwake } from 'expo-keep-awake'
import { Effects, read } from './haptics'

// The wheel page to show. README.md says how to point it somewhere else.
const address = process.env.EXPO_PUBLIC_WHEEL_URL || 'https://hope028.github.io/driving-game/steering.html'
const originOf = url => /^https:\/\/[^/?#]+/.exec(url)?.[0]
const home = originOf(address)
// ngrok's free links answer with a warning page instead of the file. The
// header skips it for the page and the cookie for everything the page loads.
const tunnel = /\.ngrok-free\.(app|dev)$/.test(home ?? '')

const { Light, Medium, Heavy, Rigid, Soft } = Haptics.ImpactFeedbackStyle
const styles = { light: Light, medium: Medium, heavy: Heavy, rigid: Rigid, soft: Soft }
const effects = new Effects(play)

function play(effect) {
  if (AppState.currentState && AppState.currentState !== 'active') return
  if (effect === 'buzz') Vibration.vibrate()
  else Haptics.impactAsync(styles[effect]).catch(() => {})
}
function feel({ nativeEvent }) {
  if (!home || originOf(nativeEvent.url) !== home) return
  effects.perform(read(nativeEvent.data))
}

// Feel each moment before pairing. The beats match the pace of a real drive.
// Speeding up through four gears, with the gap between them. The beat is the
// one in wheel-feel.js.
const pull = []
for (let gear = 0, at = 0; gear < 4; gear++, at += 240)
  for (let beat = 0; beat < 9; beat++) {
    const level = Math.sqrt((gear * 9 + beat + 3) / 39)
    pull.push([at, level])
    at += 250 - 155 * level
  }
const samples = [
  ['Speeding up', 'speed', 0, pull], ['Big crash', 'hit', 1], ['Small crash', 'hit', .35],
  ['Kerbs', 'kerb', 1, 10, 125], ['Gravel', 'stone', .8, 14, 90], ['Hard braking', 'brake', 1, 10, 140], ['Grass', 'grass', 1, 8, 250],
]
let sampling = []
function stopFeedback() {
  sampling.forEach(clearTimeout)
  sampling = []
  effects.stop()
  Vibration.cancel()
}
function sample([, name, strength, times = 1, pause = 0], wait = 0) {
  stopFeedback()
  const beats = Array.isArray(times) ? times : Array.from({ length: times }, (_, i) => [i * pause, strength])
  sampling = beats.map(([at, level]) => setTimeout(() => {
    effects.perform(read(JSON.stringify({ type: 'feel', name, strength: level })))
  }, wait + at))
}
function TestScreen({ open }) {
  const [waiting, setWaiting] = useState(false)
  useEffect(() => {
    if (!waiting) return
    const timer = setTimeout(() => setWaiting(false), 3000)
    return () => clearTimeout(timer)
  }, [waiting])
  return (
    <View style={look.message}>
      <View style={look.brand}>
        <View style={look.stripe} /><View style={look.stripe} />
        <Text style={look.wordmark}>VELOCITY</Text>
      </View>
      <Text style={look.title}>{waiting ? 'Hold still. Crash coming' : 'Feel it first'}</Text>
      <View style={look.samples}>
        {samples.map(item => (
          <Pressable key={item[0]} style={({ pressed }) => [look.sample, pressed && look.pressed]} onPress={() => { setWaiting(false); sample(item) }}>
            <Text style={look.sampleLabel}>{item[0]}</Text>
          </Pressable>
        ))}
      </View>
      <View style={look.row}>
        <Pressable style={look.sample} disabled={waiting} onPress={() => { setWaiting(true); sample(samples.find(([, name]) => name === 'hit'), 3000) }}>
          <Text style={look.sampleLabel}>Crash in 3 seconds</Text>
        </Pressable>
        <Pressable style={[look.button, look.open]} onPress={() => { stopFeedback(); open() }}><Text style={[look.label, look.openLabel]}>Open steering wheel</Text></Pressable>
      </View>
    </View>
  )
}

export default function App() {
  useKeepAwake()
  const web = useRef(null)
  const [failed, setFailed] = useState(false)
  const [testing, setTesting] = useState(true)
  useEffect(() => {
    // One fixed way up. The page turns its own face for a phone held the
    // other way, and iOS must not rotate it in the middle of a corner.
    ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.LANDSCAPE_RIGHT).catch(() => {})
    const listener = AppState.addEventListener('change', state => {
      if (state !== 'active') stopFeedback()
    })
    return () => { listener.remove(); stopFeedback() }
  }, [])
  const retry = useCallback(() => setFailed(false), [])

  return (
    <View style={look.page}>
      <StatusBar hidden />
      {testing ? <TestScreen open={() => setTesting(false)} /> : failed || !home ? (
        <View style={look.message}>
          <Text style={look.title}>The wheel didn’t load</Text>
          <Text style={look.text}>{home ? 'Check that this phone is online and that Velocity is running on your computer.' : 'The wheel address has to start with https.'}</Text>
          <Pressable style={look.button} onPress={retry}><Text style={look.label}>Try again</Text></Pressable>
        </View>
      ) : (
        <WebView
          ref={web}
          style={look.page}
          source={{ uri: address, headers: tunnel ? { 'ngrok-skip-browser-warning': '1' } : undefined }}
          injectedJavaScriptBeforeContentLoaded={tunnel ? `document.cookie='abuse_interstitial=${home.slice(8)};path=/;secure';true` : undefined}
          originWhitelist={[home]}
          onShouldStartLoadWithRequest={({ url }) => originOf(url) === home}
          onMessage={feel}
          onError={() => setFailed(true)}
          onHttpError={({ nativeEvent }) => { if (originOf(nativeEvent.url) === home && nativeEvent.statusCode >= 400) setFailed(true) }}
          onContentProcessDidTerminate={() => web.current?.reload()}
          scrollEnabled={false}
          bounces={false}
          contentInsetAdjustmentBehavior="never"
          allowsLinkPreview={false}
          hideKeyboardAccessoryView
        />
      )}
    </View>
  )
}

const look = StyleSheet.create({
  page: { flex: 1, backgroundColor: '#0a0e14' },
  message: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 12 },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 3, transform: [{ skewX: '-15deg' }], marginBottom: 10 },
  stripe: { width: 5, height: 16, backgroundColor: '#ff323d' },
  wordmark: { color: '#f7f9fc', marginLeft: 5, fontSize: 22, fontWeight: '900', letterSpacing: -1 },
  title: { color: '#fff', fontSize: 22, fontWeight: '700' },
  text: { color: '#cfd7e4', fontSize: 16, lineHeight: 23, marginTop: 10, maxWidth: 420, textAlign: 'center' },
  button: { marginTop: 22, minHeight: 48, paddingHorizontal: 26, borderRadius: 3, backgroundColor: '#f7f9fc', justifyContent: 'center' },
  samples: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 8, marginTop: 12, maxWidth: 540 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 10 },
  sample: { minHeight: 44, minWidth: 160, paddingHorizontal: 16, borderRadius: 5, backgroundColor: '#101928', borderWidth: 1, borderColor: '#ffffff38', alignItems: 'center', justifyContent: 'center' },
  pressed: { backgroundColor: '#33405a' },
  sampleLabel: { color: '#fff', fontSize: 16, fontWeight: '600' },
  open: { marginTop: 0, minHeight: 48, backgroundColor: '#f1212f' },
  openLabel: { color: '#fff', fontWeight: '800', fontStyle: 'italic', textTransform: 'uppercase', letterSpacing: 1 },
  label: { color: '#05070a', fontSize: 16, fontWeight: '700' },
})
