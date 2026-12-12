/* The night sky is a view of the collection. Undoing a catch or restoring a
   backup recomputes it, without a second copy of the player's progress. */
window.MoonlitSky = (() => {
  'use strict';
  // x,y pairs in a 120 × 88 field. Each bar lifts the pen.
  const charts = {
    air: ['The Gale','#b8eaff','9,36 30,38 48,32 56,17 43,8 32,15 37,22|16,49 61,49 89,39 105,23 95,13 81,17 80,29|29,60 56,60 74,68 68,79 55,75'],
    seven: ['The Seven','#ffa7ab','60,5 84,76 20,33 101,33 37,76 60,5|20,33 32,11 60,5 88,11 101,33'],
    aura: ['The Halo','#a2f8dd','9,42 28,25 60,18 92,25 111,42 93,58 60,65 27,58 9,42|60,6 51,34 34,42 51,48 60,79 69,48 86,42 69,34 60,6'],
    zeropoint: ['The Singularity','#fcafff','60,5 89,16 99,43 89,71 60,82 31,71 21,43 31,16 60,5|9,68 31,51 58,42 89,34 111,19 98,41 71,59 36,68 9,68'],
    nox: ['The Crescent','#dfbaff','79,9 49,9 24,28 23,55 42,75 72,78 96,60 65,61 48,42 54,21 79,9|82,29 96,20 104,34'],
    fin: ['The Silver Fin','#87e6ff','9,44 35,23 60,26 85,42 108,19 104,45 110,66 85,42 59,61 31,61 9,44|39,24 55,9 63,27|55,60 64,76 72,51'],
    dirk: ['The Fox','#ffb993','12,10 46,30 74,30 107,10 95,53 60,79 25,53 12,10|25,53 43,46 60,79 77,46 95,53'],
    cammo: ['The Compass','#ffcf8f','60,6 72,35 108,44 70,54 60,82 50,54 12,44 49,34 60,6|33,23 49,34 70,54 88,66'],
    burdie: ['The Swallow','#ffc8ed','6,13 42,26 60,43 81,26 114,16 92,46 70,56 82,77 60,66 38,77 49,56 24,46 6,13|60,43 60,66'],
    durrry: ['The Crown','#ffda80','14,21 41,43 60,11 80,43 107,21 93,68 60,76 27,68 14,21|25,56 60,61 96,56'],
    maddival: ['The Warden','#e6bdff','60,8 97,20 93,48 80,66 60,80 40,66 27,48 23,20 60,8|23,20 59,38 97,20|59,38 60,80'],
    fixem: ['The Lantern','#ffb871','32,29 60,15 88,29 78,64 60,78 42,64 32,29 88,29|42,64 78,64|60,15 60,5|49,47 60,36 71,47 60,58 49,47'],
    specks: ['The Butterfly','#bdc8ff','57,44 36,17 8,10 19,42 43,48 25,62 42,79 60,56 78,79 95,62 77,48 101,42 112,10 84,17 63,44 57,44|57,44 60,56 63,44'],
    stitchup: ['The Heart','#ff9ebb','59,78 26,55 12,30 30,10 49,13 60,28 72,13 91,10 108,30 95,55 59,78|37,39 51,47 69,37 80,46'],
    water: ['The Tide','#85e0fa','8,64 30,40 47,16 75,9 99,24 76,24 64,39 75,57 92,64 112,59|13,70 32,76 56,67 72,75 91,73'],
    ghost: ['The Veil','#b3e6ff','20,73 24,35 35,16 60,8 85,16 96,35 100,73 80,60 60,77 40,60 20,73|42,32 43,43|78,32 77,43'],
    peely: ['The Voyager','#ffe697','12,54 109,54 89,70 32,70 12,54|59,54 59,8 91,44 59,44|48,23 24,44 48,44 48,23']
  };
  function seed(text) {
    let a=13;
    for (const c of text) a=(Math.imul(a,31)+c.charCodeAt(0))>>>0;
    return a;
  }
  function chart(key) {
    const family=key.split(':').pop();
    if(Object.hasOwn(charts,family)) return charts[family];
    // Stable star fields for earlier seasons and newly discovered families.
    let s=seed(key);
    const next=()=> (s=(Math.imul(s,1664525)+1013904223)>>>0)/4294967296;
    const colors=['#ffe0a1','#f5b6ff','#9ae8ff','#96f2d2','#ffb593','#bcb8ff'];
    const points=Array.from({length:8},(_,i)=>{
      const a=(i+next()*.53)*Math.PI/4, r=.4+next()*.6;
      return [Math.round(60+50*r*Math.cos(a)),Math.round(44+39*r*Math.sin(a))].join(',');
    });
    return ['The Wanderer',colors[s%colors.length],points.join(' ')+'|'+points[2]+' '+points[5]];
  }
  function key(sprite, familyKey) { return (sprite.sourceSeason||4)+':'+familyKey(sprite); }
  function families(catalog,got,order,familyKey){
    const sets=new Map(), rank=new Map(order.map((x,i)=>[x,i]));
    for(const s of (catalog?.sprites||[])){
      if(s.available===false) continue;
      const id=key(s,familyKey);
      if(!sets.has(id)){
        const [name,color,lines]=chart(id);
        sets.set(id,{id, name, color, lines, rows:[], label:'', n:0, count:0, last:-1,
          season:s.sourceSeason||4, past:!!s.archived});
      }
      const f=sets.get(id);
      f.rows.push(s);
      if(!f.label || /(_basic$|^season$)/.test(s.sourceId||s.group) && !s.family)
        f.label=s.name.replace(/ Sprite$/i,'');
      if(s.id==='fn-s6-noxoutoftime_basic') continue;
      f.n++;
      if(got[s.id]) { f.count++;f.last=Math.max(f.last,rank.get(s.id)??0); }
    }
    return Array.from(sets.values()).filter(f=>f.n).map(f=>({...f,lit:f.n===f.count}));
  }
  function map(f,animate=false){
    if(!f) return '';
    const stars=new Set();
    const lines=f.lines.split('|').map(points=>{
      points.split(' ').forEach(p=>stars.add(p));
      return '<polyline points="'+points+'" pathLength="1"/>';
    }).join('');
    const dots=Array.from(stars,(p,i)=>{
      const [x,y]=p.split(',');
      const large=i%3===0;
      return '<g transform="translate('+x+' '+y+')"><g class="spark-node" style="--delay:'+(i*58+160)+'ms">'+
        '<circle r="'+(large?2:1.55)+'" fill="#fffaf4"/>'+
        (large?'<path d="M0 -6 L1.1 -1.2 5.5 0 1.1 1.2 0 6 -1.1 1.2 -5.5 0 -1.1 -1.2Z" fill="white"/>':'')+
        '</g></g>';
    }).join('');
    return '<svg class="star-map'+(animate?' drawing':'')+'" viewBox="0 0 120 88" style="color:'+f.color+'" aria-hidden="true">'+
      '<g fill="none" stroke="currentColor" stroke-width="1" stroke-linejoin="round" stroke-opacity=".85">'+lines+'</g>'+dots+'</svg>';
  }
  function season(value,date=new Date()){
    return ['winter','spring','summer','autumn'].includes(value)?value:['winter','spring','summer','autumn'][Math.floor(((date.getMonth()+1)%12)/3)];
  }
  return {families,map,key,season,chart};
})();
