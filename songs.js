// Every song is CC0 1.0. Sources and edits are listed in CREDITS.md.
// Covers are drawn from these shapes in a 100 unit square, so no album
// artwork is bundled. The tint fills the player.
const ring = (x, y, r) => `M${x-r} ${y}a${r} ${r} 0 1 0 ${2*r} 0a${r} ${r} 0 1 0 ${-2*r} 0z`
const petals = [0, 1, 2, 3, 4, 5].map(i => ring(50 + 23*Math.cos(i*Math.PI/3), 50 + 23*Math.sin(i*Math.PI/3), 15)).join('')

export const songs = [
  {id:'roller-fever',title:'Roller Fever',artist:'Loyalty Freak Music',seconds:146,tint:'#7a1f52',colors:['#f2437f','#6a22b8'],art:[
    [ring(50,50,42)+ring(50,50,33),'#ffd23f'],[ring(50,50,25)+ring(50,50,16),'#fff'],[ring(50,50,8),'#ffd23f']]},
  {id:'cliff-road-chill',title:'Cliff Road Chill',artist:'Komiku',seconds:88,tint:'#1c5a6b',colors:['#f0907a','#ffd9a0'],art:[
    [ring(66,38,16),'#fff6df'],['M0 62h100v38H0z','#1f7a8c'],['M0 36l22 6 14 16 10 18 22 24H0z','#16324f'],['M0 68c16-2 26 10 28 32h-9C18 84 10 77 0 78z','#ffe3a6']]},
  {id:'after-party',title:'After Party',artist:'Loyalty Freak Music',seconds:177,tint:'#43207a',colors:['#5a2596','#1a1446'],art:[
    ['M38 64L4 100h24zM50 70L40 100h20zM62 64L72 100h24z','#ff5fa8'],['M49 0h2v18h-2z','#c9d4ff'],[ring(50,44,27),'#d5deff'],
    ['M25 34h50v2H25zM23 43h54v2H23zM25 52h50v2H25zM40 18h2v52h-2zM58 18h2v52h-2z','#5a2596']]},
  {id:'punk-rock-circuit',title:'Punk Rock Circuit',artist:'Komiku',seconds:154,tint:'#8a2420',colors:['#e0332c','#f4d22d'],art:[
    ['M0 0h100v100H0z','#f4d22d'],['M0 76h12v12H0zM24 76h12v12H24zM48 76h12v12H48zM72 76h12v12H72zM96 76h4v12h-4zM12 88h12v12H12zM36 88h12v12H36zM60 88h12v12H60zM84 88h12v12H84z','#16161a'],['M60 4L24 54h21l-9 38 42-52H55z','#e0332c']]},
  {id:'im-on-fire',title:'I’M ON FIRE',artist:'Loyalty Freak Music',seconds:185,tint:'#6e1717',colors:['#b3261e','#2a0a12'],art:[
    ['M50 8c6 18 30 28 30 54a30 30 0 0 1-60 0c0-14 9-20 13-30 4 6 6 8 8 12 6-10 9-20 9-36z','#ff6a1f'],['M50 48c4 10 15 14 15 27a15 15 0 0 1-30 0c0-11 11-15 15-27z','#ffd23f']]},
  {id:'happy-sadie',title:'Happy Sadie',artist:'Loyalty Freak Music',seconds:147,tint:'#1c6652',colors:['#2f9e7e','#9be7c4'],art:[
    [petals.replaceAll('z','z '),'#fff'],[ring(50,50,17),'#ffc93c'],[ring(44,46,2.4)+ring(56,46,2.4)+'M41 53a9.5 9.5 0 0 0 18 0z','#7a4a00']]},
  {id:'mega-metal',title:'MEGA METAL',artist:'Loyalty Freak Music',seconds:188,tint:'#3a4454',colors:['#6c7686','#d4dae3'],art:[
    ['M0 70L14 30l10 26L40 8l12 44L66 18l10 36 12-24 12 40v30H0z','#14161c'],['M0 84l20-22 14 16 18-26 16 24 14-14 18 22v16H0z','#e0332c']]},
  {id:'monarch-of-the-street',title:'Monarch of the street',artist:'Loyalty Freak Music',seconds:224,tint:'#2c3186',colors:['#3f45b5','#171a4a'],art:[
    ['M20 62l-6-34 20 16 16-26 16 26 20-16-6 34zM20 67h60v7H20z','#ffc93c'],['M46 81h8v7h-8zM46 92h8v8h-8z','#fff']]}
].map(song=>({...song,file:'./music/'+song.id+'.mp3'}))
