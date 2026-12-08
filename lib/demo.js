// Demo data in The Odds API's own format, used when no ODDS_API_KEY is set.
// Team and player names are made up.
const SPORTS = [
  { key: 'soccer_demo_league', group: 'Soccer', title: 'Demo Premier League' },
  { key: 'soccer_demo_cup', group: 'Soccer', title: 'Demo Champions Cup' },
  { key: 'basketball_demo', group: 'Basketball', title: 'Demo Basketball League' },
  { key: 'tennis_demo_open', group: 'Tennis', title: 'Demo Open (men)' },
  { key: 'icehockey_demo', group: 'Ice Hockey', title: 'Demo Hockey League' }
];
const BOOKS = ['Bookie A', 'Bookie B', 'Bookie C', 'Bookie D', 'Bookie E'];
const FIX = {
  soccer_demo_league: [['Riverside FC', 'Northgate United', .48, .27, 2.7], ['Harbour City', 'Kings Athletic', .36, .29, 2.4], ['Valley Rovers', 'Eastbridge', .44, .24, 3.1], ['Lakeside Town', 'Westport Albion', .38, .32, 2.1], ['Hillcrest', 'Old Mill FC', .62, .21, 2.8]],
  soccer_demo_cup: [['Porto Azul', 'Red Star Kolin', .51, .26, 2.6], ['Atletico Sol', 'Nordvik', .45, .27, 2.5], ['Union Castel', 'Dynamo Brest', .30, .28, 2.3]],
  basketball_demo: [['Metro Hawks', 'Bay Comets', .58, 0, 221.5], ['Desert Kings', 'Lake Pilots', .41, 0, 214.5], ['Capital Owls', 'Harbor Sharks', .66, 0, 229.5]],
  tennis_demo_open: [['A. Moreau', 'K. Tanaka', .64, 0, 0], ['L. Silva', 'D. Petrov', .52, 0, 0], ['J. Novak', 'R. Okafor', .71, 0, 0], ['M. Fischer', 'S. Kim', .45, 0, 0]],
  icehockey_demo: [['Frost Wolves', 'Iron Bears', .55, 0, 5.5], ['Glacier Kings', 'North Stars', .47, 0, 6.5]]
};
// seeded random so demo odds are stable
let seed = 7;
const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
const price = (p, margin) => +(1 / (p * margin) * (0.95 + rnd() * 0.12)).toFixed(2);
// soccer: 5th value is expected total goals; the line quoted is 2.5
const overProb = (sport, x) => sport.startsWith('soccer') ? Math.min(.8, Math.max(.3, .52 + (x - 2.6) * .25)) : .5;

export function demoSports() { return SPORTS; }

export function demoOdds(sport) {
  seed = [...sport].reduce((a, c) => a + c.charCodeAt(0), 7);
  const fx = FIX[sport] || [];
  const now = Date.now();
  const events = fx.map(([home, away, ph, pd, line], i) => {
    const pa = 1 - ph - pd;
    const start = new Date(now + (i === 0 ? -50 : 90 + i * 150) * 60000).toISOString();
    const po = overProb(sport, line);
    if (sport.startsWith('soccer')) line = 2.5;
    return {
      id: `${sport}_${i}`, sport_key: sport, sport_title: SPORTS.find(s => s.key === sport).title,
      commence_time: start, home_team: home, away_team: away,
      bookmakers: BOOKS.map(b => {
        const m = 1.04 + rnd() * 0.04;
        const h2h = [{ name: home, price: price(ph, m) }, { name: away, price: price(pa, m) }];
        if (pd) h2h.splice(1, 0, { name: 'Draw', price: price(pd, m) });
        const markets = [{ key: 'h2h', outcomes: h2h }];
        if (line) markets.push({ key: 'totals', outcomes: [{ name: 'Over', price: price(po, m), point: line }, { name: 'Under', price: price(1 - po, m), point: line }] });
        return { key: b.toLowerCase().replace(/\W/g, ''), title: b, markets };
      })
    };
  });
  const scores = events.slice(0, 1).map(e => ({
    id: e.id, completed: false,
    scores: [{ name: e.home_team, score: sport.startsWith('basketball') ? '58' : sport.startsWith('tennis') ? '1' : '1' },
             { name: e.away_team, score: sport.startsWith('basketball') ? '51' : '0' }]
  }));
  return { events, scores };
}

// Demo corners / cards / half-time odds for one match.
export function demoExtra(sport, id) {
  const { events } = demoOdds(sport);
  const e = events.find(x => x.id === id);
  if (!e || !sport.startsWith('soccer')) return null;
  seed = [...id].reduce((a, c) => a + c.charCodeAt(0), 11);
  const ou = (key, pts, pOver) => ({ key, outcomes: pts.flatMap(pt => { const p = pOver(pt);
    return [{ name: 'Over', point: pt, price: price(p, 1.07) }, { name: 'Under', point: pt, price: price(1 - p, 1.07) }]; }) });
  return { ...e, bookmakers: BOOKS.slice(0, 4).map(b => ({ title: b, markets: [
    ou('alternate_totals_corners', [8.5, 9.5, 10.5, 11.5], pt => Math.max(.15, Math.min(.85, .55 - (pt - 9.5) * .14))),
    ou('alternate_totals_cards', [3.5, 4.5, 5.5], pt => Math.max(.15, Math.min(.85, .58 - (pt - 3.5) * .2))),
    ou('totals_h1', [0.5, 1.5], pt => pt < 1 ? .72 : .36),
    { key: 'h2h_3_way_h1', outcomes: [{ name: e.home_team, price: price(.36, 1.07) }, { name: 'Draw', price: price(.42, 1.07) }, { name: e.away_team, price: price(.22, 1.07) }] }
  ] })) };
}
