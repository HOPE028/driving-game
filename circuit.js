import { monacoScenery } from './monaco-scenery.js';
import { inTunnel } from './monaco.js';
import { movingGravel } from './stage-gravel.js';
import { stageBatches } from './stage-road.js';
import { stageLandscape } from './stage-landscape.js';
import { eifelScenery } from './eifel-scenery.js';
import { driftScenery } from './drift-scenery.js';
import { layoutFor } from './layout.js';
import { plantCircuit } from './vegetation.js';
import { landmarks } from './landmarks.js';
import { sunDirection } from './effects.js';
import {
  Batch, packOwnedScenery, randomSequence, groundTexture, groundRelief, paintDetail, rubberTexture,
  wallTexture, fenceTexture, treesTexture, graphics, canopyShadow,
} from './scenery.js';
import { createShadowGround } from './shadow-ground.js';
import { bindWeather } from './wet-weather.js';
import { raceLamps } from './road-lamps.js';
import { mapLighting } from './night-lighting.js';
import { streetLights } from './street-lights.js';
import { circuitCover } from './circuit-cover.js';
import { cullScenery } from './scenery-culling.js';

const sides = [-1,1];
// Baked light on the toe, rising face, crown and outer face of each kerb.
const kerbLight = [.75, .97, 1.1, .62];
const sponsors = ['velocity','kaze','tsukuba','tire','circuit'];

// Track-local x goes right, local z goes toward the rear, +y points up.
function point(p,x,y,z=0) {
  return [p.x + x*p.nx - z*p.nz, (p.baseY??0)+y, p.z + x*p.nz + z*p.nx];
}

function frame(x,z,angle=0) {
  return {x,z,nx:Math.cos(angle),nz:Math.sin(angle)};
}

// Paddock, gate and landmark sites are level. Cast relative to the
// site's ground altitude, not the height of the object above sea level.
function projectShadow(sun,ground=0) {
  return ([x,y,z])=>{
    const distance=Math.max(0,y-ground)/sun.y;
    return [x-sun.x*distance,ground+.006,z-sun.z*distance];
  };
}

function paintBatches(track,map) {
  const {id}=track;
  const {regions,map:signAtlas} = graphics(id,!!map);
  const overlay = {polygonOffset:true, polygonOffsetFactor:-1, polygonOffsetUnits:-2};
  const alpha = {transparent:true,depthWrite:false};
  return {
    regions,track,map,occluders:[],lamps:[],
    road:new Batch('Asphalt',groundTexture('road',id)),
    grass:id==='monaco'?null:new Batch('Infield',groundTexture('grass',id),{onBeforeCompile:groundRelief}),
    grit:id==='monaco'?null:new Batch('Gravel traps',groundTexture('gravel',id),{...overlay,onBeforeCompile:groundRelief}),
    rubber:new Batch('Rubber deposits',rubberTexture(),{...alpha,...overlay}),
    metal:new Batch('Armco',wallTexture()),
    fence:new Batch('Catch fencing',fenceTexture(),alpha),
    trees:map?null:new Batch('Tree line',treesTexture(id),{alphaTest:.35}),
    shade:map&&id!=='monaco'?null:new Batch('Canopy shadows',canopyShadow(),{...alpha,...overlay}),
    props:new Batch('Static buildings and furniture'),
    signs:new Batch('Circuit signage',signAtlas),
    paint:new Batch('Grid and edge markings',null,{...overlay,...paintDetail()}),
    shadows:new Batch('Static shadows',null,{...alpha,...overlay,opacity:.36}),
    sun:sunDirection(id),
  };
}

function panel(b,key,p,x,y,z,width,height,angle=0,brightness=1) {
  const u=Math.cos(angle)*width*.5, v=Math.sin(angle)*width*.5;
  b.signs.quad(point(p,x-u,y-height/2,z-v),point(p,x+u,y-height/2,z+v),
    point(p,x+u,y+height/2,z+v),point(p,x-u,y+height/2,z-v),
    0xffffff,b.regions[key],brightness);
}

// Facing shades approximate a warm sun to the left of the start straight.
function block(b,p,x,y,z,w,h,d,color,cast=false) {
  const a=point(p,x-w/2,y-h/2,z+d/2), c=point(p,x+w/2,y-h/2,z-d/2);
  // Keep just the large opaque volumes for rival visibility. The batched
  // scenery also contains thin posts, open stands and transparent fences.
  if(w>=3&&h>=2&&d>=3){
    b.occluders.push({x:(a[0]+c[0])/2,y:a[1]+h/2,z:(a[2]+c[2])/2,
      nx:p.nx,nz:p.nz,w:w/2,h:h/2,d:d/2});
  }
  const u=point(p,x+w/2,y-h/2,z+d/2), v=point(p,x-w/2,y-h/2,z-d/2);
  const high=([x,y,z])=>[x,y+h,z];
  const A=high(a), C=high(c), U=high(u), V=high(v);
  const across=.75*p.nx+.55*p.nz, along=.55*p.nx-.75*p.nz;
  const side=n=>.49+Math.max(0,n)*.75;
  b.props.quad(a,u,U,A,color,undefined,side(-along));
  b.props.quad(c,v,V,C,color,undefined,side(along));
  b.props.quad(u,c,C,U,color,undefined,side(-across));
  b.props.quad(v,a,A,V,color,undefined,side(across));
  b.props.quad(A,U,C,V,color,undefined,1.12);
  if(y-h/2>.04)b.props.quad(a,u,c,v,color,undefined,.28);
  if(cast) {
    // The roof and the two sun-facing sides tile the silhouette without
    // blending the translucent shadow over itself, even at low sun.
    const shadow=projectShadow(b.sun,p.baseY);
    const face=(...corners)=>b.shadows.quad(...corners.map(shadow),0x0b1623);
    face(A,U,C,V);
    if(across>0)face(v,a,A,V);else face(u,c,C,U);
    if(along>0)face(c,v,V,C);else face(a,u,U,A);
  }
}

