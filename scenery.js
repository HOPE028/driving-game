import * as THREE from 'three';

// All scenery is static. Geometry with the same material is collected in a
// single indexed mesh, with sun and ambient occlusion baked into vertex colors.
export class Batch {
  constructor(name, map=null, options={}) {
    this.name = name;
    this.pos = [];
    this.col = [];
    this.uv = [];
    this.idx = [];
    this.mat = new THREE.MeshBasicMaterial({
      vertexColors:true, side:THREE.DoubleSide, map, ...options,
    });
    this.mat.forceSinglePass = true;
  }

  quad(a,b,c,d, tint=0xffffff, uv=[0,0,1,1], intensity=1) {
    const i = this.pos.length/3;
    const [u,v,U,V] = uv;
    this.pos.push(...a,...b,...c,...d);
    this.uv.push(u,v,U,v,U,V,u,V);
    shade.setHex(tint).multiplyScalar(intensity);
    for(let k=0;k<4;k++) this.col.push(shade.r,shade.g,shade.b);
    this.idx.push(i,i+1,i+2,i,i+2,i+3);
  }

  finish(scene) {
    if (!this.idx.length) return;
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position',new THREE.Float32BufferAttribute(this.pos,3));
    geometry.setAttribute('color',new THREE.Float32BufferAttribute(this.col,3));
    geometry.setAttribute('uv',new THREE.Float32BufferAttribute(this.uv,2));
    geometry.setIndex(this.idx);
    geometry.computeBoundingSphere();
    const mesh = new THREE.Mesh(geometry,this.mat);
    mesh.name = this.name;
    mesh.matrixAutoUpdate = false;
    scene.add(mesh);
    return mesh;
  }
}

const shade = new THREE.Color();

