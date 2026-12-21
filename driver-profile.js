// Shared by the Worker, multiplayer peers and profile editor. Send only
// the index over the wire. Never fetch an image URL supplied by a driver.
export const avatars = Object.freeze(['🏁', '🚥', '🦊', '🐼', '🦈', '🦅', '🌲', '⚡'])
export const validAvatar = id => Number.isInteger(id) && id >= 0 && id < avatars.length
export const nameHelp = 'Choose a respectful name with 3–20 characters. Use A–Z, 0–9, _ or - and include at least 3 letters or numbers. No slurs.'
export const passwordHelp = 'Use a password with 8–128 characters.'

export function validPassword(value) {
  if (typeof value !== 'string' || /[\ud800-\udfff]/u.test(value)) return false
  const length = [...value].length
  return length >= 8 && length <= 128
}

// Sign-in checks syntax only. Changing the public display policy later
// must not lock someone out of their existing account.
export function loginName(value) {
  if (typeof value !== 'string' || value.length > 128 || /\p{Cf}/u.test(value)) return null
  const name = value.normalize('NFKC').trim()
  return /^[a-zA-Z0-9_-]{3,20}$/.test(name) ? name : null
}

// A narrow English denylist, not general-purpose moderation. Look for
// distinctive roots inside decorated names. Check ambiguous short words
// separately so names such as Spice, Raccoon and Spitfire remain usable.
const roots = /n+[il]+g{2,}(?:[ae]+r+|a+|u+h+)|f+a+g+o+t+|w+e+t+b+a+c+k+|r+e+t+a+r+d+|t+r+a+n{2,}y+|s+h+e+m+a+l+e+|z+i+p+e+r+h+e+a+d+/
// Match numeric wrappers separately from digit substitutions within a
// word, including substitutions of the first or last letter.
const words = /^[x\d]*(?:f+[a4]+[g69]+|d+y+k+[e3]+|[s5]+p+[il1]+[ck]+|k+[il1]+k+[e3]+|c+h+[il1]+n+k+|[g69]+[o0]{2,}k+|c+[o0]{2,}n+|p+[a4]+k+[il1]+|n+[il1]+[g69]+(?:[e3]+r+|[a4]+)?)[s5]*[x\d]*$/

function blocked(part) {
  const plain = part.replace(/\d/g, digit => 'oizeasgtbg'[digit])
  return roots.test(plain) || words.test(part)
}

export function driverName(value) {
  const name = loginName(value)
  if (!name) return null
  const parts = name.toLowerCase().split(/[-_]+/).filter(Boolean)
  if (parts.join('').length < 3) return null
  // Check adjacent pieces together too. A separated word can sit between
  // two legitimate tags. At 20 characters there are at most 10 pieces.
  for (let start = 0; start < parts.length; start++) {
    let piece = ''
    for (let end = start; end < parts.length; end++) {
      piece += parts[end]
      if (blocked(piece) || blocked(piece.replace(/\d/g, ''))) return null
    }
  }
  return name
}
