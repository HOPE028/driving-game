import {trace} from './gotham-geography.js'

// Long strokes on the county plate. Spline radii and grades are in
// metres. Brown and Essen-Gordon finish with a two-by-two split.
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
// Optional departure and return profiles steer around close crossings.
export const interchanges=[
  ['west',99,686,86,735,'Brown Parkway'],
  ['west',97,473,76,454,'Gotham Power'],
  ['west',125,294,99,284,'Somerset'],
  ['west',164,141,175,119,'Goodwin Airport'],
  ['merchant',106,132,110,105,'Airport Terminal'],
  ['merchant',151,131,154,133,'Somerset Road'],
  ['merchant',291,45,297,43,'Bristol',[6704,14]],
  ['trigate',82,286,75,282,'Gotham Light'],
  ['trigate',263,314,259,316,'Arkham',null,[5973,29,-.31]],
  ['trigate',300,271,303,286,'Aparo Park'],
  ['trigate',339,218,355,201,'Cathedral'],
  ['trigate',386,198,395,202,'Botanical Gardens'],
  ['trigate',424,201,431,194,'Amusement Mile'],
  ['trigate',443,250,449,238,'Rogers Basin'],
  ['trigate',505,263,520,265,'Sheldon Park'],
  ['trigate',602,157,609,141,'Bristol Pike',[18283,14,-.42,0,64,14]],
  ['aparo',269,346,259,316,'Arkham Asylum',[175,59,-.32,0,47,10]],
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
  ['brown',334,635,341,629,'Times Square',[8031,34,.16]],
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
  ['crosstown',469,286,470,310,'Burnley',null,[5403,19,-.31]]
]

