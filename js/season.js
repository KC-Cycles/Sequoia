// Season: where today falls on the road to a race, and what lifting should look like at that point.
// Pure functions, covered by tests/season.test.js. The race and its dates are personal, so they arrive
// with the private data and are never written in this file.

const DAY = 864e5;
// A calendar date as a count of days, so that daylight saving never shifts a week.
function dayNo(s) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s || ''));
  if (!m) return null;
  const t = Date.UTC(+m[1], +m[2] - 1, +m[3]), d = new Date(t);
  return d.getUTCMonth() === +m[2] - 1 && d.getUTCDate() === +m[3] ? Math.round(t / DAY) : null;
}
const iso = n => new Date(n * DAY).toISOString().slice(0, 10);

export const PHASE_ORDER = ['base', 'build', 'peak', 'taper'];

// What each stretch of the season is for, and how lifting fits into it. `dose` is sessions a week.
export const GUIDE = {
  before: { name: 'Off-season', about: 'Swim, bike and run are light, so your body has room to adapt to the weights.',
    dose: [2, 3], lift: 'Build strength now',
    points: ['Add weight whenever you finish every rep. Strength climbs fastest when endurance training is light.',
      'Learn new lifts now, while a sore day costs you nothing.'] },
  base: { name: 'Base', about: 'Long, easy hours build the engine you will race on.',
    dose: [2, 2], lift: 'Keep lifting heavy',
    points: ['Easy endurance work and heavy lifting mix well: neither leaves you too tired for the other.',
      'Keep adding weight in small steps, twice a week.'] },
  build: { name: 'Build', about: 'Race-pace work arrives and total hours climb.',
    dose: [1, 2], lift: 'Hold the strength you built',
    points: ['Keep your weights where they are and drop one set from each lift. The aim is to keep strength, not add it.',
      'Leave a full day between a leg session and your long ride or long run.'] },
  peak: { name: 'Peak', about: 'The biggest weeks, with rehearsals at race distance.',
    dose: [1, 1], lift: 'One short session a week',
    points: ['Two sets of your main lifts at weights you already own.',
      'Nothing new, and nothing that leaves you sore for a key workout.'] },
  taper: { name: 'Taper', about: 'Training drops so you arrive at the start line fresh.',
    dose: [0, 1], lift: 'Wind the lifting down',
    points: ['Do your last real session about ten days before the race.',
      'In race week, skip the weights. A few easy bodyweight moves are plenty.'] },
  race: { name: 'Race day', about: 'Everything you built gets used today.', dose: [0, 0], lift: 'No lifting today', points: ['Go and enjoy it.'] },
  after: { name: 'After the race', about: 'The season is done. Recovery comes first.',
    dose: [0, 1], lift: 'Take two easy weeks',
    points: ['Walk, stretch and sleep. Come back to the weights when your legs feel springy again.'] }
};

// The season laid out as phases. Without phases of its own, a plan is counted back from race day:
// a taper, a peak before it, a build before that, and base for everything earlier.
export function seasonPlan(cfg) {
  if (!cfg || typeof cfg !== 'object' || !cfg.race || typeof cfg.race !== 'object') return null;
  const race = dayNo(cfg.race.date);
  if (race === null) return null;
  let start = dayNo(cfg.start);
  if (start === null || start >= race) start = race - 24 * 7;
  let cuts = null;
  if (Array.isArray(cfg.phases) && cfg.phases.length) {
    const given = cfg.phases.map(p => ({ key: p && p.key, from: dayNo(p && p.from) }));
    const ok = given.every((p, i) => PHASE_ORDER.includes(p.key) && p.from !== null && p.from >= start && p.from < race && (i === 0 || p.from > given[i - 1].from));
    if (ok) { cuts = given; cuts[0].from = start; }
  }
  if (!cuts) {
    const total = Math.max(1, Math.round((race - start) / 7));
    const taper = total >= 12 ? 2 : 1;
    const peak = Math.min(4, Math.max(1, Math.floor((total - taper) / 6)));
    const build = Math.min(10, Math.max(1, Math.floor((total - taper - peak) / 2)));
    const taperFrom = race - taper * 7, peakFrom = taperFrom - peak * 7, buildFrom = peakFrom - build * 7;
    cuts = [{ key: 'base', from: start }, { key: 'build', from: buildFrom }, { key: 'peak', from: peakFrom }, { key: 'taper', from: taperFrom }]
      .filter((p, i) => i === 0 ? buildFrom > start : p.from >= start);
    if (!cuts.length || cuts[0].from !== start) cuts.unshift({ key: cuts.length ? PHASE_ORDER[Math.max(0, PHASE_ORDER.indexOf(cuts[0].key) - 1)] : 'taper', from: start });
  }
  const phases = cuts.map((p, i) => {
    const to = i + 1 < cuts.length ? cuts[i + 1].from : race;
    return { key: p.key, from: iso(p.from), to: iso(to), days: to - p.from, weeks: Math.max(1, Math.round((to - p.from) / 7)) };
  });
  return { race: { name: String(cfg.race.name || 'Race day'), kind: String(cfg.race.kind || ''), date: iso(race) }, start: iso(start), days: race - start, phases, provisional: !!cfg.provisional };
}

// Where a given day sits in the plan.
export function seasonNow(plan, today) {
  const t = dayNo(today);
  if (!plan || t === null) return null;
  const start = dayNo(plan.start), race = dayNo(plan.race.date);
  const out = { daysToRace: race - t, weeksToRace: Math.max(0, Math.round((race - t) / 7)), daysToStart: Math.max(0, start - t),
    weeksToStart: Math.max(0, Math.round((start - t) / 7)), pos: Math.min(1, Math.max(0, (t - start) / (race - start))), phaseWeek: 0, phaseWeeks: 0 };
  if (t < start) return { ...out, phase: 'before' };
  if (t === race) return { ...out, phase: 'race' };
  if (t > race) return { ...out, phase: 'after' };
  const p = plan.phases.find(x => t >= dayNo(x.from) && t < dayNo(x.to)) || plan.phases[plan.phases.length - 1];
  return { ...out, phase: p.key, phaseWeek: Math.floor((t - dayNo(p.from)) / 7) + 1, phaseWeeks: Math.max(1, Math.ceil(p.days / 7)) };
}

// "2 to 3 sessions a week", from a dose of [2, 3].
export function doseText(dose) {
  const [a, b] = dose;
  if (b === 0) return 'No lifting';
  if (a === b) return a + (a === 1 ? ' session a week' : ' sessions a week');
  return (a === 0 ? 'Up to ' + b : a + ' to ' + b) + (b === 1 ? ' session a week' : ' sessions a week');
}