function mark(b,x,z,w,d,color=0xe8e5d8) {
  b.paint.quad([x-w/2,.003,z-d/2],[x+w/2,.003,z-d/2],
    [x+w/2,.003,z+d/2],[x-w/2,.003,z+d/2],color);
}

// The road stops partway under the kerb. Close the exposed ends down to
// the infield, including the small gap below the flat drainage strip.
function kerbEnd(b,p,side) {
  const {shoulder, drainEnd}=b.track.verge;
  const inner=side*(p.halfWidth+shoulder), outer=side*(p.halfWidth+drainEnd);
  b.paint.quad(point(p,inner,0),point(p,outer,0),point(p,outer,-.032),point(p,inner,-.032),0x53514e);
}

function surface(b) {
  const {id,length,sample,centerline,kerbStrip,gravel,verge}=b.track;
  const city=id==='monaco';
  const hills=centerline[0].baseY!==undefined, drift=id==='drift';
  if(!hills){
    const xs=centerline.map(p=>p.x),zs=centerline.map(p=>p.z);
    const l=Math.min(...xs)-850,r=Math.max(...xs)+850;
    const f=Math.min(...zs)-850,h=Math.max(...zs)+850;
    // A single kilometre-scale triangle can lose enough depth precision to
    // cover the road and timing line on software WebGL. Keep one draw call.
    const tile=96;
    for(let x=l;x<r;x+=tile)for(let z=h;z>f;z-=tile){
      b.grass.quad([x,-.032,z],[x+tile,-.032,z],[x+tile,-.032,z-tile],[x,-.032,z-tile],
        0xffffff,[0,0,tile/12,tile/12]);
    }
  }
  const N=centerline.length, repeats=Math.round(length/15), deposits=Math.round(length/54);
  // Follow the inside of bends with a continuous dark racing line.
  const rubberLine=s=>id!=='tsukuba' ?
    2.9*Math.tanh(Math.sin(sample(s-25).yaw-sample(s+25).yaw)*2.2) :
    2.6*Math.exp(-(((s-287)/40)**2))-2.6*Math.exp(-(((s-627)/33)**2))
    +2.6*Math.exp(-(((s-839)/34)**2))-2.5*Math.exp(-(((s-987)/41)**2))
    +2.6*Math.exp(-(((s-1196)/36)**2))+1.6*Math.exp(-(((s-1860)/75)**2));
  for(let i=0;i<N;i++) {
    const a=centerline[i], c=centerline[(i+1)%N];
    const s=a.s, next=c.s||length;
    const start=a.halfWidth+verge.shoulder, end=c.halfWidth+verge.shoulder;
    // Curved grades twist across the width of the road. Shorter diagonals
    // keep the painted line, tires and shadows on the asphalt.
    const spans=hills ? 4 : 1;
    const tunnel=city&&inTunnel(s);
    const light=tunnel?.29+.09*Math.cos(s*.88):1;
    for(let col=0;col<spans;col++){
      const l=col/spans,r=(col+1)/spans;
      b.road.quad(point(a,start*(2*l-1),0),point(a,start*(2*r-1),0),
        point(c,end*(2*r-1),0),point(c,end*(2*l-1),0),
        tunnel?0xffebe1:0xffffff,[l,s*repeats/length,r,next*repeats/length],light);
    }
    if(!drift){
      const j=rubberLine(s), k=rubberLine(c.s);
      b.rubber.quad(point(a,j-3,.001),point(a,j+3,.001),point(c,k+3,.001),point(c,k-3,.001),
        0xffffff,[0,s*deposits/length,1,next*deposits/length]);
    }

    for(const side of sides) {
      const strip=(batch,l,r,h,l2,r2,h2,color,uv,light=1)=>{
        batch.quad(point(a,side*l,h),point(c,side*r,h),point(c,side*r2,h2),point(a,side*l2,h2),color,uv,light);
      };
      const w=a.halfWidth, t=c.halfWidth;
      const d=side<0?a.left:a.right, f=side<0?c.left:c.right;
      if(city)strip(b.road,w+.49,t+.49,-.012,d+.22,f+.22,-.012,
        0xbebcc0,[s/15,.3,next/15,.47],light);
      // Painted edge, external kerbs and the green drainage strip.
      strip(b.paint,w-.15,t-.15,.002,w+.01,t+.01,.002,0xe5e5df);
      const raised=kerbStrip(i,side);
      if (raised) {
        const lift=(row,p)=>p.baseY?row.map(([x,y,z])=>[x,p.baseY+y,z]):row;
        const start=lift(raised.start,a), end=lift(raised.end,c);
        const color=i%2?0xeeebdf:drift?0xff522b:0xdd303c;
        // Keep the same diagonal as the wheel contact triangles in layout.js.
        for(let j=0;j<start.length-1;j++) {
          b.paint.quad(start[j],end[j],end[j+1],start[j+1],color,undefined,kerbLight[j]);
        }
        const drain=city?0xc44e4d:drift?0x293341:id==='eifel'?0x747873:id==='bahrain'?0x907554:id==='monza'?0x19804b:0x278775;
        const outside=w+verge.drainEnd, far=t+verge.drainEnd;
        strip(b.paint,w+verge.kerbEnd,t+verge.kerbEnd,0,outside,far,0,drain);
        strip(b.paint,outside,far,0,outside,far,-.032,drain,undefined,.5);
        if(!kerbStrip((i+N-1)%N,side))kerbEnd(b,a,side);
        if(!kerbStrip((i+1)%N,side))kerbEnd(b,c,side);
        if(id==='bahrain'){
          // Alternating coloured borders identify the desert circuit.
          strip(b.paint,w+1.61,t+1.61,-.009,w+2.1,t+2.1,-.009,0xd3b074);
        }
      }
      const trap=gravel(s,side);
      if (trap) {
        strip(b.grit,w+verge.gravelStart,t+verge.gravelStart,-.01,d,f,-.01,0xffffff,[s/7,0,next/7,2]);
      }
      const material=b.track.barrierMaterial(i,side);
      const wall=material==='concrete';
      const fence=city ? !tunnel && (side<0 ? s<265||s>2950||s>1070&&s<1380
        : s<235||s>2080||s>738&&s<1040) : wall || (id==='eifel' && (s>6350&&s<6940 || s>7950&&s<9070)) || (id!=='tsukuba' ?
        (s<440 || s>length-240 || trap || (id==='monza' && side<0))
        : (s>194&&s<356&&side<0) || (s>772&&s<892)
        || (s>1140&&s<1274&&side<0) || (s>1580&&s<1975&&side<0));
      if (b.map && material!=='padding') {
        b.map.rail(b,{a,c,d,f,side,strip,wall,fence,i,tunnel,point,block});
      } else if (wall) {
        strip(b.props,d,f,-.05,d,f,1.12,tunnel?0x76695d:side<0?0xaaa9a0:0xdddcd5);
        strip(b.props,d,f,1.12,d+.44,f+.44,1.12,0xf0eee5);
        strip(b.props,d+.44,f+.44,1.12,d+.44,f+.44,-.04,0x868784);
        strip(b.props,d-.01,f-.01,.07,d-.01,f-.01,.2,0x41474e);
      } else if(material==='padding') {
        // Padded wall modules. Keep the inner face on the collision plane.
        const bright=Math.floor(s/8)%2;
        strip(b.props,d,f,0,d,f,.88,bright?0xe6e3d7:0x285875);
        strip(b.props,d,f,.88,d+.67,f+.67,.88,bright?0xfcf5df:0x457194);
        strip(b.props,d-.012,f-.012,.12,d-.012,f-.012,.16,bright?0xc0bdb3:0x1d4259);
        const seam=side*d;
        b.props.quad(point(a,seam,.02),point(a,seam-side*.025,.02,-.043),
          point(a,seam-side*.025,.88,-.043),point(a,seam,.88),0x3d454b);
      } else {
        strip(b.metal,d,f,.03,d,f,.9,0xffffff,[i/2,0,(i+1)/2,1],.72-.22*side*(-a.nx-.7*a.nz));
        strip(b.props,d,f,.9,d+.27,f+.27,.9,0xcacccc);
      }
      if(fence) {
        strip(b.fence,d+.18,f+.18,wall?1.13:.9,d+.18,f+.18,3.44,0xffffff,[i,0,i+1,1]);
        strip(b.fence,d+.18,f+.18,3.44,d-.36,f-.36,3.98,0xffffff,[i,0,i+1,.36]);
      }
      if(b.map&&material==='padding'&&fence&&i%2===0)block(b,a,side*(d+.19),2.17,0,.12,2.58,.12,0x697685);
      if(!b.map&&i%2===0) {
        // Crossed thin sheets stay visible from either side and save nearly
        // ten thousand triangles versus individual square posts.
        const height=fence?3.47:.92;
        const across=d+.17, shade=fence?0x5b646b:0x727679;
        for (const slope of sides) {
          const x=side*across;
          b.props.quad(point(a,x-.046,-.05,-.047*slope),point(a,x+.046,-.05,.047*slope),
            point(a,x+.046,height,.047*slope),point(a,x-.046,height,-.047*slope),shade);
        }
        if(fence) {
          b.props.quad(point(a,side*across,3.42,-.046),point(a,side*across,3.42,.046),
            point(a,side*(across-.55),3.997,.046),point(a,side*(across-.55),3.997,-.046),shade);
        } else if(i%8===(side<0 ? 0 : 4)) {
          // Rail reflectors on every fourth post. The opposite rail is
          // offset by two posts, giving a passing reference every 8 m.
          const inner=side*(d+.035),outer=side*(d+.265);
          for(const [lo,hi,color] of [[.9,1.08,0xe6e5dc],[1.08,1.31,0xff7414],[1.31,1.39,0xe6e5dc]]) {
            b.props.quad(point(a,inner,lo),point(a,outer,lo,.11),
              point(a,outer,hi,.11),point(a,inner,hi),color);
          }
          b.props.quad(point(a,inner,.9),point(a,inner,.9,-.1),
            point(a,inner,1.39,-.1),point(a,inner,1.39),0x93969b);
        }
      }
      // Resolve the cast onto the local grade at each end of the wall.
      // Keep a small contact strip on the side facing away from the road.
      const sun=b.sun, height=wall?1.12:material==='padding'?.88:.9;
      const shade=p=>Math.max(.12,side*height*(p.nx*sun.x+p.nz*sun.z)/
        (sun.y-(p.grade??0)*(p.nz*sun.x-p.nx*sun.z)));
      strip(b.shadows,d,f,.004,d-shade(a),f-shade(c),.004,0x152025);
    }
  }

  if(drift)return;
  for(let i=0;i<2;i++) for(let j=0;j<38;j++) {
    mark(b,(j-18.5)*.39,(i-.5)*.39,.392,.392,(i+j)%2?0xf4f3ee:0x222328);
  }
  for(const z of [-.47,.47])mark(b,0,z,14.8,.1);
  for(let i=-9;i<=5;i++) {
    const x=i%2 ? -3.42:3.42, z=i*8+2.8;
    mark(b,x,z,2.7,.106);
    for(const k of sides)mark(b,x+k*1.295,z+.54,.11,1.05);
    mark(b,x,z+.46,.92,.07,0xeac44a);
  }
  for(let i=-25;i<(city?88:140);i+=6)mark(b,5.93,-i,.13,3.3);
  for (const [turn,sign,first] of b.track.braking) {
    for(let dist=first;dist>=50;dist-=50) {
      const p=sample(turn-dist);
      const x=sign*((sign===1?p.right:p.left)-.8);
      if(city) {
        // Hang the boards above the catch fence on the narrow streets.
        block(b,p,x+sign*1.2,2.62,0,.1,5.24,.11,0x394654);
        block(b,p,x,4.55,0,2.53,.94,.09,0x293745);
        panel(b,String(dist),p,x-.5*sign,4.55,.06,1.41,.91);
        continue;
      }
      block(b,p,x,1.18,0,.105,2.38,.1,0x626465);
      block(b,p,x,2.12,0,2.15,1.42,.11,0x535960,id!=='eifel');
      panel(b,String(dist),p,x,2.12,.07,2.11,1.39);
    }
  }
}

