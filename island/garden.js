/* The plate, jar glints and weather all use the original 896 × 1752 coordinates.
   A small tile of density is calculated once. Only the sky band samples it. */
window.MoonlitGarden=(()=>{
  'use strict';
  const reduced=MoonlitMotion;
  let host,ctx,mist,lamplight,observer,frame=0,t=0,previous=0,visible=false,paused=false,mode,veil;
  function rng(x){return ()=>((x=(Math.imul(x,1664525)+1013904223)>>>0)/4294967296);}
  const random=rng(18736),TAU=Math.PI*2;
  const lamps=[[72,973,105],[874,970,119],[107,793,49],[38,851,40],[266,883,52]];
  const weather=Array.from({length:225},(_,i)=>({
    phase:random()*TAU,x:random(),y:random(),spin:random(),bias:random(),
    depth:i<112?.22+random()*.2:i<196?.44+random()*.26:.78+random()*.55
  }));
  const softDisc=document.createElement('canvas');
  softDisc.width=softDisc.height=52;
  const brush=softDisc.getContext('2d'),g=brush.createRadialGradient(26,26,0,26,26,26);
  for(const [pos,color] of [[0,'#ffffff'],[.2,'#ffffffeb'],[.48,'#e1eaffa0'],[1,'#ecf1ff00']])g.addColorStop(pos,color);
  brush.fillStyle=g;brush.fillRect(0,0,52,52);
  function cloudTile(){
    const w=600,h=138,cloud=document.createElement('canvas');
    cloud.width=w; cloud.height=h;
    const c=cloud.getContext('2d'), bits=c.createImageData(w,h), channel=bits.data;
    const r=rng(8346),noise=new Float32Array(256*256);
    for(let i=0;i<noise.length;i++)noise[i]=r();
    const smooth=v=>v*v*(3-2*v);
    const sample=(x,y,n)=>{
      let a=Math.floor(x),b=Math.floor(y);
      const fx=smooth(x-a),fy=smooth(y-b),l=(a+n)&(n-1),right=(a+1+n)&(n-1);
      const top=(b&255)*256,bot=((b+1)&255)*256;
      return ((1-fx)*noise[top+l]+fx*noise[top+right])*(1-fy)+((1-fx)*noise[bot+l]+fx*noise[bot+right])*fy;
    };
    const values=new Float32Array(w*h);
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){
      const X=x/w,Y=y/h;
      const curl=sample(X*8,Y*2.4,8)-.5;
      const j=X+.034*curl;
      const k=Y+.16*curl+.067*Math.sin(X*TAU*2);
      let d=0,weight=.5;
      for(let octave=4;octave<=256;octave*=2){
        d+=(sample(j*octave,k*octave*.34,octave)-.5)*weight;
        weight*=.62;
      }
      const ridge=Y-.46-.094*Math.sin(X*TAU*3)-.065*Math.cos(X*TAU*5)-.113*curl;
      values[y*w+x]=Math.max(0,Math.min(1,1.24-4.15*Math.abs(ridge)+d*2.16))*
        Math.max(0,Math.min(1,Y*6,(1-Y)*6));
    }
    for(let i=0;i<values.length;i++){
      const d=values[i],light=Math.max(0,d-(values[i-w*5]||0))*1.75+(.88-d)*.42;
      channel[4*i]=45+light*146; channel[4*i+1]=42+light*127;
      channel[4*i+2]=92+light*119;channel[4*i+3]=d*181;
    }
    c.putImageData(bits,0,0);return cloud;
  }
  function cloud(){
    if(!veil)veil=cloudTile();
    mist.clearRect(0,0,480,192);
    mist.save();mist.translate(230,96);mist.rotate(-.072);
    for(let i=0;i<2;i++){
      const offset=((t*(i?8.8:4.4)+(i?55:350))%600);
      mist.globalAlpha=i?.55:.39;
      const y=i?-42:-102;
      for(let j=-2;j<=0;j++)mist.drawImage(veil,j*600+offset,y,600,i?115:149);
    }
    mist.restore();
  }
  function pool(x,y,rx,ry,rgb,alpha){
    ctx.save();ctx.translate(x,y);ctx.scale(rx,ry);
    const grad=ctx.createRadialGradient(0,0,0,0,0,1);
    grad.addColorStop(0,'rgba('+rgb+','+alpha+')');grad.addColorStop(.42,'rgba('+rgb+','+(alpha*.42)+')');
    grad.addColorStop(1,'rgba('+rgb+',0)');
    ctx.fillStyle=grad;ctx.fillRect(-1,-1,2,2);ctx.restore();
  }
  function lights(){
    const front=ctx;
    ctx=lamplight;
    ctx.clearRect(0,0,896,1752);
    ctx.globalCompositeOperation='screen';
    for(const [x,y,radius] of lamps){
      const a=x*.013,flame=.68+.13*Math.sin(t*2+a)+.1*Math.sin(t*4.3+a*2)+.08*Math.sin(t*8.6+a)+.04*Math.cos(t*13+a);
      const r=radius*(.83+.24*flame);
      pool(x+Math.sin(a+t*4),y,r,r*1.18,'255,132,48',.39*flame);
      pool(x,y,r*.32,r*.67,'255,179,87',.68*flame);
      pool(x+8,y+radius*.32,r*.75,r*.15,'255,133,44',flame*.26);
    }
    const wind=.5+.25*Math.sin(t*.51)+.25*Math.sin(t*.21);
    const light=(.46+.2*Math.sin(t*.36)+wind*.28);
    for(const [x,y,w,h] of [[228,1252,287,24],[473,1338,358,36],[681,1220,203,22],[340,716,155,42],[296,517,150,47]]){
      pool(x+wind*.45*w,y,w*.87,h,'169,184,255',.28*light);
    }
    // Glints follow the gold and turquoise reflections on the lake.
    for(let i=0;i<54;i++){
      const p=weather[i],x=(i%4===1?679:526)+Math.sin(i*.7+t*.58)*p.depth*93;
      const y=938+p.y*181+Math.sin(t*.62+p.phase)*2;
      const shine=Math.pow((1+Math.sin(t*(1+p.depth)+p.phase))*.5,5);
      pool(x,y,7+p.depth*39,1.35+p.depth*3.8,i%4===1?'129,248,247':'255,203,144',shine*.84);
    }
    ctx.globalCompositeOperation='source-over';
    ctx=front;
  }
  function debris(p,i,petal){
    const speed=(petal?45:55)+p.depth*88, cycle=1820/speed, u=(p.y+t/cycle)%1;
    const amp=petal?24:51,angle=p.phase+t*(1+p.spin);
    const origin=(i%2?756:86)+(p.x-.5)*265;
    const x=origin+Math.sin(angle*.7)*amp+(i%2?-1:1)*u*(p.bias*485+64);
    const y=-18+u*1820+12*Math.cos(angle);
    if(x<0||x>902 || (i%3!==0&&x>164&&x<450&&y>840&&y<1255))return;
    ctx.save();ctx.translate(x,y);ctx.rotate(angle+.24*Math.sin(t*2));const size=(.74+p.depth)*(mode==='nocturne'?12:petal?7:11);
    ctx.scale(size*(.08+.92*Math.abs(Math.sin(angle*.8))),size);
    ctx.globalAlpha=(.49+p.depth*.36)*Math.min(1,(1-u)*11,u*11);
    const hue=ctx.createLinearGradient(-.4,0,.7,0);
    if(mode==='nocturne'){
      hue.addColorStop(0,'#600935');hue.addColorStop(.45,'#db1647');hue.addColorStop(1,'#ff94a9');
    }else{
      hue.addColorStop(0,petal?'#d77aa9':'#7d2518');hue.addColorStop(1,petal?'#fff0ed':'#ff9f43');
    }
    ctx.fillStyle=hue;ctx.beginPath();ctx.moveTo(0,1);
    if(petal){ctx.bezierCurveTo(-1.3,-.1,-.68,-1.4,0,-.64);ctx.bezierCurveTo(.8,-1.4,1.2,0,0,1);}
    else {ctx.lineTo(-.86,.33);ctx.lineTo(-.48,.06);ctx.lineTo(-.73,-.53);ctx.lineTo(-.24,-.41);ctx.lineTo(0,-1.2);ctx.lineTo(.27,-.41);ctx.lineTo(.73,-.62);ctx.lineTo(.52,.03);ctx.lineTo(.78,.42);}
    ctx.closePath();ctx.fill();ctx.restore();
  }
  function air(){
    const winter=mode==='winter',summer=mode==='summer',spring=mode==='spring'||mode==='nocturne';
    const n=winter?weather.length:summer?32:spring?19:8;
    if(mode==='nocturne'){
      // Candle sparks drift up against the falling petals.
      for(let j=0;j<38;j++){
        const p=weather[j*3],u=(p.y+t*(.04+p.depth*.052))%1;
        const x=466+(p.x-.5)*932+42*Math.sin(p.phase+t*.58),y=1270-u*796;
        if(x>95 && x<433 && y>848)continue;
        const a=(.61+.38*Math.cos(t*1.6+p.phase))*Math.sin(u*Math.PI);
        pool(x,y,15,15,'255,127,107',a*.59);
        ctx.fillStyle='#fff0b0';ctx.globalAlpha=a;ctx.beginPath();ctx.arc(x,y,1.3+p.depth*2,0,TAU);ctx.fill();ctx.globalAlpha=1;
      }
    }
    for(let i=0;i<n;i++){
      const p=weather[(i*53)%weather.length],d=p.depth;
      if(summer){
        const x=p.x*888+48*Math.sin(t*.65+p.phase),y=710+p.y*735+35*Math.sin(t*.91+2*p.phase);
        const a=Math.pow(.5+.5*Math.cos(t*(1+p.bias)+p.phase),2);
        if(x>151&&x<452&&y>814&&y<1250)continue;
        pool(x,y,13+10*d,13+10*d,'217,250,98',.51*a);
        ctx.globalAlpha=a;ctx.fillStyle='#fffaaf';ctx.beginPath();ctx.arc(x,y,1.6+d*1.8,0,TAU);ctx.fill();ctx.globalAlpha=1;
      }else if(!winter)debris(p,i,spring);
      else {
        const y=((p.y*1810+t*(35+127*d)*(1+.24*p.bias))%1810)-23;
        const x=(p.x*998+52*d*t+34*d*Math.sin(t*.5+p.phase)+d*70*Math.cos(t*.33)+12*Math.sin(p.phase+1.3*t)+1000)%998-51;
        if(x< -18||x>914)continue;
        const back=d<.52;
        if(back&&((x>150&&x<450&&y>830&&y<1250)||y>1400||x<119&&y>500))continue;
        let warmth=0;
        for(const [lx,ly,r] of lamps)warmth=Math.max(warmth,1-((lx-x)**2+(ly-y)**2)/(r*r));
        const a=Math.min(1,.69+d*.45)*(.85+.15*Math.sin(p.phase+t*.95))*Math.min(1,(1752-y)/140,y/155);
        if(a<=0)continue;
        ctx.globalAlpha=a;
        if(d>.84){
          const w=7.5*d*(.9+p.spin);
          ctx.globalAlpha=a*.86;
          ctx.drawImage(softDisc,x-w,y-w,2*w,2.25*w);
        }else{
          ctx.fillStyle=warmth>.26?'#ffe5b9':back?'#dcdffb':'#fffcff';
          ctx.beginPath();ctx.ellipse(x,y,1.24+3.68*d*d,1.52+4.55*d*d,-.27,0,TAU);ctx.fill();
        }
      }
    }
    ctx.globalAlpha=1;
  }
  function draw(){
    ctx.clearRect(0,0,896,1752);
    if(!reduced.matches){if(!lastGlow||t-lastGlow>=.08){cloud();lights();lastGlow=t;}air();}
    else {mist.clearRect(0,0,480,192);lamplight.clearRect(0,0,896,1752);}
  }
  let lastGlow=0;
  function tick(now){
    if(previous && now-previous<39){frame=requestAnimationFrame(tick);return;}
    if(previous)t+=Math.min(.12,(now-previous)/1000);
    previous=now;draw();frame=requestAnimationFrame(tick);
  }
  function resume(){
    cancelAnimationFrame(frame);previous=0;
    if(host && !paused && !document.hidden && visible){
      if(reduced.matches) draw();else frame=requestAnimationFrame(tick);
    }
  }
  function sync(element,season){
    mode=season;lastGlow=0;
    if(element===host)return;
    observer?.disconnect();host=element;visible=!!host;
    if(host){
      ctx=host.querySelector('.garden-air').getContext('2d');
      ctx.setTransform(.75,0,0,.75,0,0);
      lamplight=host.querySelector('.garden-lights').getContext('2d');
      lamplight.setTransform(.375,0,0,.375,0,0);
      mist=host.querySelector('.cloud-pass').getContext('2d');
      if('IntersectionObserver' in window){
        observer=new IntersectionObserver(([e])=>{if(e.target===host){visible=e.isIntersecting;resume();}});
        observer.observe(host);
      }
    }else ctx=mist=lamplight=null;
    resume();
  }
  function pause(state){paused=state;resume();MoonlitJar.pause(state);}
  reduced.addEventListener('change',resume);
  document.addEventListener('visibilitychange',resume);
  return {sync,pause};
})();
