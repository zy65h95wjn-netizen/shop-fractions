/* Tiny original glass bells. No audio files, microphone, or background loop. */
window.MoonlitChimes=(()=>{
  let ctx, master, tail, last=-1;
  function wake(){
    const Audio=window.AudioContext||window.webkitAudioContext;
    if(!Audio)return false;
    try{
      if(!ctx || ctx.state==='closed'){
        ctx=new Audio();
        master=ctx.createGain();master.gain.value=.32;
        const limiter=ctx.createDynamicsCompressor();
        limiter.threshold.value=-20; limiter.knee.value=10; limiter.ratio.value=5;
        master.connect(limiter);limiter.connect(ctx.destination);
        const delay=ctx.createDelay(), echo=ctx.createGain(), damp=ctx.createBiquadFilter();
        delay.delayTime.value=.137; echo.gain.value=.17; damp.frequency.value=3150;
        master.connect(delay);delay.connect(damp);damp.connect(echo);echo.connect(master);
      }
      if(ctx.state!=='running')ctx.resume().catch(()=>{});
      return true;
    }catch{return false;}
  }
  function bell(freq,start,volume,length){
    for(const [ratio,level,decay] of [[1,1,1],[2.006,.26,.56],[3.99,.058,.35],[5.42,.02,.18]]){
      const osc=ctx.createOscillator(), gain=ctx.createGain();
      osc.frequency.value=freq*ratio;
      const end=start+length*decay;
      gain.gain.setValueAtTime(0,start);
      gain.gain.linearRampToValueAtTime(volume*level,start+.012);
      gain.gain.exponentialRampToValueAtTime(.00005,end);
      osc.connect(gain);gain.connect(master);
      osc.start(start);osc.stop(end+.015);
    }
  }
  function play(event){
    if(!wake())return false;
    const now=ctx.currentTime;
    if(now-last<.065)return true;
    last=now;
    const notes=event==='sky'?[392,587.33,783.99,987.77,1174.66,1567.98]:
      event==='wish'?[523.25,659.25,987.77,1318.51,1567.98]:event==='touch'?[783.99]:event==='letter'?[392,659.25,739.99,987.77]:[659.25,987.77,1318.51];
    notes.forEach((hz,i)=>bell(hz,now+.01+i*(notes.length>3?.126:.079),.22/(1+i*.21),notes.length>3?1.8:1.1));
    clearTimeout(tail);
    tail=setTimeout(()=>ctx?.suspend().catch(()=>{}),3400);
    return true;
  }
  function stop(){clearTimeout(tail);if(ctx){ctx.close().catch(()=>{});ctx=null;last=-1;}}
  document.addEventListener('visibilitychange',()=>{if(document.hidden)stop();});
  return {play,stop,wake};
})();