function boards(b,start,end,side,keys,base=.26,height=.75,width=5) {
  const {sample}=b.track;
  const P = p=>side*(side<0?p.left-.09:p.right-.09);
  for(let i=0,s=start;s<end;i++,s+=width) {
    const a=sample(s), c=sample(s+width-.085);
    const [l,r]=side<0?[a,c]:[c,a];
    b.signs.quad(point(l,P(l),base),point(r,P(r),base),point(r,P(r),base+height),
      point(l,P(l),base+height),0xffffff,b.regions[keys[i%keys.length]],side<0 ? .72 : 1);
    if(base>.9) {
      const x=P(a);
      b.props.quad(point(a,x,.6,-.12),point(a,x,.6,-.22),
        point(a,x,base+.2,-.22),point(a,x,base+.2,-.12),0x4c5255);
    }
  }
}

function sponsorsAndSafety(b) {
  for(const side of sides) {
    for(let j=0;j<6;j++) {
      const key=sponsors[(j+(side>0?1:0))%sponsors.length];
      boards(b,j*30-36,j*30-10,side,[key],.22,.84,5);
    }
  }
  if(b.track.id!=='tsukuba'){
    for(const [i,[s,sign]] of b.track.corners.entries()){
      const row=sponsors[i%sponsors.length];
      boards(b,s-17,s+20,sign,[row],.14,.73,5.4);
      for(let j=-13;j<=13;j+=6)boards(b,s+j,s+j+2,sign,['turn'+(sign===1?1:0)],.96,1.32,3.1);
    }
    for(let s=240;s<b.track.length-120;s+=196){
      const p=b.track.sample(s);
      const sign=(s%392)>196?-1:1;
      if(!b.track.corners.some(([mid])=>Math.abs(mid-s)<70))
        boards(b,p.s-19,p.s+19,sign,[sponsors[Math.floor(s/196)%5]],.13,.75,5.2);
    }
    return;
  }
  for(const [s,side] of b.track.corners) {
    for(let i=-18;i<=27;i+=6.3) {
      boards(b,s+i,s+i+2,side,['turn'+(side===1?1:0)],.96,1.38,3.15);
    }
    boards(b,s-25,s+29,side,['kaze','velocity'],.11,.79,4.8);
  }
  for(const [s,side] of [[313,-1],[378,-1],[521,-1],[673,1],[1033,-1],[1126,1],[1269,-1],[1522,1],[1689,-1],[1957,-1]]) {
    boards(b,s-20,s+17,side,sponsors,.12,.78,4.5);
  }
}

