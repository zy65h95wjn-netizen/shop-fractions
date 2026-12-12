// Public schedule only. Never read player settings or write to the collectible catalog.
import {readFileSync,writeFileSync,renameSync,existsSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

const urls = {
  news:'https://fortnite-api.com/v2/news/br?language=en',
  calendar:'https://fnpowerhour.com/events/',
  sprites:'https://prod.fn-api.cc/v1/sprites/calendar'
};
const dateET = new Intl.DateTimeFormat('sv-SE',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
const local = iso => dateET.format(new Date(iso));
const day = iso => local(iso).slice(0,10);
const iso = ms => new Date(ms).toISOString().replace(/\.\d{3}Z$/,'Z');
const addDays = (d,n) => iso(Date.parse(d+'T12:00:00Z')+86400000*n).slice(0,10);
const pad = n => String(n).padStart(2,'0');
const unique = (items,key) => [...new Map(items.map(item=>[key(item),item])).values()];
const ordered = (a,b) => a.start.localeCompare(b.start);
const text = str => String(str||'').replace(/\s+/g,' ').trim().slice(0,120);
const eventType = /\b(?:[\w'-]+ Hours?|(?:Chapter End|Live|Finale|End|Special|Launch|Community) Event|Community Day|Golden Week|Sprite (?:Returns?|Variants?|Rotation)|[a-z]+fest|Fortnitemares|Finale|Festival|Concert)\b/i;
const hours = /\b(?:infinite|power|treasure) hours?\b/i;
const nameOf = title => text(title.match(hours)?.[0]||title.replace(/^Fortnite\s+/i,'')
  .replace(/\s*[·|–-]\s*(?:Round|Session|Window)\s*#?\d+.*$/i,'')
  .replace(/\s+(?:(?:this|on)\s+)?(?:Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday)\b.*$/i,'')
  .replace(/\s*[-–|·]\s*(?:[a-z]+\s+\d|\d{1,2}\/\d).*$/i,''));

function time(value){
  if(typeof value!=='string'||!/(?:Z|[+-]\d\d:\d\d)$/.test(value)||!Number.isFinite(Date.parse(value)))throw Error('Invalid timestamp');
  return iso(value);
}
function etInstant(date,hm){
  // Both Eastern offsets are checked against the IANA rules. Skip gaps and ambiguous clocks.
  const candidates=[4,5].map(offset=>iso(Date.parse(date+'T'+hm+':00Z')+offset*3600000))
    .filter(stamp=>local(stamp)===date+' '+hm);
  return candidates.length===1?candidates[0]:null;
}
function dayInText(str,anchor){
  const m=str.match(/\b(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\.? (\d{1,2})(?:st|nd|rd|th)?\b(?:,? (\d{4}))?/i);
  const n=str.match(/\b(\d{1,2})\/(\d{1,2})(?:\/(\d{4}))?\b/);
  if(!m&&!n)return null;
  const month=m?'jan feb mar apr may jun jul aug sep oct nov dec'.split(' ').indexOf(m[1].toLowerCase())+1:+n[1];
  const parts=m||n, year=+anchor.slice(0,4);
  return (parts[3]?[+parts[3]]:[year-1,year,year+1])
    .map(y=>y+'-'+pad(month)+'-'+pad(+parts[2]))
    .find(d=>d>=addDays(anchor,-14)&&d<=addDays(anchor,180)&&Number.isFinite(Date.parse(d))&&iso(d).startsWith(d))||null;
}
function ranges(str){
  const expression=/\b(1[0-2]|[1-9])(?::([0-5]\d))?\s*(?:(am|pm)\s*(?:ET)?)?\s*(?:[-–—]|to)\s*(1[0-2]|[1-9])(?::([0-5]\d))?\s*(am|pm)\s+ET\b/gi;
  const hm=(h,min,ampm)=>pad(+h%12+(/pm/i.test(ampm)?12:0))+':'+(min||'00');
  return Array.from(str.matchAll(expression),m=>[hm(m[1],m[2],m[3]||m[6]),hm(m[4],m[5],m[6])]);
}
function newsRows(raw,old,today){
  const cards=raw?.data?.motds;
  if(!Array.isArray(cards)||!cards.length||!cards.every(c=>c&&typeof c.title==='string'))throw Error('Missing BR news');
  const items=[];
  for(const c of cards){
    if(c.hidden)continue;
    const title=text(c.title), body=String(c.body||'').slice(0,1400), full=title+' '+body;
    const times=ranges(full);
    const datedLaunch=dayInText(title,today)&&!/\b(shop|outfits?|bundle|cosmetics?|tournament|cup)\b/i.test(title);
    if(!eventType.test(title)&&!times.length&&!datedLaunch&&!/\b(?:live event|community day|infinite hours?|sprites? return|new sprites?)\b/i.test(body))continue;
    const id=createHash('sha256').update((c.id||'')+'|'+title).digest('hex').slice(0,20);
    const prior=old.find(row=>row.id===id);
    // A feed-wide modification date changes on unrelated posts. Anchor relative words once.
    const anchor=prior?.anchor||today;
    const weekday=full.match(/\b(Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday)\b/i)?.[0];
    const wd=weekday?'sun mon tue wed thu fri sat'.split(' ').indexOf(weekday.toLowerCase().slice(0,3)):-1;
    const date=dayInText(full,anchor);
    const until=date||addDays(anchor,wd<0?6:(wd-new Date(anchor+'T12:00:00Z').getUTCDay()+7)%7);
    const status=/\bcancell?ed\b|\bcancellation\b/i.test(full)?'cancelled':/\bpostponed\b|\bdelayed\b/i.test(full)?'pending':'announced';
    items.push({id,name:nameOf(title),anchor,date,until,weekday:wd,status,times});
  }
  // News rotates out before events start. A changed version of a card wins.
  return unique([...old.filter(p=>p.until>=addDays(today,-1)),...items],p=>p.id);
}
function calendarRows(raw,previous,now){
  if(typeof raw!=='string')throw Error('No calendar');
  const rows=[];
  let calendars=0;
  for(const link of raw.matchAll(/href=["']data:text\/calendar[^,"']*,([^"']+)["']/gi)){
    const ics=decodeURIComponent(link[1]).replace(/\r?\n[ \t]/g,'');
    if(!ics.includes('BEGIN:VEVENT')||!ics.includes('END:VEVENT'))continue;
    const field=k=>ics.match(new RegExp('^'+k+'(?:;[^:]*)?:(.*)$','mi'))?.[1]?.trim()||'';
    const name=nameOf(field('SUMMARY'));
    calendars++;
    if(!name||/\b(?:activate|claim|deadline|reminder|shop access|login reward)\b/i.test(name))continue;
    if(!/^(?:CONFIRMED|CANCELLED|TENTATIVE)$/.test(field('STATUS'))&&!eventType.test(name))continue;
    const timestamp=k=>time(field(k).replace(/^(\d{4})(\d\d)(\d\d)T(\d\d)(\d\d)(\d\d)Z$/,'$1-$2-$3T$4:$5:$6Z'));
    const start=timestamp('DTSTART'),end=timestamp('DTEND');
    if(start>=end)throw Error('Bad calendar range');
    rows.push({name,start,end,status:field('STATUS')});
  }
  if(!calendars)throw Error('No readable event calendars');
  // Calendar widgets rotate out too. A new listing for the same day replaces
  // the whole set, including changed times and explicit cancellations.
  const retained=previous.filter(p=>p.end>now&&!rows.some(x=>x.name===p.name&&day(x.start)===day(p.start)));
  return unique([...retained,...rows],x=>x.name+'|'+x.start).sort(ordered);
}
function spriteRows(raw,now){
  const {rotations,upcoming}=raw?.data||{};
  if(!Array.isArray(rotations)||!rotations.length||!Array.isArray(upcoming))throw Error('Missing Sprite season');
  const drops=[];
  for(const r of rotations){
    if(!Array.isArray(r.sprites)||typeof r.enabledForRelease!=='boolean')throw Error('Invalid rotation');
    if(!r.enabledForRelease||(!r.active&&!r.comingSoon))continue;
    const names=r.sprites.filter(s=>s.fromPreviousSeason===true).map(s=>text(s.name).replace(/ Sprite$/i,'')).filter(Boolean);
    if(!names.length)continue;
    const start=time(r.arrivesAt),end=time(r.leavesAt);
    if(end<=start)throw Error('Invalid rotation date');
    if(end>now)drops.push({kind:'return',name:'Returning Sprites',start,end,note:[...new Set(names)].join(', ')});
  }
  const groups=new Map();
  for(const r of upcoming){
    if(r.announced!==true||!['sprite','variant'].includes(r.kind))continue;
    if(!r.id)throw Error('Missing announcement ID');
    const start=time(r.arrivesAt),key=r.kind+start;
    if(start<=now)continue;
    if(!groups.has(key))groups.set(key,{kind:r.kind,start,ids:new Set()});
    groups.get(key).ids.add(r.id);
  }
  for(const {kind,start,ids} of groups.values()){
    const n=ids.size;
    const name=kind==='sprite'?(n===1?'Mystery Sprite':n+' mystery Sprites'):(n===1?'New Sprite variant':n+' new Sprite variants');
    drops.push({kind,name,start});
  }
  return unique(drops,p=>p.kind+p.start+p.name).sort(ordered);
}
function windowFor(date,[from,to],name){
  const start=etInstant(date,from),end=etInstant(to<from?addDays(date,1):date,to);
  if(!start||!end||start>=end||Date.parse(end)-Date.parse(start)>12*3600000)return null;
  return {name,start,end};
}

function reconcile(base,calendar,news,today){
  const slots=[],notices=[];
  const key=(name,date)=>name.toLowerCase()+'|'+date;
  const groups=new Map();
  function group(name,date){
    const k=key(name,date);
    if(!groups.has(k))groups.set(k,{name,date,manual:[],calendar:[]});
    return groups.get(k);
  }
  for(const p of base.powerHours||[])group(p.name,day(p.start)).manual.push(p);
  for(const p of calendar)group(p.name,day(p.start)).calendar.push(p);
  for(const n of news){
    if(n.until<addDays(today,-1))continue;
    // Only use a weekday when an independent dated entry places the event there.
    const match=n.date?group(n.name,n.date):[...groups.values()].find(g=>g.name.toLowerCase()===n.name.toLowerCase()&&
       g.date>=n.anchor&&g.date<=n.until&&(n.weekday<0||g.date===n.until));
    if(match)match.post=n;
    else if(n.until>=today)group(n.name,null).post=n;
  }
  for(const {name,date,manual,calendar,post} of groups.values()){
    if(date&&date<addDays(today,-1))continue;
    const notice=note=>notices.push({name,date,note,expires:date||post.until});
    if(post?.status==='cancelled'){notice('Cancelled');continue;}
    if(post?.status==='pending'){notice('Postponed · awaiting confirmation');continue;}
    if(!date){notice('Announced · date and time pending');continue;}
    const reported=(post?.times||[]).map(pair=>windowFor(date,pair,name)).filter(Boolean);
    const listed=calendar.filter(p=>p.status==='CONFIRMED');
    const matches=(a,b)=>a.start===b.start&&a.end===b.end;
    const cancelled=calendar.filter(p=>p.status==='CANCELLED');
    const pool=listed.length?listed:reported.length?reported:manual;
    let pending=!pool.length;
    for(const p of pool){
      if(cancelled.some(q=>q.start===p.start))continue;
      const reviewed=manual.find(q=>matches(q,p));
      if((listed.length&&reported.length&&!reported.some(q=>matches(p,q)))||
        (!reviewed&&!reported.length)||(!listed.length&&!manual.length&&!post?.date)){
        pending=true;continue;
      }
      slots.push({name,start:p.start,end:p.end,...(reviewed?.note?{note:reviewed.note}:{})});
    }
    if(cancelled.length)notice('A session was cancelled');
    else if(pending||reported.some(q=>!pool.some(p=>matches(p,q))))notice('Announced · time awaiting confirmation');
  }
  return {slots:unique(slots,p=>key(p.name,p.start)+'|'+p.end).sort(ordered),notices};
}

export function buildFeed({now,base,previous,news,calendar,sprites}){
  const checkedAt=time(now),today=day(checkedAt);
  const checks={};
  let successes=0;
  function read(key,parse){
    try{
      const rows=parse();
      successes++;
      checks[key]=checkedAt;
      return rows;
    }catch{
      checks[key]=previous?.checks?.[key]||null;
      return previous?.[key==='sprites'?'drops':key]||[];
    }
  }
  const posts=read('news',()=>newsRows(news,previous?.news||[],today));
  const windows=read('calendar',()=>calendarRows(calendar,previous?.calendar||[],checkedAt));
  const drops=read('sprites',()=>spriteRows(sprites,checkedAt));
  if(!successes)throw Error('No working event sources. Keeping the last schedule.');
  return {version:1,checkedAt,checks,...reconcile(base,windows,posts,today),drops,news:posts,calendar:windows};
}

async function download(key){
  const res=await fetch(urls[key],{headers:{'User-Agent':'MoonlitDrop-Events/1.0','Accept-Language':'en-US'},
    signal:AbortSignal.timeout(18000),redirect:'error',credentials:'omit'});
  if(!res.ok)throw Error('HTTP '+res.status);
  const data=await res.text();
  if(data.length>2000000)throw Error('Unexpected response size');
  return key==='calendar'?data:JSON.parse(data);
}
async function main(){
  const target=resolve('island/data/event-feed.json');
  const previous=existsSync(target)?JSON.parse(readFileSync(target,'utf8')):null;
  const base=JSON.parse(readFileSync('island/data/events.json','utf8'));
  const sources={};
  await Promise.all(Object.keys(urls).map(async key=>{
    try{sources[key]=await download(key);}
    catch(err){console.warn(key+' unavailable: '+(err.cause?.code||err.message));}
  }));
  const result=buildFeed({now:iso(Date.now()),base,previous,...sources});
  const stale=Object.keys(urls).filter(k=>result.checks[k]!==result.checkedAt);
  if(stale.length)console.warn('::warning::Using saved data for '+stale.join(', '));
  writeFileSync(target+'.tmp',JSON.stringify(result,null,2)+'\n');
  renameSync(target+'.tmp',target);
  console.log(result.checkedAt, result.slots.length+' sessions, '+result.notices.length+' notices, '+result.drops.length+' Sprite dates');
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url))await main();