// Number, departing road and station, joining road and station.
// Signed stations are metres along the road, with a minus for travel
// against its survey. Keep the original exit numbers and their signs.
// Extra fields specify the crossing height (0 = continuous grade),
// curve control (negative for loops), taper length and lateral spread.
export const transfers=[
  // Somerset at Goodwin, Trigate Bridge and Brown Bridge.
  [43,'west',20474,'merchant',3671,0,.42,99,21],
  [44,'west',-21150,'merchant',-2995],
  [45,'merchant',2995,'west',-20474],
  [46,'west',16120,'trigate',2521],
  [47,'west',-16796,'trigate',-1845],
  [48,'trigate',1845,'west',-16120],
  [49,'trigate',-2521,'west',16796],
  [50,'west',7788,'brown',1378],
  [51,'west',-8464,'brown',-702],
  [52,'brown',702,'west',-7788],
  [53,'brown',-1378,'west',8464],
  // Arkham and the west end of Essen-Gordon.
  [54,'trigate',5362,'aparo',530],
  [55,'aparo',-555,'trigate',6118],
  [56,'trigate',6255,'crosstown',507],
  // Chinatown.
  [57,'aparo',8388,'brown',-6251],
  [58,'brown',6251,'aparo',9064],
  [59,'brown',-6927,'aparo',-8388],
  // East River, Burnley and Port Adams.
  [60,'trigate',13172,'eastern',531,0,.44,105,23],
  [61,'eastern',-531,'trigate',13903],
  [62,'crosstown',4945,'eastern',786,0,.43,108,22],
  [63,'eastern',-786,'crosstown',5621],
  [64,'brown',13363,'eastern',8617],
  [65,'eastern',7941,'brown',-13363],
  // Sullivan. Follow the river both ways without leaving the upper roads.
  [66,'brown',9040,'eastern',-12470,18],
  [67,'eastern',12765,'brown',-8770,27],
  [68,'eastern',-14050,'brown',9780,26],
  [69,'brown',-9780,'eastern',14200,9],
  // Goodwin Airport. The two acute approaches share a compact loop.
  [70,'merchant',-4197,'west',21616,18,0.4,75,19],
  [71,'west',20331,'merchant',-2852,35,0.4,85,28],
  [72,'west',-20801,'merchant',3327,0,-1.5,36,5],
  [73,'merchant',2777,'west',21846,26,0.4,130,23],
  [74,'merchant',-3902,'west',-20091,37,0.56,80,23],
  // Somerset at Trigate. Four loop ramps inside the existing outer turns.
  [75,'west',16497,'trigate',-2249,0,-1.21,28,5],
  [76,'west',-16427,'trigate',2179,0,-1.08,28,7],
  [77,'trigate',2274,'west',16402,0,-1.08,19,4],
  [78,'trigate',-2154,'west',-16527,0,-1.03,16,5],
  // Brown Bridge. Two loops and two high-speed flyovers above the wharf.
  [79,'west',8163,'brown',-1080,0,-1.08,23,4],
  [80,'west',-8688,'brown',1815,29,0.52,85,24],
  [81,'brown',225,'west',8868,26,0.28,75,24],
  [82,'brown',-985,'west',-8173,0,-1.03,26,6],
  // Arkham Island and the western fork by Aparo Park.
  [83,'trigate',-6300,'aparo',777,26,0.52,105,18],
  [84,'aparo',-722,'trigate',-5130,33,0.56,80,30],
  [85,'trigate',-7170,'crosstown',760,9,0.56,125,29],
  [86,'crosstown',-950,'trigate',-5745,9,0.24,130,19],
  [87,'crosstown',-1085,'trigate',7605,9,0.4,115,37],
  // Aparo at Brown. Cross above the grid, with a loop on the short arm.
  [88,'aparo',-9192,'brown',7049,0,0.52,80,20],
  [89,'aparo',8152,'brown',7259,41,0.64,140,20],
  [90,'aparo',-9377,'brown',-5984,33,0.32,115,33],
  [91,'brown',6733,'aparo',-8888,0,-1.08,65,11],
  [92,'brown',-7619,'aparo',9817,26,0.56,75,25],
  // Upper East Side and the stacked approaches to Robert Kane Bridge.
  [93,'trigate',-14060,'eastern',945,36,0.52,90,21],
  [94,'eastern',-290,'trigate',-13025,0,0.4,70,32],
  [95,'crosstown',-5765,'eastern',1625,36,0.6,120,23],
  [96,'eastern',-1150,'crosstown',-4728,18,0.52,95,20],
  // Port Adams. The short eastern arm of Brown continues onto East Broadway.
  [97,'brown',12993,'eastern',-7887,33,0.56,135,34],
  [98,'eastern',-9272,'brown',-12803,37,0.36,80,22],
  // Kane. Carry the eastbound lanes into Trigate and the return lanes into town.
  [99,'crosstown',5840,'trigate',15202,0,.44,106,21],
  [100,'trigate',-14389,'crosstown',-5450,0,0.36,80,31],
  // Tricorner. Keep the through route above the final turn to the local streets.
  [101,'aparo',10265,'eastern',-14890,0,0.52,85,21],
  [102,'eastern',14975,'aparo',-10110,0,0.36,80,36]
]