export function randomSequence(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

function canvas(w,h) {
  const e = document.createElement('canvas');
  e.width=w; e.height=h;
  return e.getContext('2d');
}

export function texture(ctx, samples=4) {
  const t = new THREE.CanvasTexture(ctx.canvas);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = samples;
  return t;
}

// This tile spans about 15 m of track. The outer 3% stays beyond the
// white line even on the widest straight. Stagger the two drains so the
// covers pass the left and right windows at alternate times.
function roadDetails(ctx, random) {
  ctx.save();
  ctx.scale(ctx.canvas.width/1024,ctx.canvas.height/1024);
  for(const [x,y] of [[3,177],[993,689]]) {
    ctx.fillStyle='#25282a';
    ctx.fillRect(x,y,28,134);
    ctx.fillStyle='#9f9c91';
    ctx.fillRect(x+1,y+1,26,132);
    ctx.fillStyle='#575a58';
    ctx.fillRect(x+2,y+13,24,108);
    ctx.fillStyle='#232529';
    ctx.fillRect(x+4,y+15,20,104);
    for(let i=0;i<13;i++) {
      ctx.fillStyle='#777d7a';
      ctx.fillRect(x+4,y+18+8*i,20,3);
      ctx.fillStyle='#b5b4a9';
      ctx.fillRect(x+4,y+18+8*i,20,1);
    }
  }
  // Sealed joins and small repairs. Leave breaks across the racing line.
  for(const [x,y,w] of [[32,350,256],[288,352,127],[649,744,343]]) {
    ctx.beginPath();
    ctx.moveTo(x,y);
    for(let i=3;i<=w;i+=3)ctx.lineTo(x+i,y+random()*3+Math.sin(i*.033)*2);
    ctx.lineWidth=8;
    ctx.strokeStyle='#221f231e';
    ctx.stroke();
    ctx.lineWidth=2.4;
    ctx.strokeStyle='#13131a81';
    ctx.stroke();
  }
  // Rubber fragments tend to collect at the edges of the asphalt.
  for(let i=0;i<60;i++) {
    const edge=58+random()**2*120;
    const x=i%2?edge:1024-edge,y=17+990*random();
    ctx.fillStyle='#1d191d92';
    for(let j=0;j<10;j++) {
      ctx.fillRect(x+random()*12,y+random()*16,1+random()*2,1+random()*3);
    }
  }
  ctx.restore();
}

// Seamless, multi-scale noise. Low frequency variation survives the mip
// chain and provides scale away from the car, coarse aggregate near it.
export function groundTexture(kind) {
  const asphalt = kind==='road';
  const grass = kind==='grass';
  const N = asphalt ? 1024 : 512;
  const ctx = canvas(N,N);
  const random = randomSequence(8001);
  const pixels = ctx.createImageData(N,N);
  const out = pixels.data;
  const noise = new Float32Array(N*N);
  for (let n=8; n<N; n*=4) {
    const tile = Float32Array.from({length:n*n}, () => random()-.5);
    const scale = grass ? 24 : asphalt ? (n===8?11:18) : 14;
    for(let y=0; y<N; y++) {
      const py = y*n/N, iy = py|0, dy = py-iy, iy1 = (iy+1)%n;
      for(let x=0; x<N; x++) {
        const px = x*n/N, ix=px|0, dx = px-ix, ix1 = (ix+1)%n;
        const a = tile[iy*n+ix]*(1-dx)+tile[iy*n+ix1]*dx;
        const b = tile[iy1*n+ix]*(1-dx)+tile[iy1*n+ix1]*dx;
        noise[y*N+x] += scale*(a*(1-dy)+b*dy);
      }
    }
  }
  const rgb = asphalt ? [82,82,84] : grass ? [104,132,73] : [173,153,124];
  const grain = asphalt ? 40 : grass ? 55 : 77;
  for(let i=0; i<noise.length; i++) {
    const v = noise[i] + (random()+random()-1)*grain;
    out[i*4]=rgb[0]+v;
    out[i*4+1]=rgb[1]+v;
    out[i*4+2]=rgb[2]+v*(grass ? .6 : 1);
    out[i*4+3]=255;
  }
  ctx.putImageData(pixels,0,0);
  if (asphalt) {
    roadDetails(ctx,random);
    for(let i=0;i<4200;i++) {
      const x=random()*N, y=random()*N, w=.4+random()*1.6;
      ctx.fillStyle=random()<.6?'#10111637':'#f8f7ed25';
      ctx.fillRect(x,y,w,w*1.4);
    }
    // Light directional abrasion and old tarmac patch seams.
    for(let i=0;i<190;i++) {
      const x=random()*N, y=random()*N, d=30+random()*390;
      ctx.fillStyle=i%3?'#1d192409':'#e9ddd407';
      for(const oy of [0,-N]) ctx.fillRect(x,y+oy,.7+random()*2,d);
    }
    for(const seam of [68,721]) {
      ctx.beginPath();
      ctx.moveTo(seam,0);
      for(let y=4;y<=N;y+=4) ctx.lineTo(seam+random()*2,y);
      ctx.lineWidth=1.7;
      ctx.strokeStyle='#2f2c2b7f';
      ctx.stroke();
    }
    for(let i=0;i<33;i++) {
      let x=random()*N, y=random()*N;
      ctx.beginPath();ctx.moveTo(x,y);
      for(let j=0;j<2+random()*12;j++) {
        x+=random()*6-2;
        y+=random()*7-2;
        ctx.lineTo(x,y);
      }
      ctx.lineWidth=1+random();
      ctx.strokeStyle='#18191b46';
      ctx.stroke();
    }
  } else if (grass) {
    ctx.fillStyle = '#d7daa41b';
    for(let i=0;i<13000;i++) ctx.fillRect(random()*N,random()*N,1,2+random()*4);
    ctx.fillStyle = '#2d401013';
    ctx.fillRect(0,0,256,512);
  }
  return texture(ctx,asphalt?8:4);
}

// Rubber deposits are spread around a variable racing line, not aligned to
// the road centre. Draw pairs of tyre streaks with tread gaps and fading ends.
export function rubberTexture() {
  const ctx = canvas(512,1024), random = randomSequence(501);
  const gradient = ctx.createLinearGradient(0,0,512,0);
  for (const [f,a] of [[0,0],[.3,.085],[.7,.085],[1,0]]) gradient.addColorStop(f,'rgba(20,17,19,'+a+')');
  ctx.fillStyle=gradient;
  ctx.fillRect(0,0,512,1024);
  for(let i=0;i<80;i++) {
    const x=90+random()*200, y=random()*1024, d=85+random()*750;
    const offset=(random()-.5)*75;
    const w=9+random()*12;
    for (const dx of [0,123]) {
      for (const yy of [y,y-1024]) {
        const g=ctx.createLinearGradient(0,yy,0,yy+d);
        g.addColorStop(0,'#17141a00');
        g.addColorStop(.18,'#17141a0c');
        g.addColorStop(.72,'#17141a1c');
        g.addColorStop(1,'#17141a00');
        ctx.strokeStyle=g;
        for(let j=0;j<4;j++) {
          ctx.beginPath();
          const u=x+dx+j*w*.24;
          ctx.moveTo(u,yy);
          ctx.quadraticCurveTo(u+offset*.15,yy+d*.5,u+offset,yy+d);
          ctx.lineWidth=w*.21;
          ctx.stroke();
        }
      }
    }
  }
  return texture(ctx);
}

export function wallTexture() {
  const ctx=canvas(512,128);
  const g=ctx.createLinearGradient(0,0,0,128);
  for (let i=0;i<3;i++) {
    for (const [y,c] of [[0,'#80858b'],[.09,'#e1e2de'],[.42,'#b5b9b8'],[.7,'#8d9193'],[.9,'#626668'],[1,'#535757']]) {
      g.addColorStop((y+i)/3,c);
    }
  }
  ctx.fillStyle=g;
  ctx.fillRect(0,0,512,128);
  for(let i=0;i<3;i++) for(const x of [5,254,506]) {
    ctx.fillStyle='#393b4188';
    ctx.fillRect(x-1,12+43*i,5,5);
    ctx.fillStyle='#c7cdca';
    ctx.fillRect(x,11+43*i,3,3);
  }
  ctx.fillStyle='#282925aa'; ctx.fillRect(0,0,1,128);
  return texture(ctx);
}

export function fenceTexture() {
  const ctx=canvas(256,256);
  ctx.strokeStyle='#4b5255';
  ctx.lineWidth=1.15;
  ctx.beginPath();
  for(let i=-256;i<=512;i+=16) {
    ctx.moveTo(i,0);ctx.lineTo(i-256,256);
    ctx.moveTo(i,0);ctx.lineTo(i+256,256);
  }
  ctx.stroke();
  ctx.fillStyle='#5b6268';
  ctx.fillRect(0,0,256,3);
  ctx.fillRect(0,251,256,5);
  return texture(ctx,2);
}

export function treesTexture() {
  // Two species at four different growth stages share a single alpha atlas.
  const ctx = canvas(2048,512), random = randomSequence(764);
  for(let t=0;t<4;t++) {
    let center = 256 + 512*t;
    const conifer = t<2;
    const colors = conifer
      ? ['#233424','#2a4231','#3d5938','#496843','#667b4c','#71874d','#7a9050']
      : ['#2c3e2b','#304c32','#475c30','#4e6b38','#648040','#86a347','#95ad5e'];
    ctx.fillStyle='#433b30';
    ctx.beginPath();
    ctx.moveTo(center-9,512);
    ctx.lineTo(center+9,512);
    ctx.lineTo(center+1,64);
    ctx.closePath();
    ctx.fill();
    const clumps = [];
    const layers = conifer ? 16 : 11;
    for(let i=0;i<layers;i++) {
      const f=i/(layers-1), y=(conifer?400:351)-f*(conifer?360:275);
      const r=(conifer? (1-f)*170+10 : 175*Math.sin(.4+f*2.35));
      for(let b=0;b<=8;b++) {
        const x=center+r*(b/4-1)+(random()-.5)*39;
        const cy=y+(random()-.5)*49;
        const size = conifer ? 14+random()*16 : 27+random()*21;
        ctx.lineWidth = 2+random()*5;
        ctx.strokeStyle='#4a4133';
        ctx.beginPath();ctx.moveTo(center,y+39);ctx.lineTo(x,cy);ctx.stroke();
        clumps.push({x,y:cy,size,k:f+random()*.55});
      }
    }
    for(const {x,y,size,k} of clumps) {
      for(let i=0;i<172;i++) {
        const a=random()*Math.PI*2, r=Math.sqrt(random());
        const dx=Math.cos(a)*r, dy=Math.sin(a)*r;
        const c = Math.max(0,Math.min(6,(k*2-dy*1.3-dx*.7+random()*2-1)|0));
        ctx.fillStyle=colors[c];
        const w = 1+random()*size*.26;
        ctx.fillRect(x+dx*size,y+dy*size,w,w*.74);
      }
    }
  }
  return texture(ctx,1);
}

export function canopyShadow() {
  const ctx=canvas(128,128);
  const fill=ctx.createRadialGradient(64,64,0,64,64,64);
  fill.addColorStop(0,'#101b2baa');
  fill.addColorStop(.62,'#17211f82');
  fill.addColorStop(.85,'#17211f3b');
  fill.addColorStop(1,'#17211f00');
  ctx.fillStyle=fill;
  ctx.fillRect(0,0,128,128);
  return texture(ctx,1);
}

// One atlas for legible wayfinding at speed, the start bridge, sponsor
// panels and spectator seating. All markings are drawn locally.
export function graphics() {
  const N=2048, ctx=canvas(N,N);
  const regions={};
  const navy='#131927', white='#f7f6ed', red='#f13037';
  function tile(key,x,y,w,h,color,draw) {
    ctx.save();
    ctx.translate(x,y);
    ctx.fillStyle=color;
    ctx.fillRect(0,0,w,h);
    ctx.beginPath();ctx.rect(0,0,w,h);ctx.clip();
    draw(w,h);
    regions[key]=[(x+3)/N,1-(y+h-3)/N,(x+w-3)/N,1-(y+3)/N];
    ctx.restore();
  }
  function type(str,x,y,width,height,color,italic=true) {
    ctx.save();
    ctx.fillStyle=color;
    ctx.textBaseline='middle';
    ctx.textAlign='center';
    ctx.font=(italic?'italic ':'')+'900 100px Arial, sans-serif';
    ctx.translate(x,y);
    ctx.scale(width/ctx.measureText(str).width,height/75);
    ctx.fillText(str,0,3);
    ctx.restore();
  }
  function stripes(x,y,w,n,color) {
    ctx.save();
    ctx.transform(1,0,-.37,1,x,y);
    ctx.fillStyle=color;
    for(let i=0;i<n;i++)ctx.fillRect(i*w*.63,0,w*.47,w);
    ctx.restore();
  }
  tile('bridge',0,0,2048,256,navy,(w,h)=>{
    ctx.fillStyle=red;
    ctx.fillRect(0,h-17,w,17);
    ctx.fillRect(0,0,w,10);
    stripes(83,53,137,2,red);
    type('VELOCITY',545,127,606,137,white);
    type('TSUKUBA',1335,103,735,92,white);
    type('C  I  R  C  U  I  T    /    2  0  0  0',1329,184,718,32,white,false);
    for(let y=0;y<5;y++)for(let x=0;x<6;x++) {
      ctx.fillStyle=(x+y)%2===1?'#ebece9':'#2c3647';
      ctx.fillRect(1860+x*47-13*y,9+y*46,47,46);
    }
  });
  tile('velocity',0,256,1024,192,navy,()=>{
    stripes(110,39,115,2,red);
    type('VELOCITY',585,100,678,118,white);
  });
  tile('kaze',1024,256,1024,192,red,()=>{
    type('KAZE',395,96,648,129,white);
    stripes(782,39,111,3,white);
  });
  tile('circuit',0,448,1024,192,white,()=>{
    ctx.fillStyle=red;
    ctx.beginPath();ctx.arc(94,96,55,0,2*Math.PI);ctx.fill();
    type('筑波サーキット',581,97,740,98,navy,false);
  });
  tile('tsukuba',1024,448,1024,192,white,()=>{
    type('TSUKUBA',519,98,860,115,navy);
    ctx.fillStyle=red;ctx.fillRect(0,175,1024,17);
  });
  tile('tire',0,640,1024,192,'#ffc72b',()=>{
    stripes(109,44,103,2,navy);
    type('KANTO',568,100,695,120,navy);
  });
  tile('garage',1024,640,1024,192,'#1c2942',()=>{
    type('PIT',171,93,212,100,white,false);
    type('パドック',649,93,586,87,white,false);
  });
  for(const [i,num] of ['50','100','150','200'].entries()) {
    tile(num,i*320,832,320,208,navy,(w,h)=>{
      ctx.fillStyle=white;
      ctx.fillRect(10,10,w-20,h-20);
      type(num,w/2,h/2,w*.77,h*.58,navy,false);
    });
  }
  for(let j=0;j<2;j++) {
    tile('turn'+j,1280+384*j,832,384,208,'#f7efcc',()=>{
      ctx.fillStyle=red;
      for(let i=0;i<2;i++) {
        const X=192*i;
        const x=t=>X+(j?192-t:t);
        ctx.beginPath();ctx.moveTo(x(0),0);ctx.lineTo(x(93),0);
        ctx.lineTo(x(184),104);ctx.lineTo(x(93),208);
        ctx.lineTo(x(0),208);ctx.lineTo(x(91),104);
        ctx.fill();
      }
    });
  }
  tile('flag',0,1040,384,256,white,()=>{
    ctx.fillStyle=red;
    ctx.beginPath();ctx.arc(192,128,75,0,2*Math.PI);ctx.fill();
  });
  tile('signal',384,1040,1024,256,'#151721',()=>{
    for(let i=0;i<5;i++) {
      const x=114+i*199;
      ctx.fillStyle='#353d48';ctx.fillRect(x-90,13,180,230);
      for(let j=0;j<2;j++) {
        ctx.fillStyle='#000';ctx.beginPath();ctx.arc(x,63+j*122,61,0,2*Math.PI);ctx.fill();
        ctx.fillStyle=j?'#27ff84':'#812d2f';ctx.beginPath();ctx.arc(x,71+j*120,47,0,2*Math.PI);ctx.fill();
      }
    }
  });
  tile('number',1408,1040,640,256,red,()=>{
    type('2000',320,132,545,170,white);
  });
  tile('crowd',0,1296,2048,448,'#343c4e',(w,h)=>{
    const random=randomSequence(1114);
    const wardrobe=['#ecf1eb','#c2cbc4','#556785','#213966','#302f2f','#374b55','#ffc03a','#c93831','#505160','#28303c'];
    for(let i=0;i<10;i++) {
      const y=i*45;
      ctx.fillStyle=i%2?'#282e3a':'#2c3240';ctx.fillRect(0,y,w,45);
      ctx.fillStyle='#525c6f';ctx.fillRect(0,y+37,w,4);
      for(let j=0;j<60;j++) {
        const x=j*34+(i%2)*12;
        ctx.fillStyle='#617aa1';ctx.fillRect(x-14,y+9,28,21);
        if(random()>.83)continue;
        ctx.fillStyle=wardrobe[(random()*wardrobe.length)|0];
        ctx.beginPath();ctx.ellipse(x,y+22,12,17,0,0,Math.PI*2);ctx.fill();
        ctx.fillStyle=random()>.5?'#dbb38f':'#b08875';
        ctx.beginPath();ctx.arc(x,y+3,8,0,Math.PI*2);ctx.fill();
        ctx.fillStyle=random()>.74?'#dddbde':'#29272c';
        ctx.fillRect(x-9,y-6,18,7);
      }
    }
    ctx.fillStyle='#10162948';ctx.fillRect(0,0,w,h);
  });
  tile('glass',0,1744,2048,304,navy,(w,h)=>{
    const g=ctx.createLinearGradient(0,0,0,h);
    g.addColorStop(0,'#2b4158');
    g.addColorStop(.4,'#7093ac');
    g.addColorStop(.79,'#334351');
    g.addColorStop(1,'#28313c');
    ctx.fillStyle=g;ctx.fillRect(0,0,w,h);
    for(let i=0;i<14;i++) {
      ctx.fillStyle=i%2?'#b8d2ef18':'#1116241e';ctx.fillRect(i*w/14,0,w/14,h);
      ctx.fillStyle='#1d2631';ctx.fillRect(i*w/14,0,7,h);
      ctx.fillStyle='#87929e';ctx.fillRect(i*w/14-3,0,3,h);
    }
    ctx.fillStyle='#161f2b';ctx.fillRect(0,82,w,8);
  });
  return {regions, map:texture(ctx,4)};
}
