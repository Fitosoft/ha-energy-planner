import { number } from './inputs.mjs';
import { localParts } from './time.mjs';

const priceId = 'sensor.awattar_sunny_feed_in_price';
const problemId = 'binary_sensor.awattar_sunny_update_problem';

export function validateSunnyHorizon(tariff, start, end, zone) {
  number(tariff.eurPerKwh, 'SUNNY-Einspeisevergütung');
  const months = [...new Set([start, end - 1].map(t => localParts(t, zone).date.slice(0, 7)))];
  if (months.some(month => month !== tariff.validMonth)) {
    throw Error(`SUNNY-Einspeisevergütung für den Planungshorizont ${months.join(' bis ')} fehlt (Sensor-Monat: ${tariff.validMonth ?? 'unbekannt'}). Wirtschaftliche Planung ausgesetzt.`);
  }
}

export async function readSunnyTariff(readState, start, end, zone) {
  const [price, monitor] = await Promise.all([
    readState(priceId).catch(error => { throw Error('SUNNY-Einspeisevergütung konnte nicht aus HA gelesen werden', { cause: error }); }),
    readState(problemId).catch(() => null)
  ]);
  const a = price?.attributes;
  if (a?.unit_of_measurement !== 'EUR/kWh' || typeof price.state !== 'string' ||
      !/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(price.state.trim())) {
    throw Error('SUNNY-Einspeisevergütung fehlt oder ist ungültig (EUR/kWh erforderlich).');
  }
  const { valid_month: validMonth, last_successful_update: lastSuccessfulUpdate } = a;
  if (typeof lastSuccessfulUpdate !== 'string' || !/(Z|[+-]\d{2}:\d{2})$/i.test(lastSuccessfulUpdate) || !Number.isFinite(Date.parse(lastSuccessfulUpdate))) {
    throw Error('SUNNY-Zeitstempel des letzten erfolgreichen Abrufs fehlt oder ist ungültig.');
  }
  const problem = {
    entity: problemId,
    state: monitor?.state ?? 'unavailable',
    lastAttempt: monitor?.attributes?.last_attempt ?? null,
    lastAttemptResult: monitor?.attributes?.last_attempt_result ?? null
  };
  const warning = problem.state === 'off' ? null : problem.state === 'on'
    ? 'SUNNY-Monitor meldet ein Aktualisierungsproblem. Der bestätigte Monatswert wird verwendet.'
    : 'SUNNY-Monitorstatus fehlt oder ist unbekannt. Der bestätigte Monatswert wird verwendet.';
  const tariff = { eurPerKwh: Number(price.state), validMonth, lastSuccessfulUpdate, source: priceId, problem, warning };
  validateSunnyHorizon(tariff, start, end, zone);
  return tariff;
}