function bridge(b) {
  const park=b.track.id==='monza',desert=b.track.id==='bahrain';
  const p=b.track.sample(b.track.gantry);
  const steel=0x636975, trim=0xd9dcde;
  block(b,p,-.8,7.6,0,22,2.58,1.12,0x202636,true);
  panel(b,'bridge',p,-.8,7.6,.575,21.95,2.55);
  panel(b,'bridge',p,-.8,7.6,-.575,21.95,2.55,Math.PI);
  block(b,p,-.8,9,0,22.2,.14,1.28,steel);
  block(b,p,-.8,6.26,0,22.2,.12,1.28,trim);
  if(park){
    // Italian tricolour fascia and an open observation gallery above the gantry.
    for(const [i,color] of [0x12864f,0xf8f7eb,0xc92034].entries())
      block(b,p,-.8+(i-1)*7.4,6.18,0,7.4,.27,1.34,color);
    block(b,p,-.8,9.12,0,22.4,.22,2.18,trim,true);
    for(const h of [9.58,10.18])block(b,p,-.8,h,.99,22.4,.061,.06,steel);
    for(let i=0;i<16;i++)block(b,p,-12+i*1.49,9.69,.99,.075,1.07,.08,steel);
  }
  if(b.track.id==='eifel'){
    for(const [i,tint] of [0x17181a,0xe12024,0xffcb24].entries())
      block(b,p,-.8,6.26-i*.11,.58,22.1,.11,.14,tint);
  }
  if(desert){
    for(const y of [6.18,9.1])block(b,p,-.8,y,.58,22.24,.11,.18,0xffb463);
  }
  block(b,p,0,5.62,.4,4.28,1.24,.57,0x171920,true);
  panel(b,'signal',p,0,5.61,.7,4.18,1.16);
  for(const x of [-11.49,9.87]) {
    for(const z of [-.46,.46]) {
      block(b,p,x,3.15,z,.39,6.3,.35,steel,true);
    }
    for(let i=0;i<6;i++) block(b,p,x,i+.38,0,.32,.17,.94,trim);
  }
}

