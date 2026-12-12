import {test} from 'node:test';
import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';

const sync = new URL('./sync_events.mjs', import.meta.url);
const buildFeed = existsSync(sync) ? (await import(sync)).buildFeed : undefined;
const now = '2026-12-12T15:00:00Z';
const msg = (title='Infinite Hours This Saturday', body='From 2-4 PM ET and 9-11 PM ET!', extra={}) =>
  ({data:{date:now,motds:[{id:'abc',title,body,...extra}]}});
const item = (name, start, end, status='CONFIRMED') => {
  const fields = ['BEGIN:VCALENDAR','BEGIN:VEVENT','SUMMARY:Fortnite '+name,'DTSTART:'+start,'DTEND:'+end,
    'STATUS:'+status,'END:VEVENT','END:VCALENDAR'];
  return '<a href="data:text/calendar;charset=utf-8,'+encodeURIComponent(fields.join('\r\n'))+'">Save</a>';
};
const first = item('Infinite Hours · Round 1','20261212T190000Z','20261212T210000Z');
const second = item('Infinite Hours · Round 2','20261213T020000Z','20261213T040000Z');
const reward = item('Activate Pirate Shop Access','20261215T234500Z','20261216T000000Z','');
const drop = (id,kind='sprite')=>({id,kind,announced:true,arrivesAt:'2026-12-17T07:00:00Z',leavesAt:'2027-03-04T07:00:00Z'});
const returning = {flag:'Rotation_01',enabledForRelease:true,comingSoon:true,active:false,
  arrivesAt:'2026-12-12T19:00:00Z',leavesAt:'2027-01-08T07:00:00Z',
  sprites:[{name:'Seven Sprite',fromPreviousSeason:true},{name:'Aura Sprite',fromPreviousSeason:true}]};
const sprites = {data:{rotations:[returning,{...returning,flag:'future',enabledForRelease:false,sprites:[{name:'Private',fromPreviousSeason:true}]}],
  upcoming:[drop('a'),drop('a'),drop('b'),drop('v','variant'),{...drop('c'),announced:false}]}};
const make = (changes={})=>{
  assert.equal(typeof buildFeed,'function','hourly event builder is missing');
  return buildFeed({now,base:{},sprites,calendar:first+second+reward,news:msg(),...changes});
};

