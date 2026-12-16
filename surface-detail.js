// Bake tiles once per circuit. Height derivatives and strokes wrap at the edges.
// fieldSize is a power of two for wrapping. fieldSpan and heights are in metres.
export const fieldSize = 1024;
export const fieldSpan = 9;
export const heightSpan = .12;
export const roadSize = 1536;

// Periodic value noise. Interpolate the rows independently so a higher tile
// resolution doesn't require another set of random numbers for every texel.
function layer(values, size, count, gain, random) {
  const grid = new Float32Array(count*count);
  for(let i=0;i<grid.length;i++) grid[i]=(random()-.5)*gain;
  const cells=new Uint16Array(size), weights=new Float32Array(size);
  const line=new Float32Array(count+1);
  for(let x=0;x<size;x++){
    const u=x*count/size;
    cells[x]=Math.floor(u);
    const t=u-cells[x];
    weights[x]=t*t*(3-2*t);
  }
  for(let y=0;y<size;y++) {
    const a=cells[y]*count, b=(cells[y]+1)%count*count, t=weights[y];
    for(let i=0;i<count;i++)line[i]=grid[a+i]*(1-t)+grid[b+i]*t;
    line[count]=line[0];
    for(let x=0;x<size;x++) {
      const i=cells[x];
      values[y*size+x]+=line[i]+(line[i+1]-line[i])*weights[x];
    }
  }
}

export function asphaltPixels(out, rgb, random) {
  const N=roadSize, noise=new Float32Array(N*N);
  for(const [count,gain] of [[8,13],[36,18],[132,19],[384,19]]) {
    layer(noise,N,count,gain,random);
  }
  const edge=new Float32Array(N);
  for(let x=0;x<N;x++){
    const u=2*x/N-1;
    // Cooler polished centre, exposed stone towards the shoulder.
    edge[x]=u*u*(10+Math.sin(u*64)+Math.sin(u*99)*1.5)-6*Math.pow(u,16);
  }
  for(let i=0;i<noise.length;i++){
    const shoulder=edge[i%N];
    // Split the seeded sample into grain and aggregate coverage.
    const bits=random()*16777216|0;
    let v=noise[i]+((bits&255)+((bits>>8)&255)-255)*.2+shoulder-2;
    if((bits>>16)<6) {
      v+=32+random()*39;
      if(i+N<noise.length)noise[i+N]-=23;
    }
    out[i*4]=rgb[0]+v+shoulder*.55;
    out[i*4+1]=rgb[1]+v;
    out[i*4+2]=rgb[2]+v-shoulder*.55;
    out[i*4+3]=255;
  }
}

// Grass grows in little fans. Lay a dark root and a few thin, differently
// angled blades over the underlying hummocks, fading to sunlit tips.
function blades(out, random) {
  const N=fieldSize, mask=N-1;
  for(let i=0;i<33000;i++){
    const x=random()*N|0, y=random()*N|0, lean=random()*1.2-.6;
    const root=4*(y*N+x);
    const r=out[root]+(random()<.09?19:0), g=out[root+1], b=out[root+2];
    for(let j=0;j<4;j++){
      const dx=lean+random()*1.4-.7, len=4+random()*7;
      const start=x+random()*5, tone=random()*67-27;
      for(let k=0;k<len;k++){
        const light=tone+97*k/len-48;
        const p=4*(((y-k)&mask)*N+((start+dx*k)&mask));
        out[p]=out[p]*.35+r*.65+light;
        out[p+1]=out[p+1]*.35+g*.65+light;
        out[p+2]=out[p+2]*.35+b*.65+light*.52;
      }
    }
  }
}

function pebbles(out, desert, random) {
  const N=fieldSize, mask=N-1;
  for(let i=0;i<(desert?2400:24500);i++){
    const x=random()*N|0, y=random()*N|0, r=1+random()**3*3;
    const tint=random()*64-32;
    for(let j=-3;j<=4;j++)for(let k=-3;k<=4;k++){
      if(k*k+j*j>r*r)continue;
      const p=4*(((y+j)&mask)*N+((x+k)&mask));
      const light=tint-(k*.8+j)*39/r;
      out[p]+=light;
      out[p+1]+=light;
      out[p+2]+=light;
    }
  }
}

// RGB holds sun and ambient shading for the unlit scenery material. Alpha
// stores height for the close-range parallax, with 0.5 at ground level.
export function fieldPixels(kind, id, random) {
  const grass=kind==='grass' && id!=='bahrain';
  const desert=kind==='grass' && id==='bahrain';
  const base=grass ? (id==='monza'?[102,127,59]:[94,126,64])
    : desert ? [219,176,122] : id==='bahrain'?[185,136,94]:[185,159,121];
  const N=fieldSize, mask=N-1;
  const out=new Uint8ClampedArray(N*N*4);
  const height=new Float32Array(N*N), patch=new Float32Array(N*N);
  layer(patch,N,5,1,random);
  layer(patch,N,15,.44,random);
  layer(height,N,11,.063,random);
  layer(height,N,28,grass?.041:.031,random);
  if(grass){
    layer(height,N,65,.018,random);
    layer(height,N,146,.005,random);
  } else {
    // Wind ripples meander across the desert. The heavier trap material
    // holds shorter, closer ridges with more granular breaks between them.
    const u=desert?9:29, v=desert?26:24;
    for(let i=0;i<height.length;i++){
      const phase=2*Math.PI*((i&mask)*u+Math.floor(i/N)*v)/N+patch[i]*8+height[i]*100;
      const ridge=Math.sin(phase)+.27*Math.sin(2*phase);
      height[i]+=ridge*(desert ? .011 : .0065)*(.72+.88*patch[i]);
    }
    layer(height,N,106,desert?.002:.007,random);
  }
  const sun=(grass?119:99)*N/(2*fieldSpan);
  for(let y=0;y<N;y++){
    const prev=((y-1)&mask)*N, next=((y+1)&mask)*N;
    for(let x=0;x<N;x++){
      const i=y*N+x;
      const dx=height[y*N+((x+1)&mask)]-height[y*N+((x-1)&mask)];
      const dz=height[next+x]-height[prev+x];
      const light=(.75*dx+.55*dz)*sun;
      const grain=(random()-.5)*(grass?41:desert?37:83);
      const dry=patch[i]*(grass?32:18);
      const mow=grass?(x<N/2 ? 4 : -4):0;
      const value=light+height[i]*285+grain+dry+mow;
      out[4*i]=base[0]+value+dry*.64;
      out[4*i+1]=base[1]+value;
      out[4*i+2]=base[2]+value*(grass?.59:.88)-dry*.51;
      out[4*i+3]=128+height[i]*255/heightSpan;
    }
  }
  if(grass)blades(out,random);
  else pebbles(out,desert,random);
  return new Uint8Array(out.buffer);
}