function grandstand(b,p,startZ,count,covered) {
  if(b.crowd){
    const [x,baseY,z]=point(p,0,0,startZ-(count-1)*7);
    const sail=b.track.id==='bahrain'&&count===10;
    return b.crowd.stand({...p,x,baseY,z},-1,14.25,count*14,11,covered&&!sail);
  }
  // Roofed steel stand on the outside of the straight. The seating is a
  // sloped textured surface with separate stair aisles and steel outriggers.
  const pale=0xc3c8ce, dark=0x364052;
  for(let i=0;i<count;i++) {
    const z=startZ-i*14;
    block(b,p,-20,1.12,z,11,2.3,14,0x8b8d8e);
    block(b,p,-25,4.21,z,.32,5.25,14,dark);
    b.props.quad(point(p,-14.4,2.27,z+7),point(p,-14.4,2.27,z-7),
      point(p,-25,6.88,z-7),point(p,-25,6.88,z+7),dark);
    const [u,v,U,V]=b.regions.crowd;
    for(let j=0;j<10;j++) {
      const x=-14.79-j*1.05, y=2.53+j*.46;
      b.signs.quad(point(p,x,y,z+6.5),point(p,x,y,z-6.5),
        point(p,x,y+.77,z-6.5),point(p,x,y+.77,z+6.5),0xffffff,
        [u,v+j*(V-v)/10,U,v+(j+1)*(V-v)/10],covered ? .68 : 1);
      block(b,p,-14.9-j*1.05,2.39+j*.46,z+7,1.09,.45,.87,pale);
    }
    block(b,p,-14.12,2.41,z,.11,.55,14,dark);
    block(b,p,-14.12,3.06,z,.07,.07,14,pale);
    for(let j=0;j<5;j++)block(b,p,-14.12,2.8,z-5.6+2.8*j,.055,.61,.06,pale);
    if(covered&&b.track.id==='bahrain'&&count===10){
      // Twin white masts under the stretched fabric roof.
      block(b,p,-26.4,5.69,z+7,.27,11.44,.27,0xf6eee2);
      block(b,p,-12.3,5.52,z+7,.27,11.15,.27,0xf6eee2);
      block(b,p,-26.4,11.34,z,.25,.25,14,0xe6dbd3);
      block(b,p,-12.3,10.96,z,.23,.28,14,0xf3e7e1);
      continue;
    }
    if(covered) {
      block(b,p,-19.35,10.38,z,14.25,.47,14,dark,true);
      block(b,p,-19.25,10.76,z,14.5,.32,14,0xd4d7d8);
      block(b,p,-12.05,10.32,z,.3,1.25,14,0x24283c);
      if(b.track.id==='monza'){
        for(const [k,color] of [0x137049,0xfcf7e9,0xdd2636].entries())
          block(b,p,-11.88,9.54,z+4.67-k*4.67,.31,.33,4.67,color);
        block(b,p,-24.35,12.19,z+6.88,.29,3.42,.27,pale);
        b.props.quad(point(p,-24.38,14,z+7),point(p,-24.36,13.83,z+7),
          point(p,-12,10.79,z+7),point(p,-12,10.95,z+7),pale);
      }
      panel(b,i%2?'velocity':'tsukuba',p,-11.883,10.32,z,7.95,1.18,-Math.PI/2);
      block(b,p,-24.4,5,z+6.88,.35,10,.33,pale);
      block(b,p,-16.62,5,z+6.88,.21,10,.21,pale);
      block(b,p,-19.23,9.93,z+6.88,14.28,.31,.29,0x555c69);
      for(const x of [-16.62,-24.4])for(const dir of sides) {
        b.props.quad(point(p,x,8.12,z+7),point(p,x,8.53,z+7),
          point(p,x+dir*2,10,z+7),point(p,x+dir*2.5,10,z+7),pale);
      }
    }
  }
}

