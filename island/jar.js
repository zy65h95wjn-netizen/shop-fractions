// The canvas covers the painted glass body in its original artwork coordinates.
window.MoonlitJar = (() => {
  const W = 286, H = 338;
  const reduced = MoonlitMotion;
  const sprites = new Map();
  const brushes=new Map();
  function light(color){
    if(brushes.has(color))return brushes.get(color);
    const glow=document.createElement('canvas');
    glow.width=glow.height=64;
    const brush=glow.getContext('2d'), gradient=brush.createRadialGradient(32,32,0,32,32,32);
    for(const [at,c] of [[0,'#ffffff'],[.15,'#fffff3'],[.21,'#fffaf3'],[.26,color],[.32,color+'e6'],[.48,color+'83'],[.72,color+'3f'],[1,color+'00']])
      gradient.addColorStop(at,c);
    brush.fillStyle=gradient;brush.fillRect(0,0,64,64);brushes.set(color,glow);return glow;
  }
  let finger=null, releaseTime=-10, gesture, colors=new Map();
  let surface, canvas, ctx, observer, frame = 0, visible = false, time = 0, last = 0, total = 197;
  let walls = [], pedestal, data = [], aspect=1;
  function randomFor(id) {
    let seed = 2166136261;
    for (const char of id) seed = Math.imul(seed ^ char.charCodeAt(0),16777619);
    return () => ((seed = (Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  }
  function create(id,slot) {
    const rnd = randomFor(id);
    const u=(slot*.61803398875+.11+rnd()*.055)%1, v=rnd();
    const depth=.64+rnd()*.36;
    const route=[], pace=.72+rnd()*.85;
    let period=0;
    for(let i=0, count=9+Math.floor(rnd()*5); i<count; i++){
      const duration=(2.3+rnd()*3.4)*pace;
      const hold=rnd()*.17;
      route.push({x:2*rnd()-1,y:2*rnd()-1,start:period,hold,duration});
      period+=hold+duration;
    }
    // Shared tangents make smooth turns. Gentle bobbing keeps the slow turns alive.
    route.forEach((a,i)=>{
      const prev=route[(i+route.length-1)%route.length], next=route[(i+1)%route.length];
      const scale=a.hold ? 0 : 1.25/(prev.duration+a.duration);
      a.vx=(next.x-prev.x)*scale; a.vy=(next.y-prev.y)*scale;
    });
    return {id,slot,u,v,depth,route,period,offset:rnd()*period,
      reach:.72+rnd()*.48,arrival:-10,reacted:-10,bump:0,trail:[],vx:0,vy:0};
  }
  function point(p,t,fill) {
    const freedom=(1-fill)**1.8, route=p.route;
    const clock=((t+p.offset)%p.period+p.period)%p.period;
    let i=0;
    while(i+1<route.length && route[i+1].start<=clock) i++;
    const a=route[i], b=route[(i+1)%route.length];
    const u=Math.max(0,(clock-a.start-a.hold)/a.duration), v=1-u;
    const blend=u*u*(3-2*u), out=u*v*v*a.duration, into=-u*u*v*a.duration;
    const dx=a.x+(b.x-a.x)*blend+a.vx*out+b.vx*into;
    const dy=a.y+(b.y-a.y)*blend+a.vy*out+b.vy*into;
    // Spread a new collection through the glass immediately. A stable sequence
    // avoids reshuffling all the existing lights when a catch is added.
    const height=(p.slot*.381966+p.v*.53+.17)%1;
    const baseY=275-height*207;
    const baseX=143+(p.u-.5)*173*(p.slot===0 ? 1-freedom : 1);
    const roomX=Math.min(baseX-26,260-baseX);
    const roomY=Math.min(baseY-46,303-baseY);
    let x=baseX+dx*Math.min(roomX,(10+freedom*(p.slot===0?89:61))*p.reach);
    const y=baseY+dy*Math.min(roomY,(13+freedom*65)*p.reach);
    const r=t-p.reacted, enter=t-p.arrival;
    if(r>=0 && r<1.3) x+= p.bump*Math.sin(r*Math.PI/1.3)*(1-r/1.3);
    const entryMix=enter>=0 && enter<1.15 ? (1-enter/1.15)**2 : 0;
    const bob=2.4+freedom*4;
    return {x:Math.max(24,Math.min(262,(x+Math.sin(t*1.5+p.offset)*bob)*(1-entryMix)+143*entryMix)),
      y:Math.max(36,Math.min(304,(y+Math.cos(t*1.2+p.offset)*bob)*(1-entryMix)+48*entryMix))};
  }
  // Track the actual path. Every wisp has its own radius and phase. The
  // spring keeps its velocity on release and gradually rejoins its idle route.
  function swim(p,t,fill){
    const home=point(p,t,fill);
    if(reduced.matches||p.at==null||p.at>t){
      p.x=home.x;p.y=home.y;p.vx=p.vy=0;p.trail=[];p.at=t;
      return p;
    }
    const dt=Math.min(.09,t-p.at), steps=Math.ceil(dt*100);
    p.at=t;
    if(!steps)return p;
    const h=dt/steps, held=finger?.down;
    const speed=held?11+4*p.depth:4.2+p.v*1.5;
    let {x,y}=home;
    if(held){
      const phase=(p.slot*.61803399+p.v*.018)*2*Math.PI+(t-finger.start)*2.56+.13*Math.sin(t*1.7+p.u*6);
      const ring=(43+13*p.v)*(1+.092*Math.sin(t*3+p.offset));
      x=finger.x+ring*Math.cos(phase);
      y=finger.y+ring*Math.sin(phase)*aspect;
    }
    for(let i=0;i<steps;i++){
      p.vx+=((x-p.x)*speed*speed-(held?1.55:1.68)*speed*p.vx)*h;
      p.vy+=((y-p.y)*speed*speed-(held?1.55:1.68)*speed*p.vy)*h;
      p.x=Math.max(19,Math.min(W-19,p.x+h*p.vx));
      p.y=Math.max(25,Math.min(H-21,p.y+h*p.vy));
    }
    if(p.slot<36||p.slot%11===0){
      if(!p.trail.length||t-p.trail[0].t>=.036){
        p.trail.unshift({x:p.x,y:p.y,t});
        p.trail.length=Math.min(8,p.trail.length);
      }
    }
    return p;
  }
  function draw() {
    if(!ctx) return;
    ctx.clearRect(0,0,W,H);
    const n=data.length, fill=Math.min(1,n/Math.max(1,total));
    const energy=[0,0], weightedY=[0,0];
    let groundEnergy=0, groundX=0;
    if(finger&&!finger.down&&time-releaseTime>2.5)finger=null;
    for(const p of data){
      const color=colors.get(p.id)||'#ffbf6d', glow=light(color);
      const t=reduced.matches ? 0 : time;
      const pos=swim(p,t,fill);
      const whirl=reduced.matches?0:finger?.down?Math.min(1,(time-finger.start)*4):Math.max(0,1-(time-releaseTime)*2.6);
      const size=(14+24*(1-Math.min(n/70,1)))*p.depth*(1+.05*Math.sin(3*t+p.offset))*(1-.29*whirl);
      if(!reduced.matches){
        // Curve a tapering ribbon along the actual recent path of the wisp.
        if(n<36 || p.slot%11===0){
          for(let j=p.trail.length-1;j>=0;j--){
            const a=p.trail[j], b=p.trail[j-1]||pos;
            const bright=Math.max(0,1-(t-a.t)/(finger?.down ? .23 : .42));
            if(!bright)continue;
            ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);
            ctx.lineCap='round';ctx.lineWidth=bright*size*.21+.35;
            ctx.strokeStyle=color;ctx.globalAlpha=bright*bright*.48;ctx.stroke();
            ctx.globalAlpha=bright*.10;
            const r=size*(.36+.43*bright);
            ctx.drawImage(glow,a.x-r,a.y-r,2*r,2*r);
          }
        }
      }
      ctx.globalAlpha=Math.min(1,p.depth*1.06);
      const h=size*aspect;
      ctx.drawImage(glow,pos.x-size,pos.y-h,2*size,2*h);
      // Brief star-shaped diffraction on a few brighter lights.
      const gleam=(1-whirl)*Math.pow(.5+.5*Math.sin(t*2.1+p.offset),12);
      if(gleam>.07 && n<44){
        ctx.globalAlpha=gleam*.94;
        const rx=size*.78,ry=h*1.05,dx=size*.09,dy=h*.09;
        ctx.beginPath();
        ctx.moveTo(pos.x-rx,pos.y);ctx.quadraticCurveTo(pos.x-dx,pos.y-dy,pos.x,pos.y-ry);
        ctx.quadraticCurveTo(pos.x+dx,pos.y-dy,pos.x+rx,pos.y);
        ctx.quadraticCurveTo(pos.x+dx,pos.y+dy,pos.x,pos.y+ry);
        ctx.quadraticCurveTo(pos.x-dx,pos.y+dy,pos.x-rx,pos.y);
        ctx.fillStyle='#ffffeb';ctx.fill();
      }
      // Low wisps illuminate more stone. The combined light settles as the jar fills.
      const bounce=p.depth*Math.exp((pos.y-295)/59);
      groundEnergy+=bounce;
      groundX+=pos.x*bounce;
      for(let side=0;side<2;side++){
        const distance=Math.abs(pos.x-(side?260:26));
        const intensity=Math.exp(-distance/39)*p.depth;
        energy[side]+=intensity; weightedY[side]+=intensity*pos.y;
      }
    }
    ctx.globalAlpha=1;
    if(pedestal){
      const x=groundEnergy ? groundX/groundEnergy : W/2;
      pedestal.style.setProperty('--center',((44+x)/370*100).toFixed(2)+'%');
      pedestal.style.setProperty('--width',(22+24*fill).toFixed(1)+'%');
      pedestal.style.opacity=String(.74*(1-Math.exp(-groundEnergy*2.6)));
    }
    walls.forEach((wall,side)=>{
      const amount=energy[side], y=amount?weightedY[side]/amount:H/2;
      wall.style.opacity=String(Math.min(.94,1-Math.exp(-amount*2.1)));
      wall.style.setProperty('--lit-y',(100*y/H).toFixed(1)+'%');
      wall.style.setProperty('--spread',(18+fill*35).toFixed(1)+'%');
    });
  }
  function tick(now){
    frame=0;
    if(!visible || document.hidden || reduced.matches || !data.length || paused) return;
    if(!last || now-last>=(finger?.down||time-releaseTime<1.5 ? 14 : 31)){
      if(last) time+=Math.min(.08,(now-last)/1000);
      last=now; draw();
    }
    frame=requestAnimationFrame(tick);
  }
  function resume(){
    cancelAnimationFrame(frame); frame=0; last=0;
    if(surface && visible && !document.hidden && !paused){ draw(); if(!reduced.matches && data.length) frame=requestAnimationFrame(tick); }
  }
  let paused=false;
  function pause(state){paused=state;if(state){finger=null;gesture=null;}resume();}
  function wish(target){
    const scene=target.closest('.garden-scene');
    if(!scene||reduced.matches)return;
    scene.querySelector('.wish-trace')?.remove();
    const trace=document.createElement('div');
    trace.className='wish-trace';trace.setAttribute('aria-hidden','true');
    const curve=Array.from({length:96},(_,i)=>{
      const t=i*Math.PI/48, x=50+38*Math.sin(t)**3;
      const y=44-2.55*(13*Math.cos(t)-5*Math.cos(2*t)-2*Math.cos(3*t)-Math.cos(4*t));
      return x.toFixed(2)+' '+y.toFixed(2);
    });
    const stars=curve.filter((_,i)=>i%4===0).map((at,i)=>{
      const r=i%3===0?5:2.3;
      return '<path class="gem" style="animation-delay:'+(.014*i)+'s" transform="translate('+at+') scale('+r+')" d="M0-1 Q.12-.11 1 0 Q.12.11 0 1 Q-.12.11-1 0 Q-.12-.11 0-1"/>';
    }).join('');
    const line='M'+curve.join('L')+'Z';
    trace.innerHTML='<svg viewBox="0 0 100 100" fill="currentColor"><path d="'+line+'" fill="#8f094965" stroke="#710735a3" stroke-width="3.5"/>'+
      '<path class="thread" pathLength="1" d="'+line+'" fill="none" stroke="#ffdb98" stroke-width=".98"/>'+stars+'</svg>';
    scene.append(trace);
    setTimeout(()=>trace.remove(),2050);
  }
  function listen(target,play){
    if(!target)return;
    function move(e){
      const rect=canvas.getBoundingClientRect();
      if(!rect.width||!rect.height)return;
      finger={down:true,x:Math.max(59,Math.min(W-59,(e.clientX-rect.left)*W/rect.width)),
        y:Math.max(72,Math.min(H-72,(e.clientY-rect.top)*H/rect.height)),start:gesture.time};
    }
    target.addEventListener('pointerdown',e=>{
      if(!e.isPrimary||e.button!==0)return;
      gesture={id:e.pointerId,time,stamp:performance.now(),x:e.clientX,y:e.clientY,moved:false};
      target.setPointerCapture?.(e.pointerId);
      if(data.length)move(e);
    });
    target.addEventListener('pointermove',e=>{
      if(gesture?.id!==e.pointerId)return;
      if(Math.hypot(gesture.x-e.clientX,gesture.y-e.clientY)>7&&!gesture.moved){
        gesture.moved=true;if(data.length)play?.();
      }
      if(data.length)move(e);
    });
    function up(e){
      if(gesture?.id!==e.pointerId)return;
      if(finger){finger.down=false;releaseTime=time;}
      const held=performance.now()-gesture.stamp;
      gesture.moved ||= held>300 || e.type!=='pointerup';
      if(data.length && held>=720 && e.type==='pointerup' && !reduced.matches){wish(target);play?.('wish');}
      gesture.id=null;
    }
    target.addEventListener('pointerup',up);target.addEventListener('pointercancel',up);target.addEventListener('lostpointercapture',up);
    target.addEventListener('click',e=>{
      if(e.detail && gesture?.moved){e.stopImmediatePropagation();e.preventDefault();}
      gesture=null;
    },true);
  }
  function sync(el,ids,cap,arrival,tints,play) {
    if(tints)colors=tints;
    if(el!==surface) {
      finger=null;gesture=null;
      observer?.disconnect(); surface=el; canvas=el?.querySelector('canvas'); ctx=canvas?.getContext('2d');
      walls=el?Array.from(el.querySelectorAll('.jar-glass')):[];
      pedestal=el?.querySelector('.pedestal-light');
      visible=!!el;
      if(el)listen(el.closest('.garden-scene').querySelector('.orb-jar'),play);
      if(el && 'IntersectionObserver' in window){
        observer=new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;resume();}); observer.observe(el);
      }
    }
    if(!el){resume();return;}
    aspect=canvas.clientWidth*H/Math.max(1,canvas.clientHeight*W);
    total=cap||197;
    const keys=new Set(ids);
    for(const id of sprites.keys()) if(!keys.has(id)) sprites.delete(id);
    let occupied=new Set(Array.from(sprites.values(),p=>p.slot)), slot=0;
    data=ids.map(id=>{
      if(!sprites.has(id)){while(occupied.has(slot))slot++; sprites.set(id,create(id,slot));occupied.add(slot++);}
      return sprites.get(id);
    });
    if(arrival && sprites.has(arrival) && !reduced.matches){
      const scene=el.closest('.garden-scene');
      scene.style.setProperty('--catch-color',colors.get(arrival)||'#ffc87d');
      scene.classList.remove('welcome');void scene.offsetWidth;scene.classList.add('welcome');
      const p=sprites.get(arrival), fill=Math.min(1,data.length/total);
      const end=point(p,time,fill); p.arrival=time;p.at=null;
      const nearby=data.filter(o=>o!==p).map(o=>({o,pt:point(o,time,fill)}))
        .sort((a,b)=>Math.hypot(a.pt.x-end.x,a.pt.y-end.y)-Math.hypot(b.pt.x-end.x,b.pt.y-end.y)).slice(0,2);
      for(const {o,pt} of nearby){o.reacted=time;o.bump=pt.x<end.x?-18:18;}
    }
    draw();resume();
  }
  document.addEventListener('visibilitychange',()=>{if(document.hidden){gesture=finger=null;}resume();});
  reduced.addEventListener('change',resume);
  return {sync,pause};
})();
