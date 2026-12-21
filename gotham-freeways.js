import {trace} from './gotham-geography.js'

// Long strokes on the county plate. Spline radii and grades are in
// metres. Three through lanes each way remain open past every exit.
export function corridors(){
  const list=[]
  function road(key,name,level,control,spans,closed=0){
    list.push({key,name,level,kind:'highway',control:trace(control),spans,closed})
  }
  // Spans are delimited by two survey points along the centreline.
  // The mask marks a closed approach at the start (1), end (2) or both.
  road('west','Somerset Expressway',1,[
    142,924,115,889,101,860,99,823,104,777,116,727,100,681,88,640,88,608,79,559,
    79,525,92,497,106,450,117,408,125,373,128,329,125,294,143,246,156,202,
    165,151,166,134,173,114,175,95,169,54,159,17
  ],[],3)
  road('merchant','Merchants Bridge',2,[
    35,122,80,126,103,132,141,133,166,126,197,108,244,75,290,44,302,41,312,31,317,15
  ],[[195,109,290,44]],3)
  road('trigate','Trigate Expressway',3,[
    40,293,75,285,96,286,126,294,151,300,191,305,243,311,261,315,273,306,
    287,287,303,269,317,248,333,224,349,208,371,202,397,195,417,197,430,206,
    435,230,443,250,452,262,474,270,502,266,525,255,545,232,565,209,586,181,606,152,624,143
  ],[[143,298,245,311],[525,255,606,152]],3)
  road('aparo','Aparo Expressway',4,[
    274,316,265,318,269,343,274,366,274,388,274,412,266,423,244,437,
    225,456,224,480,231,502,244,531,256,549,273,570,287,591,303,613,
    316,639,323,668,329,694
  ],[[273,361,274,393]])
  road('brown','Brown Expressway',5,[
    47,613,78,618,109,619,154,618,192,618,213,616,231,608,247,610,265,622,
    281,623,303,613,320,623,346,645,374,664,393,666,413,657,432,640,439,607,
    449,596,474,588,500,579,521,562,530,563
  ],[[104,619,203,617]],1)
  road('eastern','Gotham Parkway',6,[
    474,270,499,282,507,304,501,329,497,351,495,377,486,400,477,417,
    468,446,468,473,474,487,487,500,498,525,509,542,524,561,535,582,531,607,
    519,628,501,651,479,664,452,668,435,663,418,662,397,666,378,686,363,695,329,694
  ],[[491,389,469,438],[484,499,504,539]])
  road('crosstown','Essen-Gordon Expressway',7,[
    286,284,311,285.4,342,292,375,297,409,293,442,290,470,285,492,274,513,258,534,249
  ],[])
  return list
}

// Each callout is a pair of measured anchors: point on carriageway and
// the surface junction the exit serves. A slip never teleports a driver.
// Opposite quays and staggered street pairs have separate ramp numbers.
export const interchanges=[
  ['west',99,686,86,735,'Brown Parkway'],
  ['west',97,473,76,454,'Gotham Power'],
  ['west',125,294,99,284,'Somerset'],
  ['west',164,141,175,119,'Goodwin Airport'],
  ['merchant',106,132,110,105,'Airport Terminal'],
  ['merchant',151,131,154,133,'Somerset Road'],
  ['merchant',291,45,297,43,'Bristol'],
  ['trigate',82,286,75,282,'Gotham Light'],
  ['trigate',263,314,259,316,'Arkham'],
  ['trigate',300,271,303,286,'Aparo Park'],
  ['trigate',339,218,355,201,'Cathedral'],
  ['trigate',386,198,395,202,'Botanical Gardens'],
  ['trigate',424,201,431,194,'Amusement Mile'],
  ['trigate',443,250,449,238,'Rogers Basin'],
  ['trigate',505,263,520,265,'Sheldon Park'],
  ['trigate',602,157,609,141,'Bristol Pike'],
  ['aparo',269,346,259,316,'Arkham Asylum'],
  ['aparo',273,401,287,407,'Robinson Park'],
  ['aparo',252,432,251,405,'Gotham Quay'],
  ['aparo',224,468,240,476,'West Park'],
  ['aparo',240,523,217,534,'Dixon Docks'],
  ['aparo',271,568,288,559,'Union Square'],
  ['aparo',306,619,285,639,'Chinatown'],
  ['aparo',324,673,335,664,'Tricorner'],
  ['brown',78,618,82,650,'West Line'],
  ['brown',219,613,225,626,'Dixon Docks'],
  ['brown',260,618,264,589,'The Bowery'],
  ['brown',334,635,341,629,'Times Square'],
  ['brown',385,665,397,645,'Diamond District'],
  ['brown',439,605,445,621,'South Wharf'],
  ['brown',492,582,501,566,'Port Adams'],
  ['eastern',505,315,487,312,'East River'],
  ['eastern',497,363,512,385,'Robbinsville'],
  ['eastern',468,468,451,483,'East Village'],
  ['eastern',512,546,495,546,'Miller Road'],
  ['eastern',527,615,512,596,'Harbor Market'],
  ['eastern',466,667,468,675,'Blackgate'],
  ['eastern',393,670,411,676,'Sullivan Island'],
  ['crosstown',320,288,324,259,'Gotham Heights'],
  ['crosstown',375,297,365,313,'University'],
  ['crosstown',428,291,427,264,'East End'],
  ['crosstown',469,286,470,310,'Burnley']
]

// Direct freeway transfers. A driver can also take the surface streets.
// Each junction carries all four right-hand turns across the two decks.
export const transfers=[
  ['west','merchant',166,126],['west','trigate',125,294],['west','brown',88,618],
  ['trigate','aparo',264,315],['trigate','crosstown',287,287],
  ['aparo','brown',303,613],['trigate','eastern',483,269],
  ['crosstown','eastern',492,274],['brown','eastern',524,561]
]