// Opposite carriageways. Each paired exit keeps the district number
// with a B suffix. The named cross street and metre mark are shared by
// its off and on ramps. Each profile specifies motorway station, flat
// street approach, bend, crest height, taper length and lateral spread.
export const returnAccess=[
  [1,'Brown Parkway',4420,[4388,29,0.31,18,103,20],[5236,19,-0.31,27,74]],
  [2,'County Road',2817,[11029,19,0,0,78,18],[11877,19]],
  [3,'New Trigate Road',1559,[15972,74,0,18],[16976,39,0,18]],
  [4,'Goodwin Road',3123,[21007,24,0.31,0,74],[20237,19,-0.16,0,87,17]],
  [5,'Somerset Road',1439,[1166,19,0.31,0,114,25],[2092,24,0.16,0,78,18]],
  [6,'Airport East',210,[3660,24,0.16,0,71,24],[2656,14,-0.16,0,114,25]],
  [7,'Merchant Road',175,[7875,24,0.31],[6949,19,-0.16,0,103,20]],
  [8,'Powerhouse Lane',3455,[417,14,0,0,103,20],[1343,14,0.31,0,74]],
  [9,'Arkham Avenue',796,[6089,19,0.16,0,71,24],[5241,24]],
  [10,'Garden Avenue',2317,[7399,17,0.31],[6434,17,0.31]],
  [11,'Gardens West 4 Ave',376,[9011,17,0.16],[9781,17,-0.16]],
  [12,'North Promenade',243,[10998,349,-0.31],[10033,19,0,0,78,18]],
  [13,'Cathedral 1 St',336,[10184,449,-0.16,0,87,17],[11578,29,0.31,0,114,25]],
  [14,'Cathedral 6 Ave',790,[11746,17],[12672,24,-0.16,0,103,20]],
  [15,'Rogers Yacht Basin',2598,[14756,24,0,0,71,24],[13752,19,0,0,71,24]],
  [16,'Bristol Pike',8445,[16933,19,-0.16,35,71,24],[18327,29,-0.42,26,71,24]],
  [17,'Asylum Road',779,[1608,24,-0.31,18],[214,24,0.31,27]],
  [18,'Upper Quay 2 St',849,[2034,14,0.31,0,74],[2921,224,0.31,0,87,17]],
  [19,'Upper Quay 4 St',548,[3301,29,-0.16,0,114,25],[2414,59,-0.42,18]],
  [20,'West River Drive',3472,[4357,19,0.16,0,87,17],[5205,19,0,0,114,25]],
  [21,'Docks 6 St',686,[6431,19],[5583,24,0.31,0,103,20]],
  [22,'Union 9 St',247,[7045,19,0.16,0,103,20],[7893,17,0,0,74]],
  [23,'Town Hall',995,[9520,69,0,0,78,18],[8672,34,-0.31]],
  [24,'Financial 7 St',394,[9183,19,0.16,18],[10148,24,0.31,0,125,22]],
  [25,'Brown Parkway',927,[1585,19,0.31],[191,19,0,0,87,17]],
  [26,'Foundry Street',401,[5042,17,0.42,26],[3921,124,-0.16,0,78,18]],
  [27,'Chinatown 1 St',615,[4971,17,-0.16,0,87,17],[5741,17,0.31,0,114,25]],
  [28,'South Street 1 St',280,[7367,19,-0.16],[8215,19,-0.31,0,103,20]],
  [29,'Customs 1 Ave',62,[8860,19,0,26,132,23],[10151,79,0.26,0,132,23]],
  [30,'Exchange 4 St',680,[11379,14,0.31,0,78,18],[10453,14,-0.16]],
  [31,'East Broadway',1882,[12125,24,0.4,0,125,22],[12860,17,-0.4,0,71,24]],
  [32,'East End 5 St',794,[1920,19,-0.16,0,74],[1267,19,0,0,87,17]],
  [33,'Carmine Drive',899,[2938,24,-0.16,0,114,25],[3786,19,0.31,0,78,18]],
  [34,'Sprang Avenue',3708,[6136,74,0.31,0,87,17],[5288,19,0.31,0,114,25]],
  [35,'Port Avenue',2289,[8410,34,0,0,71,24],[7133,19,0,0,71,24]],
  [36,'Port Adams Way',3573,[9885,34,0.31,0,103,20],[8959,49,-0.31,0,71,24]],
  [37,'Port Avenue',6322,[11349,17,-0.16,0,78,18],[12197,19,0.31]],
  [38,'Sullivan Bridge',48,[12630,74,0.33],[13595,49,0.16]],
  [39,'Aparo Quay',3802,[863,29,0.31],[1867,44,0.16,0,87,17]],
  [40,'Botanical Drive',338,[2727,24,0.31,0,114,25],[1333,324,0.16,0,78,18]],
  [41,'Sprang Street',127,[2966,19,0.16,0,87,17],[4360,49,-0.16,0,114,25]],
  [42,'Aparo Quay',6964,[5163,99,0.16],[3769,34,0.16,0,103,20]]
]
