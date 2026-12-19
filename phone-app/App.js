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

const { Light, Medium, Heavy, Rigid, Soft } = Haptics.ImpactFeedbackStyle
const styles = { light: Light, medium: Medium, heavy: Heavy, rigid: Rigid, soft: Soft }
let timers = []

function play(effect) {
  if (effect === 'buzz') Vibration.vibrate()
  else Haptics.impactAsync(styles[effect]).catch(() => {})
}
function feel({ nativeEvent }) {
  if (!home || originOf(nativeEvent.url) !== home) return
  const message = read(nativeEvent.data)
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

export default function App() {
  useKeepAwake()
  const web = useRef(null)
  const [failed, setFailed] = useState(false)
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
      {failed || !home ? (
        <View style={look.message}>
          <Text style={look.title}>The wheel didn’t load</Text>
          <Text style={look.text}>{home ? 'Check that this phone is online and that Velocity is running on your computer.' : 'The wheel address has to start with https.'}</Text>
          <Pressable style={look.button} onPress={retry}><Text style={look.label}>Try again</Text></Pressable>
        </View>
      ) : (
        <WebView
          ref={web}
          style={look.page}
          // ngrok's free links show a warning page without this header.
          source={{ uri: address, headers: /\.ngrok-free\.(app|dev)$/.test(home) ? { 'ngrok-skip-browser-warning': '1' } : undefined }}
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
  page: { flex: 1, backgroundColor: '#05070a' },
  message: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32 },
  title: { color: '#fff', fontSize: 22, fontWeight: '700' },
  text: { color: '#cfd7e4', fontSize: 16, lineHeight: 23, marginTop: 10, maxWidth: 420, textAlign: 'center' },
  button: { marginTop: 22, minHeight: 48, paddingHorizontal: 26, borderRadius: 24, backgroundColor: '#fff', justifyContent: 'center' },
  label: { color: '#05070a', fontSize: 16, fontWeight: '700' },
})
