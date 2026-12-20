import test from 'node:test'
import assert from 'node:assert/strict'
import { avatars, driverName, validAvatar } from '../driver-profile.js'

test('driver names preserve case, normalize compatibility forms and allow innocent substrings', () => {
  assert.equal(driverName(' Ｒａｃｅｒ＿０１ '), 'Racer_01')
  for (const name of ['Ace', 'F1-Driver', 'Lap_42', 'Spice', 'Raccoon', 'Spike', 'Spitfire',
    'Scunthorpe', 'Ginger', 'Classic', 'Con', 'Speedy_Driver---2026'])
    assert.equal(driverName(name), name)
})

test('rejects markup, controls, mixed alphabets and names without three alphanumerics', () => {
  for (const name of [null, 42, {}, [], '---', 'a_b', 'x'.repeat(21), 'a b c', '<b>Ace</b>',
    'A\u200bce', 'A\u202ee', '\ufeffAce', 'R\u0430cer', 'Αce', 'A\x00ce'])
    assert.equal(driverName(name), null)
})

test('moderation catches common separators, case changes, leetspeak and repeated characters', () => {
  for (const name of ['N1_G-g3R', 'xXnIGGGaaXx', 'W3T__b4CK', 'F4GG-0t', 'F-A-G',
    'ｒｅＴ４ｒｄ', 'Racer-K1ke', 'Ch1nk-1', 'sP1c', 'n-1_g_9_e_r', 'fAAAggO0TT',
    'xX_9F4G12xX', 'Lap-S_P_1_C-007', '123K1k3_XX', 'xXc00nXx', '7xDyK3x1'])
    assert.equal(driverName(name), null)
})

test('avatars are a fixed set of single emoji selected by integer index only', () => {
  assert.equal(new Set(avatars).size, 8)
  for (const [id, icon] of avatars.entries()) {
    assert.ok(validAvatar(id))
    assert.match(icon, /^\p{Emoji_Presentation}$/u)
  }
  for (const id of [-1, 8, .5, '0', Infinity, null, {}, [], 'https://example.invalid/'])
    assert.equal(validAvatar(id), false)
})