function pit(b) {
  if(b.map)return b.map.pit(b,{point,block,panel,mark});
  const park=b.track.id==='monza',desert=b.track.id==='bahrain';
  const p=b.track.sample(0), red=park?0x137049:desert?0xce9142:0xc92535, dark=0x1a2531, steel=0x92979e, white=0xe6e4de;
  b.road.quad([9.35,-.005,47],[37,-.005,47],[37,-.005,-158],[9.35,-.005,-158],
    0xe3e1df,[0,0,1,10]);
  mark(b,13.25,-60,.11,187,0xebce50);
  mark(b,15.25,-60,.11,187);
  for(let i=0;i<23;i++) {
    const z=35-i*7.5;
    const color=i%5===1?0x656e7f:0x1e2739;
    block(b,p,26.42,3.32,z,13,6.7,7.5,white);
    block(b,p,19.73,1.81,z,.43,3.48,6.95,dark);
    block(b,p,19.39,1.75,z,.28,3.17,6.58,color);
    block(b,p,19.3,2.96,z,.6,.08,5,white);
    block(b,p,19.35,3.75,z,2,.39,7.5,red);
    block(b,p,19.4,4.2,z,1.9,.55,7.5,0xbfc4c2);
    block(b,p,19.86,5.46,z,.24,1.96,7.5,dark);
    panel(b,'glass',p,19.72,5.43,z,7.45,1.79,Math.PI/2);
    block(b,p,25.5,6.74,z,14.3,.36,7.5,white);
    block(b,p,18.29,7.41,z,.27,1.34,7.5,dark);
    panel(b,sponsors[Math.floor(i/3)%5],p,18.14,7.41,z,7.32,1.29,Math.PI/2);
    if(park){
      // Cantilevered glass hospitality suites, roof fins and tubular rail.
      block(b,p,22,8.18,z,10.4,.34,7.5,white,true);
      block(b,p,22,9.61,z,9.5,2.57,7.5,dark);
      panel(b,'glass',p,17.21,9.64,z,7.48,2.33,Math.PI/2);
      block(b,p,21.65,11.1,z,12.1,.38,7.5,white,true);
      block(b,p,16,11.45,z,.24,.37,7.5,0xb22131);
      block(b,p,17.09,9.56,z+3.68,.3,2.32,.14,steel);
      if(i%3===0){
        block(b,p,20.1,12.23,z,.09,2.48,.09,steel);
        panel(b,'flag',p,21.46,12.95,z+.52,2.9,1.42,.36);
      }
    }else if(desert){
      // Sandstone columns and gold sunshades leave a view of the round tower.
      block(b,p,18.09,4.26,z+3.59,.66,8.56,.33,0xe2c79f);
      block(b,p,22,8.47,z,13.65,.36,7.5,0xf8ede1,true);
      for(let j=0;j<3;j++)block(b,p,15.18,8.5+j*.26,z,.16,.13,7.5,0xffc46d);
      if(i%3===2){
        block(b,p,21,10.77,z,.13,4.42,.13,steel);
        panel(b,'flag',p,22.4,12.26,z+.52,3.2,1.6,.36);
      }
    }else if(i%2===1) {
      block(b,p,19.01,9.65,z,.062,5.51,.062,steel);
      panel(b,i%4===1?'flag':'kaze',p,20.3,11.46,z+.72,3,1.7,.51);
    }
    if(i%3===2) block(b,p,25.6,7.68,z,3,1.65,4.01,steel);
    // High-visibility pit box separators.
    mark(b,17.16,z+3.75,3.54,.12);
  }
  if(park||desert||b.track.id==='eifel')return;
  // Glass race control tower at the entry to the pit garages.
  const z=-57;
  block(b,p,25,10.3,z,11,7.5,16,0xebebe5);
  for(let i=0;i<3;i++) {
    const y=8.08+i*2.55, xx=17.8-i*.57;
    block(b,p,24,y,z,2*(24-xx),.52,17.7,white);
    block(b,p,24,y+1.22,z,2*(23.8-xx),2.06,17.27,dark);
    panel(b,'glass',p,xx+.18,y+1.23,z,17,1.86,Math.PI/2);
    panel(b,'glass',p,24,y+1.23,z+8.65,2*(23.8-xx),1.86);
  }
  block(b,p,24,15.65,z,16,.57,18.3,white);
  block(b,p,24,16.88,z,15.5,1.93,17.9,dark);
  panel(b,'circuit',p,24,16.86,z+8.97,15.44,1.86);
  panel(b,'tsukuba',p,16.23,16.86,z,17.78,1.85,Math.PI/2);
  block(b,p,24,17.98,z,16,.33,18.3,red);
  block(b,p,25,20.85,z,.17,6.1,.17,steel);
  for(let i=0;i<3;i++) block(b,p,25,22.7-i*.64,z,2.92,.083,.09,steel);
}