test('both rounds agree with ET and remain distinct across UTC midnight',()=>{
  const result=make({calendar:first+first+second+reward});
  assert.deepEqual(result.slots.map(e=>[e.name,e.start,e.end]),[
    ['Infinite Hours','2026-12-12T19:00:00Z','2026-12-12T21:00:00Z'],
    ['Infinite Hours','2026-12-13T02:00:00Z','2026-12-13T04:00:00Z']]);
  assert.deepEqual(result.notices,[]);
});
test('only announced Sprite drops are grouped, separate from known returning families',()=>{
  const r=make();
  assert.deepEqual(r.drops.map(d=>[d.kind,d.name,d.start]),[
    ['return','Returning Sprites','2026-12-12T19:00:00Z'],
    ['sprite','2 mystery Sprites','2026-12-17T07:00:00Z'],
    ['variant','New Sprite variant','2026-12-17T07:00:00Z']]);
  assert.match(r.drops[0].note,/Seven.*Aura/);
  assert.doesNotMatch(JSON.stringify(r.drops),/Private/);
  assert.equal(r.drops[0].end,'2027-01-08T07:00:00Z');
  for(const key of ['returns','settings','got','sprites'])assert.equal(key in r,false);
});
test('an explicit news date can schedule a nonstandard window without a fan calendar',()=>{
  const r=make({news:msg('Final Treasure Hours - December 5','From 11:20am ET - 1:20pm ET'),
    now:'2026-12-02T12:00:00Z',calendar:null});
  assert.deepEqual(r.slots.map(x=>[x.start,x.end]),[['2026-12-05T16:20:00Z','2026-12-05T18:20:00Z']]);
});
test('summer ET uses daylight time and spans local midnight correctly',()=>{
  const r=make({news:msg('Power Hour - July 4','11 PM ET to 1 AM ET'),
    now:'2027-07-02T15:00:00Z',calendar:null});
  assert.deepEqual(r.slots.map(x=>[x.start,x.end]),[['2027-07-05T03:00:00Z','2027-07-05T05:00:00Z']]);
});
test('a date without an end time is visible, never a manufactured duration',()=>{
  const r=make({calendar:reward,news:msg('Chapter End Event on Saturday, 12/19','Pre-show 1:20 PM ET and finale at 2 PM ET')});
  assert.equal(r.slots.length,0);
  assert.equal(r.notices[0].date,'2026-12-19');
  assert.match(r.notices[0].name,/Chapter End Event/);
});
test('a relative announcement or lone community calendar needs confirmation',()=>{
  const r=make({calendar:reward});
  assert.equal(r.slots.length,0);
  assert.match(r.notices[0].name,/Infinite Hours/);
  const c=make({news:msg('New Outfit','In the shop')});
  assert.equal(c.slots.length,0);
  assert.equal(c.notices.length,1);
});
test('the same Saturday card cannot roll forward a week when other news changes',()=>{
  const r=make();
  const next=make({now:'2026-12-19T10:00:00Z',previous:r,news:{data:{...msg().data,date:'2026-12-19T09:00:00Z'}},
    calendar:first.replaceAll('1212T','1219T')+second.replaceAll('1213T','1220T')});
  assert.deepEqual(next.slots,[]);
});
test('moved windows replace old ones and conflicts suspend the countdown',()=>{
  const previous=make();
  const base={powerHours:previous.slots,returns:{forms:[]}};
  const calendar=item('Infinite Hours · Round 1','20261212T200000Z','20261212T220000Z')+second;
  const conflict=make({previous,base,calendar});
  assert.equal(conflict.slots.some(p=>p.start==='2026-12-12T19:00:00Z'),false);
  assert.match(conflict.notices[0].note,/confirm|recheck/i);
  const moved=make({previous:conflict,base,calendar,news:msg(undefined,'3-5 PM ET and 9-11 PM ET')});
  assert.deepEqual(moved.slots.map(p=>p.start),['2026-12-12T20:00:00Z','2026-12-13T02:00:00Z']);
});
test('an explicit cancellation suppresses even the bundled fallback',()=>{
  const previous=make();
  const r=make({previous,base:{powerHours:previous.slots},news:msg('Infinite Hours This Saturday','Both sessions have been canceled.')});
  assert.equal(r.slots.length,0);
  assert.match(r.notices[0].note,/cancel/i);
});
test('if a feed disappears its last good records and check time survive, without faking a success',()=>{
  const previous=make();
  const r=make({now:'2026-12-12T16:00:00Z',previous,calendar:'<html>Error</html>',sprites:{data:{rotations:[],upcoming:[]}}});
  assert.deepEqual(r.drops,previous.drops);
  assert.deepEqual(r.slots,previous.slots);
  assert.equal(r.checks.calendar,now);assert.equal(r.checks.sprites,now);
  assert.equal(r.checks.news,'2026-12-12T16:00:00Z');
  assert.throws(()=>make({previous,calendar:null,news:{},sprites:null}),/no.*source/i);
});
test('hidden news, expired events and rewards do not fill the schedule',()=>{
  const r=make({news:msg(undefined,undefined,{hidden:true}),calendar:reward,now:'2027-03-08T03:00:00Z'});
  assert.deepEqual([r.slots,r.notices,r.drops],[[],[],[]]);
});
test('a dated season announcement with a unique name appears without a countdown',()=>{
  const r=make({now:'2026-10-31T15:00:00Z',calendar:reward,news:msg('Treasure Hunters - November 1','The next season arrives in Battle Royale.')});
  assert.equal(r.notices[0]?.date,'2026-11-01');
  assert.equal(r.slots.length,0);
});
test('an overlapping unrelated event with the same hours has its own entry',()=>{
  const news=msg();
  news.data.motds.push({id:'def',title:'Community Day - December 12',body:'From 2-4 PM ET.'});
  const r=make({news});
  assert.deepEqual(r.slots.map(s=>s.name),['Infinite Hours','Community Day','Infinite Hours']);
});
test('yesterday’s session can still be live across midnight even when the card rotates out',()=>{
  const before=make({now:'2027-07-04T19:00:00Z',news:msg('Power Hour - July 4','11 PM ET to 1 AM ET'),calendar:reward});
  const after=make({previous:before,now:'2027-07-05T04:40:00Z',news:msg('Outfit','New'),calendar:reward});
  assert.deepEqual(after.slots,before.slots);
});
test('rotating a post off the news page keeps its dates until expiry',()=>{
  const before=make();
  const after=make({previous:before,now:'2026-12-12T16:00:00Z',news:msg('Outfit','New'),calendar:reward});
  assert.deepEqual(after.slots,before.slots);
});
test('a cancellation is not resurrected by a later unrelated calendar refresh',()=>{
  const base={powerHours:make().slots};
  const r=make({base,calendar:first.replace('CONFIRMED','CANCELLED')+second});
  const refreshed=make({base,previous:r,calendar:reward});
  assert.deepEqual(refreshed.slots.map(s=>s.start),['2026-12-13T02:00:00Z']);
});
test('a changed session on a relative post can never restore the superseded reviewed time',()=>{
  const base={powerHours:make().slots};
  const r=make({base,calendar:reward,news:msg(undefined,'3-5 PM ET and 9-11 PM ET')});
  assert.deepEqual(r.slots.map(s=>s.start),['2026-12-12T20:00:00Z','2026-12-13T02:00:00Z']);
});
test('an out-of-date weekend notice has a real expiry even if the browser remains offline',()=>{
  const r=make({calendar:reward});
  assert.equal(r.notices[0]?.expires,'2026-12-12');
});
