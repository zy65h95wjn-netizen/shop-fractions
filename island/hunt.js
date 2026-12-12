/* Announced returns can precede the tracker. Never overwrite the feed or its saved IDs. */
(function(){
  'use strict';
  function catalog(base,events,today){
    const wave=events?.returns;
    if(!base || base.currentSeason!==wave?.season || !Array.isArray(wave.forms) ||
       !/^\d{4}-\d\d-\d\d$/.test(wave.date) || wave.date>today)return base;
    const added=[],seen=new Set(base.sprites.map(s=>s.id)),group='fn-s'+wave.season+'-basic';
    if(!base.groups.some(g=>g.id===group))return base;
    for(const form of wave.forms){
      if(!/^[a-z0-9]+$/.test(form?.family||'') || !form.name)continue;
      const sourceId=form.family+'_basic',id='fn-s'+wave.season+'-'+sourceId;
      if(seen.has(id))continue;
      seen.add(id);
      added.push({id,group,sourceId,sourceSeason:wave.season,added:wave.date,returning:true,
        name:form.name+' Sprite',does:form.does,archived:false,available:true,
        img:'https://www.fnsprites.info/spriteimg/'+sourceId+'.png',
        how:'Look in Battle Royale. Returning Sprites appear more often during Infinite Hours. Extract yours to keep it.',
        infoSources:[events.source],infoReviewed:events.updated});
    }
    return added.length?{...base,sprites:base.sprites.concat(added)}:base;
  }
  function missing(data,got,family,today){
    const rows=(data?.sprites||[]).filter(s=>!s.archived && s.available!==false &&
      s.id!=='fn-s6-noxoutoftime_basic' && (!s.added || s.added<=today) && (!s.ends || s.ends>=today));
    const needed=rows.filter(s=>!got[s.id]);
    const close=new Set(rows.filter(s=>got[s.id]).map(family));
    const rank=s=>s.ends?0:s.returning?1:close.has(family(s))?2:3;
    return needed.sort((a,b)=>rank(a)-rank(b) ||
      (a.ends||'').localeCompare(b.ends||'') || (b.added||'').localeCompare(a.added||''));
  }
  window.MoonlitHunt={catalog,missing};
})();