function tireBridge(b) {
  // Broad circular arch over the right-hander, after the first hairpin.
  const p=b.track.sample(895), r=16;
  const shadow=projectShadow(b.sun,p.baseY);
  const arc=(theta,r,z)=>point(p,r*Math.cos(theta),-.16+Math.sin(theta)*r*.535,z);
  for(let i=0;i<40;i++) {
    const a=i*Math.PI/40, c=a+Math.PI/40;
    for(const side of sides) {
      const z=side*1.25;
      b.props.quad(arc(a,r,z),arc(c,r,z),arc(c,r+2.8,z),arc(a,r+2.8,z),0x242528);
      b.props.quad(arc(a,r+.69,z*1.01),arc(c,r+.69,z*1.01),arc(c,r+2.29,z*1.01),arc(a,r+2.29,z*1.01),0xebae27);
    }
    b.props.quad(arc(a,r+2.8,1.25),arc(c,r+2.8,1.25),arc(c,r+2.8,-1.25),arc(a,r+2.8,-1.25),i%2?0x242529:0x38393e);
    b.props.quad(arc(a,r,1.25),arc(c,r,1.25),arc(c,r,-1.25),arc(a,r,-1.25),0x14151a);
    b.shadows.quad(shadow(arc(a,r+2.8,1.25)),shadow(arc(c,r+2.8,1.25)),shadow(arc(c,r+2.8,-1.25)),shadow(arc(a,r+2.8,-1.25)),0x112133);
  }
  panel(b,'tire',p,0,8.58,1.33,11,2.08);
  panel(b,'tire',p,0,8.58,-1.33,11,2.08,Math.PI);
}

function lamp(b,p,x,z) {
  b.lamps.push({position:point(p,x,14.9,z+.16)});
  const shade=0x767d83;
  block(b,p,x,7.52,z,.17,15.05,.17,shade,true);
  block(b,p,x,14.9,z,2.6,1.09,.31,0x353c43);
  for(let i=0;i<4;i++) for(let j=0;j<2;j++) {
    block(b,p,x+.618*(i-1.5),14.64+j*.52,z+.14,.56,.42,.16,0xc7d0cf);
  }
}

function trees(b,exclude) {
  const desert=b.track.id==='bahrain';
  const angle=Math.atan2(-b.sun.z,-b.sun.x), reach=Math.hypot(b.sun.x,b.sun.z)/b.sun.y;
  const random=randomSequence(156);
  plantCircuit(b.track,randomSequence(540),exclude,(x,z,h,species,low,gap)=>{
    if(b.plant)return b.plant([x,-.06,z],species,h,low?.86:undefined,low,gap);
    const u=species*.25, narrow=species===0||(species===1&&b.track.id==='tsukuba');
    const r=h*(low ? .91 : desert ? .49 : narrow ? .36 : .54);
    const p=frame(x,z,random()*Math.PI), light=(low ? .52 : .72)+random()*.43;
    const uv=[u+.005,low ? .19 : .005,u+.245,.992];
    const tint=low?0xdde6bb:random()<.3?0xffefce:0xffffff;
    b.trees.quad(point(p,-r,-.06),point(p,r,-.06),point(p,r,h),point(p,-r,h),tint,uv,light);
    b.trees.quad(point(p,0,-.06,-r),point(p,0,-.06,r),point(p,0,h,r),point(p,0,h,-r),tint,uv,light*.91);
    // The background canopy hides its own forest floor. Spend the shadow
    // budget at the edge of the woods, where it falls across the verge.
    if(gap>32||(!desert&&low))return;
    // Palms have a clear trunk below the crown. Leave that gap in the
    // dappled patch, particularly at Bahrain's low sun angle.
    const t=frame(x,z,angle), near=desert?h*reach*.32:-h*.18, far=h*(reach+.18);
    b.shade.quad(point(t,near,.006,-r),point(t,far,.006,-r),
      point(t,far,.006,r),point(t,near,.006,r));
    if(gap<18&&!low)b.shade.quad(point(t,-h*.3,-.025,-r*.73),point(t,h*.48,-.025,-r*.73),
      point(t,h*.48,-.025,r*.73),point(t,-h*.3,-.025,r*.73));
  });
}

