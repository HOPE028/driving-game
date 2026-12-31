import {openPath} from './gotham-footpaths.js'
import {animate,bodyPoints,heldPoint,propTilt} from './gotham-skeleton.js'

const joints=bodyPoints()
const origin=joints[4].clone()
const kinds=['snatch','fight','hold-up']
const sq=(x,z)=>x*x+z*z

// Pick an existing pair on a storefront walk. Do not create people in
// the camera or relocate anybody out of a passing car's path.
function pair(people,car,props,previous){
  let best=Infinity,selected
  const c=Math.cos(car.yaw),s=Math.sin(car.yaw)
  const busy=p=>p.fall||p.alarm||p.watch||p.move||p.look||p.crime
  for(const p of people){
    if(!p.partner||busy(p)||Math.abs(p.y-(car.groundY??0))>2)continue
    const x=p.x-car.x,z=p.z-car.z,d=sq(x,z)
    const ahead=-x*s-z*c,side=Math.abs(x*c-z*s)
    if(d>45**2||d<5**2||ahead<2||side>ahead*.77+6)continue
    const score=Math.abs(ahead-20)+side*.64+(previous?.includes(p)?75:0)
    if(score>=best)continue
    const q=people.find(q=>q!==p&&q.partner&&sq(q.x-p.x-p.partner.x,q.z-p.z-p.partner.z)<.01)
    if(!q||busy(q)||Math.abs(q.y-p.y)>.21)continue
    if(props.hidesCar?.({x:car.x,y:(car.groundY??0)+1.38,z:car.z},{x:p.x,y:p.y+1.31,z:p.z},Math.sqrt(d)))continue
    best=score
    selected=[p,q]
  }
  return selected
}

function escape(p,dx,dz,people,props,terrain){
  const reach=Math.min(10.4,Math.max(1.3,(p.frontage??14)*.5-1.56))
  for(let length=reach;length>1;length-=.68){
    const x=p.x+dx*length,z=p.z+dz*length
    if(Math.abs(terrain(x,z)-p.y)>.21)continue
    if(!openPath(props,(p.x+x)*.5,(p.z+z)*.5,dx,dz,length,.37))continue
    if(people.some(q=>{
      if(q===p)return false
      const a=(q.pose?.x??q.x)-p.x,b=(q.pose?.z??q.z)-p.z,d=a*dx+b*dz
      return d>0&&d<length+.55&&Math.abs(a*dz-b*dx)<.59
    }))continue
    return length
  }
  return .72
}

export class StreetCrimes{
  constructor(){
    this.reset()
  }
  reset(){
    this.end()
    this.next=3.2
    this.previous=null
    this.last=null
  }
  end(){
    if(!this.scene)return
    for(const p of this.scene.people){
      if(p.move?.scene)p.move.until=0
      if(p.look?.scene)p.look.until=0
      p.crime=null
    }
    this.scene=null
  }
  step(time,people,car,props,terrain,actor,events,honked){
    if(!events?.full){this.end();return}
    if(!this.scene){
      if(time<this.next)return
      this.next=time+.48
      const party=pair(people,car,props,this.previous)
      if(!party)return
      const roll=events.random()
      let kind=kinds[Math.floor(roll*kinds.length)]
      if(kind===this.last)kind=kinds[(kinds.indexOf(kind)+1)%kinds.length]
      this.last=kind
      if(events.random()<.5)party.reverse()
      const [offender,victim]=party
      if(kind==='hold-up')offender.hooded=true
      const d=Math.hypot(victim.x-offender.x,victim.z-offender.z)
      const dx=(victim.x-offender.x)/d,dz=(victim.z-offender.z)/d
      const run=escape(offender,-dx,-dz,people,props,terrain)
      const start=time,until=start+7.6
      const scene=this.scene={people:party,offender,victim,kind,start,until,dx,dz,run}
      this.previous=party
      for(const p of party){
        const other=p===offender?victim:offender
        p.crime=scene
        p.look={x:other.x,z:other.z,until,scene:true}
      }
      this.next=time+(events.chaos?11:24)+events.random()*(events.chaos?6:20)
    }
    const scene=this.scene
    const {offender:a,victim:b,kind,start,until,dx,dz,run}=scene
    const t=time-start
    if(time>until||scene.people.some(p=>p.fall||p.watch||p.alarm||p.crime!==scene||
        p.move&&!p.move.scene||sq(p.x-car.x,p.z-car.z)>49**2)){
      this.end()
      return
    }
    const fight=kind==='fight',hold=kind==='hold-up'
    function move(p,distance){
      p.move={x:dx*distance,z:dz*distance,until,scene:true}
    }
    if(!scene.fled&&honked&&sq(a.x-car.x,a.z-car.z)<24**2)scene.fled=time
    if(!scene.fled&&t>.36&&!a.move)move(a,hold?.17:fight?.691:.664)
    if(!scene.fled&&t>(hold?1.58:1.06)&&!scene.report){
      scene.report=true
      const pos=b.pose??b
      if(hold){
        // Follow the same animated wrist as the street prop, including
        // the turn toward the other person and the beginning of recoil.
        const body=actor(a),scale=body.scale*a.height
        const pose=a.pose??{x:a.x,y:a.y,z:a.z,dx,dz,stride:0,pace:0}
        animate(joints,body,a,pose,time)
        heldPoint(origin,joints[4],pose,scale,body.detailed)
        const tilt=propTilt(scene,time),c=Math.cos(tilt),s=Math.sin(tilt)
        const reach=(.183*c+.052*s)*scale
        const shot=events.shot=events.cue('shot',origin.x+reach*pose.dx,
          origin.y+(.052*c-.183*s)*scale,origin.z+reach*pose.dz,.89)
        shot.radius=32
        a.heard=b.heard=shot
      }else{
        const source=events.disturbance={kind,x:pos.x,y:b.y+1.24,z:pos.z,radius:fight?15:12,time}
        a.heard=b.heard=source
      }
      events.cry(pos,b.y+1.37,actor(b).id,fight?.58:.87)
      if(fight)events.responders?.request('medic',{x:b.x,y:b.y,z:b.z,yaw:Math.atan2(-dx,-dz)})
      move(b,hold?.56:fight?.314:.48)
    }
    if(fight&&!scene.fled&&t>1.78&&!scene.counter){
      scene.counter=true
      move(b,-.017)
      move(a,.463)
      events.cry(a.pose??a,a.y+1.32,actor(a).id,.38)
    }
    if(!scene.fled&&t>(fight?2.4:hold?2.28:1.49))scene.fled=time
    if(scene.fled&&!scene.running){
      scene.running=true
      move(a,-run)
      if(!b.move)move(b,.36)
    }
    if(scene.running){
      b.look.x=a.pose?.x??a.x
      b.look.z=a.pose?.z??a.z
    }
  }
}
