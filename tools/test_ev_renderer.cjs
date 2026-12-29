// Run: node --test tools/test_ev_renderer.cjs
// Informational renderer only; synthetic estimates, never generate or purchase tickets.
const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const html = fs.readFileSync(process.env.TEST_INDEX_HTML || path.join(__dirname, '../index.html'), 'utf8');
const start = html.indexOf('function renderEV(){');
const end = html.indexOf('// ---- 今日數學模型預測', start);
assert.ok(start >= 0 && end > start);
const source = html.slice(start, end);
const scripts = [...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)];
test('full page inline scripts parse', () => {
  assert.equal(scripts.length, 2);
  scripts.forEach(s => new vm.Script(s[1]));
});
function render(ret, {carry = false, game = 'lotto', pop = false} = {}) {
  const nodes = Object.fromEntries(['evBox','evMeta','evHead','evBar','evLine','evBody','evKelly','evLog','target'].map(k=>[k,{hidden:true,innerHTML:'',textContent:'',className:''}]));
  let calls = 0;
  const price = 100;
  const e = ret === null ? null : {
    id: game, price, ret, ev: price*ret, base: 35, baseRet:.35, pool:100000000,
    poolSrc:'官方', lastWinners:0, breakeven:200000000,
    sec:carry ? {pool:2000000,carry:1000000,streak:2,typical:1000000}:null,
    table:[{name:'頭獎',p:.01,net:ret*50*100},{name:'貳獎',p:.1,net:ret*50*10}],
    evLeast:ret*100, evMost:ret*100, jpLeast:1000, jpMost:1000, jpAvg:1000, pOther:.1,
  };
  const context = {
    $:k=>nodes[k], cur:game, GAMES:{[game]:{name:'測試'}}, latest:{[game]:{evd:{}}},
    popData:()=>pop?{w:[]}:null, evCalc:()=>e, offJackpot:()=>0, evbtOf:()=>null,
    d539Rule:()=>({jp:10,cap:100,fromData:false}), money:n=>String(n), oneIn:()=> '測試機率', pct:n=>String(n), PARI:{[game]:[]},
    aiData:{[game]:{evLog:[{afterPeriod:101,ret:.6,madeAt:'2026-12-28T01:00:00Z'}]}},
    store:()=>calls++, renderAvoid:()=>calls++, run:()=>calls++,
  };
  vm.runInNewContext(source+'\nrenderEV();',context);
  return {nodes,calls};
}
const cases = [
  [1.01,false,'高於','101.0%'], [1,false,'等於','100.0%'],
  [.999,false,'低於','99.9%'], [.99999,false,'低於','略低於 100%'],
  [1.00001,false,'高於','略高於 100%'], [.6,true,'低於','60.0%'], [.6,false,'低於','60.0%']
];
for (const [ret,carry,compare,percent] of cases) test('neutral estimate ' + ret + ' carry=' + carry, () => {
  const {nodes:n,calls} = render(ret,{carry});
  assert.equal(n.evBox.hidden,false);
  assert.match(n.evHead.innerHTML,new RegExp('估計平均回報'+compare+'票價'));
  assert.ok(n.evHead.innerHTML.includes(percent));
  assert.match(n.evKelly.textContent,new RegExp('估計'+compare+'票價'));
  assert.match(n.evKelly.textContent,/不是投注比例建議/);
  assert.equal(n.evKelly.className,'ev-kelly');
  assert.equal(n.evKelly.innerHTML,'');
  assert.doesNotMatch(n.evBody.innerHTML+n.evHead.innerHTML,/套利時機|建議：可將選號|每注平均拿回仍然少於票價|ev-tag good/);
  if(carry) assert.match(n.evBody.innerHTML,/獎池累積不會提高中獎機率/);
  assert.equal(calls,0);
  assert.equal(n.evLog.innerHTML,'<span class="lbl">每晚排程記錄的期望值：</span><span class="chip" title="2026-12-28">第 102 期 60%</span>');
});
test('missing estimate remains hidden', () => {
  const {nodes:n,calls} = render(null);
  assert.equal(n.evBox.hidden,true);
  assert.equal(n.evHead.innerHTML,''); assert.equal(calls,0);
});
test('non-carrying game and popularity detail are informational', () => {
  const {nodes:n,calls} = render(.6,{game:'d539',pop:true});
  assert.match(n.evLine.innerHTML,/不會累積/);
  assert.match(n.evBody.innerHTML,/不改變每注中獎機率/);
  assert.match(n.evBody.innerHTML,/長期平均估計，不代表這一注會回本/);
  assert.equal(calls,0);
});
test('removed return-panel strategy switch and unsupported adjacent claim', () => {
  assert.ok(html.includes('aria-label="每注平均回報估計"'));
  assert.doesNotMatch(html,/evSwitchTier2|斷崖套利|凱利動態決策面板|絕佳套利時機/);
});