function surroundings(b) {
  const {id,length,sample,locate,corners}=b.track;
  // The pit complex is dense and compact. Give it its own bounding
  // sphere so rear-facing and distant views can skip it in one test.
  b.paddock=new Batch('Pit complex');
  const grid={...b,props:b.paddock};
  bridge(grid);
  pit(grid);
  grandstand(grid,sample(0),27,10,true);
  if(id==='eifel')return eifelScenery(b,{point,block,panel,randomSequence});
  const {occupied,reserve}=landmarks(b,{id,length,sample,locate,point,frame,block,mark,panel,
    shadow:projectShadow(b.sun),boards,sides,randomSequence,corners});
  if(id==='tsukuba'){
    for(const [s,offset] of [[835,13],[1826,18]]) {
      const p=sample(s);
      p.x-=offset*p.nx;
      p.z-=offset*p.nz;
      grandstand(b,p,14,4,false);
    }
    tireBridge(b);
  } else {
    for(const s of [221,length-151]){
      const p=sample(s);
      if(Math.abs(p.yaw)>.015&&Math.abs(p.yaw-2*Math.PI)>.015&&Math.abs(p.yaw+2*Math.PI)>.015)continue;
      const offset=Math.max(p.left,sample(s-32).left,sample(s+32).left)-10;
      p.x-=offset*p.nx;p.z-=offset*p.nz;
      if(!occupied(p.x-20,p.z)){
        grandstand(b,p,21,4,id==='bahrain');
        reserve(frame(p.x-20,p.z),16,56);
      }
    }
  }
  for(let i=0;i<5;i++) {
    lamp(grid,sample(0),-12.98,16-i*35);
    lamp(grid,sample(0),13.1,26-i*35);
  }
  if(id==='tsukuba')for(let s=180;s<1980;s+=87) {
    const p=sample(s);
    const [x,,z]=point(p,-p.left-3.4,0);
    if(occupied(x,z))continue;
    reserve(frame(x,z),2,2);
    lamp(b,p,-p.left-3.4,0);
  }
  if(b.map)b.sites={occupied,reserve,plant:()=>trees(b,occupied)};
  else trees(b,occupied);
}

export function createCircuit(scene,id='tsukuba',variant=null) {
  const firstObject=scene.children.length;
  const track=layoutFor(id);
  const map=variant;
  const helpers={point,frame,block,panel,boards,mark,bridge,randomSequence,sun:sunDirection(id)};
  const batches=track.surface ? stageBatches(track,helpers,map) : paintBatches(track,map);
  let streets=map?.begin?.(scene,batches,helpers);
  if(track.surface)stageLandscape(batches,helpers);
  else{
    surface(batches);
    if(id==='monaco')streets=monacoScenery(scene,batches,helpers,map);
    else if(id==='drift')driftScenery(batches,{point,block,panel,grandstand,randomSequence});
    else {
      sponsorsAndSafety(batches);
      surroundings(batches);
    }
  }
  streets?.finish?.();
  if(map&&id!=='monaco'){
    // The two depth maps supersede the projected silhouettes and decals.
    batches.shadows.mat.dispose();
    batches.shadows=null;
  }
  const shadowGround=createShadowGround(batches);
  // Apply the same receiver heights to the baked decals once at load time.
  // Static sites include runoff below the road and banks beside the course.
  for(const batch of [batches.shadows,batches.shade]){
    if(!batch)continue;
    const p=batch.pos;
    const flat=track.centerline[0].baseY===undefined;
    for(let i=0;i<p.length;i+=3){
      const y=shadowGround.height(p[i],p[i+2],p[i+1])+.006;
      // A broad tree patch can cross asphalt between two grass endpoints.
      p[i+1]=flat?Math.max(p[i+1],y):y;
    }
  }
  const meshes={},unused=[];
  for(const [key,batch] of Object.entries(batches)) {
    if(batch instanceof Batch){
      const tile=map?map.tileSize(key):id==='monaco'?210:440;
      const mesh=batch.finish(scene,!!map||id==='eifel'||id==='monaco'||!!track.surface,tile);
      if(mesh)meshes[key]=mesh;
      else unused.push(batch.mat);
    }
  }
  const weather=bindWeather(scene,meshes,track.surface,!!map);
  streets?.prepare?.(meshes,weather.reflected,shadowGround);
  // Shadow and reflection clones share these geometries, so we can release
  // any replaced attributes immediately. The lighter harbour map reuses
  // its quay geometry with a separate mirror material that reads RGB.
  for(const [key,mesh] of Object.entries(meshes)){
    packOwnedScenery(mesh,!!map || key!=='quay');
  }
  const cover=streets?.selectTrees&&circuitCover(scene,meshes);
  const removeCulling=cullScenery(scene,Object.values(meshes),cover?(frustum,camera,helpers)=>{
    helpers.hiddenCrown=cover(camera,frustum);
    helpers.hiddenBox=helpers.hiddenCrown?.box;
    streets.selectTrees(frustum,camera,helpers);
  }:null);
  const lamps=batches.lamps?.length?streetLights(scene,weather.reflected,batches.lamps,null,id!=='monaco'):null;
  const updateRivals=raceLamps(meshes);
  const lighting=mapLighting(meshes,scene.children.slice(firstObject),lamps);
  lighting.updateRivals=updateRivals;
  const gravelBed=track.surface||id==='bahrain' ? movingGravel(scene,track,batches.detail,shadowGround,lighting) : null;
  return {...track,...weather,lighting,mapDetail:map?'max':'performance',streets,gravelBed,occluders:batches.occluders,shadowGround,sunDirection:batches.sun,dispose(){
    removeCulling();
    streets?.dispose();
    gravelBed?.dispose();
    lamps?.dispose();
    weather.dispose();
    for(const mat of unused){
      mat.map?.dispose();
      mat.dispose();
    }
    for(const mesh of Object.values(meshes)){
      mesh.removeFromParent();
      mesh.traverse(tile=>tile.geometry.dispose());
      mesh.material.map?.dispose();
      mesh.material.dispose();
    }
  }};
}
