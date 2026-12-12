import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { awattar, solcast, resample, fresh, number } from './inputs.mjs';
import { makeSlots, recommend } from './model.mjs';
import { collect } from './sources.mjs';
import { markdown, html } from './report.mjs';
import { refreshProfiles } from './profiles.mjs';
import { solarComparison } from './solar-comparison.mjs';
import { scenarioId, suggestedScenario } from './decisions.mjs';
import { validateSunnyHorizon } from './energy.mjs';
import { recommendRisk } from './risk.mjs';

export function plan(config, snapshot, demo = false) {
  const exportTariff = Object.hasOwn(snapshot, 'exportTariff') ? snapshot.exportTariff
    : { eurPerKwh: config.exportEurPerKwh, source: 'Beispielkonfiguration' };
  if (exportTariff?.source === 'sensor.awattar_sunny_feed_in_price') {
    validateSunnyHorizon(exportTariff, snapshot.start, snapshot.end, config.timeZone);
  }
  config = { ...config, exportEurPerKwh: number(exportTariff?.eurPerKwh, 'Einspeisevergütung') };
  const now = Date.parse(snapshot.generatedAt);
  fresh(snapshot.marketFetchedAt, now, 4, 'Preise');
  fresh(snapshot.solarFetchedAt, now, 24, 'PV-Prognose');
  number(snapshot.initialSoc, 'Hausbatterie-SOC', 0, 100);
  const prices = resample(awattar(snapshot.market, Object.hasOwn(snapshot, 'tariff') ? snapshot.tariff : config.tariff), snapshot.start, snapshot.end, 'Strompreis');
  const pv = resample(solcast(snapshot.solar), snapshot.start, snapshot.end, 'PV');
  if(config.pvStrategy!==undefined&&!['p50','price_risk'].includes(config.pvStrategy))throw Error('Unbekannte PV-Strategie');
  const pvCases=config.pvStrategy==='price_risk'?[['P10','pv_estimate10'],['P50','pv_estimate'],['P90','pv_estimate90']].map(([name,field])=>({name,values:resample(solcast(snapshot.solar,field),snapshot.start,snapshot.end,name)})):null;
  const report = { demo, generatedAt: snapshot.generatedAt, start: snapshot.start, end: snapshot.end,
    defaultZoe: snapshot.defaultZoe, initialSoc: snapshot.initialSoc, exportTariff,
    warnings: [...(exportTariff.warning ? [exportTariff.warning] : []), ...(snapshot.warnings ?? []), ...(config.assumptions ?? [])], scenarios: [], pvComparison:solarComparison(config,snapshot) };
  for (const withZoe of [false, true]) for (const withLaundry of [false, true]) {
    const name = `${withZoe ? 'Mit' : 'Ohne'} Zoe · ${withLaundry ? 'zwei zusätzliche Waschladungen' : 'ohne zusätzliche Wäsche'}`;
    try {
      const slots = makeSlots(config, snapshot, snapshot.start, snapshot.end, prices, pv, withZoe, withLaundry);
      const result=pvCases?recommendRisk(pvCases.map(c=>({name:c.name,slots:slots.map((s,i)=>({...s,pvKwh:c.values[i]/4}))})),config,snapshot.initialSoc):recommend(slots, config, snapshot.initialSoc);
      report.scenarios.push({ id:scenarioId({withZoe,withLaundry}), name, withZoe, withLaundry, plan: result });
    } catch (e) { report.scenarios.push({ id:scenarioId({withZoe,withLaundry}), name, withZoe, withLaundry, error: e.message }); }
  }
  report.warnings.push(`Wäsche-Szenario: zwei zusätzliche Ladungen, je ${config.laundry.cycleKwh ?? '?'} kWh und ${config.laundry.durationMinutes ?? '?'} Minuten. Vorläufige Annahme, nicht gemessen; bereits im Grundprofil enthaltene Wäsche bleibt enthalten.`);
  if(config.temporaryLoads?.length)report.warnings.push('Temporäre Zusatzlasten sind separat eingerechnet; betroffene Stunden werden beim Profil-Lernen ausgeschlossen. Offene Endzeit gilt bis zur ausdrücklich erfassten Beendigung.');
  report.suggestedScenarioId=suggestedScenario(report);
  if(pvCases)report.warnings.push('Preisrisiko-Abwägung über P10/P50/P90; zentrale Diagramme und Stromsalden zeigen P50. Ein Vorschlag kann dort Mehrkosten als Absicherung gegen andere PV-Verläufe haben. End-SOC außerhalb des Horizonts bleibt unbewertet; reale Kosten und Verluste können abweichen.');
  return report;
}
async function main() {
  const [command, configFile = 'local/config.json', inputFile] = process.argv.slice(2);
  if (!['demo', 'collect', 'plan', 'profiles'].includes(command)) throw Error('Aufruf: node src/cli.mjs demo | collect [config] | plan [config] [snapshot] | profiles [config] [history]');
  if (command === 'profiles') {
    const config = JSON.parse(await readFile(configFile, 'utf8'));
    const history = JSON.parse(await readFile(inputFile ?? 'local/profile-history.json', 'utf8'));
    const result = refreshProfiles(history, Date.now(), config.profiles, config.timeZone, config.temporaryLoads);
    await mkdir('output', { recursive: true });
    const prefix = `output/profile-${result.generatedAt.replace(/[:.]/g, '-')}`;
    await writeFile(`${prefix}.json`, JSON.stringify(result, null, 2));
    await writeFile(`${prefix}-config.json`, JSON.stringify({ ...config, profiles: result.profiles }, null, 2));
    console.log(`Aktualisiertes Profil zur Prüfung: ${prefix}-config.json`);
    return;
  }
  let config, snapshot;
  if (command === 'demo') {
    ({ config, snapshot } = await import('../examples/demo.mjs').then(m => m.demo()));
  } else {
    config = JSON.parse(await readFile(configFile, 'utf8'));
    snapshot = inputFile ? JSON.parse(await readFile(inputFile, 'utf8')) : await collect(config);
  }
  const id = snapshot.generatedAt.replace(/[:.]/g, '-');
  await mkdir('output', { recursive: true });
  const prefix = `output/${command === 'demo' ? 'demo-' : ''}${id}`;
  await writeFile(`${prefix}-input.json`, JSON.stringify(snapshot, null, 2));
  if (command === 'collect') { console.log(`Eingaben gespeichert: ${prefix}-input.json`); return; }
  const report = plan(config, snapshot, command === 'demo');
  await writeFile(`${prefix}-config.json`, JSON.stringify({ ...config, ...(Object.hasOwn(snapshot, 'tariff') ? { tariff: snapshot.tariff } : {}), exportTariff: report.exportTariff, exportEurPerKwh: report.exportTariff.eurPerKwh }, null, 2));
  await writeFile(`${prefix}-plan.json`, JSON.stringify(report, null, 2));
  await writeFile(`${prefix}-bericht.md`, markdown(report, config));
  await writeFile(`${prefix}-bericht.html`, html(report, config));
  console.log(`Bericht: ${prefix}-bericht.html`);
  if (report.scenarios.some(s => s.error)) process.exitCode = 2;
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch(e => { console.error(`Planung abgebrochen: ${e.message}`); process.exitCode = 1; });
}
