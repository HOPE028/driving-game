import { useCallback, useEffect, useRef, useState } from 'react'
import { Pressable, StatusBar, StyleSheet, Text, Vibration, View } from 'react-native'
import { WebView } from 'react-native-webview'
import * as Haptics from 'expo-haptics'
import * as ScreenOrientation from 'expo-screen-orientation'
import { useKeepAwake } from 'expo-keep-awake'
import { read } from './haptics'

// The wheel page to show. README.md says how to point it somewhere else.
const address = process.env.EXPO_PUBLIC_WHEEL_URL || 'https://hope028.github.io/driving-game/steering.html'
const originOf = url => /^https:\/\/[^/?#]+/.exec(url)?.[0]
const home = originOf(address)
// ngrok's free links answer with a warning page instead of the file. The
// header skips it for the page and the cookie for everything the page loads.
const tunnel = /\.ngrok-free\.(app|dev)$/.test(home ?? '')

const { Light, Medium, Heavy, Rigid, Soft } = Haptics.ImpactFeedbackStyle
const styles = { light: Light, medium: Medium, heavy: Heavy, rigid: Rigid, soft: Soft }
let timers = []

function play(effect) {
  if (effect === 'buzz') Vibration.vibrate()
  else Haptics.impactAsync(styles[effect]).catch(() => {})
}
function feel({ nativeEvent }) {
  if (!home || originOf(nativeEvent.url) !== home) return
  perform(read(nativeEvent.data))
}
function perform(message) {
  if (!message) return
  // Only a new crash or a stop cuts the knocks after a crash short.
  if (message.name === 'hit' || message.name === 'stop') {
    timers.forEach(clearTimeout)
    timers = []
  }
  for (const [delay, effect] of message.effects) {
    if (delay) timers.push(setTimeout(play, delay, effect))
    else play(effect)
  }
}

// Feel each moment before pairing. The beats match the pace of a real drive.
const samples = [
  ['Big crash', 'hit', 1], ['Small crash', 'hit', .35], ['Gear shift', 'shift', 1],
  ['Kerbs', 'kerb', 1, 10, 125], ['Gravel', 'stone', .8, 14, 90], ['Hard braking', 'brake', 1, 10, 140], ['Grass', 'grass', 1, 8, 250], ['Top speed', 'topSpeed', 1, 16, 110],
]
let sampling = []
function sample([, name, strength, times = 1, pause = 0], wait = 0) {
  sampling.forEach(clearTimeout)
  perform(read('{"type":"feel","name":"stop","strength":1}'))
  const message = read(JSON.stringify({ type: 'feel', name, strength }))
  sampling = Array.from({ length: times }, (_, i) => setTimeout(perform, wait + i * pause, message))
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
      <Text style={look.title}>{waiting ? 'Hold still. Crash coming' : 'Feel it first'}</Text>
      <View style={look.samples}>
        {samples.map(item => (
          <Pressable key={item[0]} style={({ pressed }) => [look.sample, pressed && look.pressed]} onPress={() => sample(item)}>
            <Text style={look.sampleLabel}>{item[0]}</Text>
          </Pressable>
        ))}
      </View>
      <View style={look.row}>
        <Pressable style={look.sample} onPress={() => { setWaiting(true); sample(samples[0], 3000) }}>
          <Text style={look.sampleLabel}>Crash in 3 seconds</Text>
        </Pressable>
        <Pressable style={[look.button, look.open]} onPress={open}><Text style={look.label}>Open steering wheel</Text></Pressable>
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
    return () => timers.forEach(clearTimeout)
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
  page: { flex: 1, backgroundColor: '#131313' },
  message: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32 },
  title: { color: '#fff', fontSize: 22, fontWeight: '700' },
  text: { color: '#cfd7e4', fontSize: 16, lineHeight: 23, marginTop: 10, maxWidth: 420, textAlign: 'center' },
  button: { marginTop: 22, minHeight: 48, paddingHorizontal: 26, borderRadius: 24, backgroundColor: '#fff', justifyContent: 'center' },
  samples: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 10, marginTop: 18, maxWidth: 560 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 10 },
  sample: { minHeight: 52, minWidth: 170, paddingHorizontal: 20, borderRadius: 14, backgroundColor: '#1b222d', alignItems: 'center', justifyContent: 'center' },
  pressed: { backgroundColor: '#33405a' },
  sampleLabel: { color: '#fff', fontSize: 16, fontWeight: '600' },
  open: { marginTop: 0, minHeight: 52 },
  label: { color: '#05070a', fontSize: 16, fontWeight: '700' },
})
