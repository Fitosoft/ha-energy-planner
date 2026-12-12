import test from 'node:test';
import assert from 'node:assert/strict';
import * as energy from '../src/energy.mjs';
const start=Date.parse('2026-12-29T20:15:00+01:00');
const end=Date.parse('2027-01-01T00:00:00+01:00');
const updated='2026-12-29T09:30:01+01:00';
const read=(state='0.23781',month='2026-12',problem='off')=>async id=>id.startsWith('sensor.')
  ? {state,attributes:{valid_month:month,last_successful_update:updated,unit_of_measurement:'EUR/kWh'}}
  : {state:problem,attributes:{last_attempt:updated,last_attempt_result:problem==='on'?'error':'ok'}};
for(const value of ['0.23781','0','-0.01'])test('SUNNY preserves price '+value,async()=>{
 const t=await energy.readSunnyTariff(read(value),start,end,'Europe/Vienna');
 assert.equal(t.eurPerKwh,Number(value));assert.equal(t.validMonth,'2026-12');assert.equal(t.lastSuccessfulUpdate,updated);assert.equal(t.problem.state,'off');assert.equal(t.warning,null);
});
test('SUNNY warns and retains a confirmed current-month price after a fetch error',async()=>{
 const t=await energy.readSunnyTariff(read('0.23781','2026-12','on'),start,end,'Europe/Vienna');
 assert.equal(t.eurPerKwh,.23781);assert.equal(t.problem.lastAttemptResult,'error');assert.match(t.warning,/SUNNY/);
});
test('SUNNY rejects unavailable, blank, nonnumeric or wrong-month prices',async()=>{
 for(const source of [read('unavailable'),read(' '),read('Infinity'),read('0.23781','2026-11'),read('0.23781','')])await assert.rejects(energy.readSunnyTariff(source,start,end,'Europe/Vienna'),/SUNNY/);
});
test('SUNNY accepts midnight as exclusive end but never prices January with December tariff',async()=>{
 await assert.rejects(energy.readSunnyTariff(read(),start,end+900000,'Europe/Vienna'),/2027-01/);
});
