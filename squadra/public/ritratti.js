'use strict';
// A drawn portrait for each assistant: skin, hair, hair style, jacket. Others get one from their name.
const FACES = {
  casa: ['#f1c9a5', '#5b3a29', 'corti', '#6d5a4a'], finanze: ['#e8b48c', '#1f1a17', 'lunghi', '#4c6356'], commercialista: ['#f6d3b3', '#8a8580', 'occhiali', '#4a5f66'], avvocato: ['#c98e64', '#1f1a17', 'barba', '#3f4a63'],
  salute: ['#f1c9a5', '#a5532a', 'raccolti', '#6b5468'], insegnante: ['#8d5a3b', '#1f1a17', 'ricci', '#46617a'], cinema: ['#f6d3b3', '#d9a441', 'corti', '#6e4c52'], hobby: ['#e8b48c', '#5b3a29', 'corti', '#6d6248'],
  carriera: ['#c98e64', '#1f1a17', 'raccolti', '#5c5346'], consigliere: ['#f6d3b3', '#cfcac2', 'barba', '#565c64'], coordinatore: ['#f1c9a5', '#1f1a17', 'occhiali', '#544d70'], sistemista: ['#e8b48c', '#5b3a29', 'cuffie', '#40566f'],
};
const HAIR = {
  corti: c => `<path d="M34 37q-1-20 16-20t16 20q-3-9-9-11-9 4-19 1-3 3-4 10z" fill="${c}"/>`,
  lunghi: c => `<path d="M31 64q-5-48 19-48t19 48q-5 2-7-1V37q-12-2-16-9-3 8-8 10v25q-2 3-7 1z" fill="${c}"/>`,
  raccolti: c => `<circle cx="50" cy="14" r="6" fill="${c}"/><path d="M34 38q-2-21 16-21t16 21q-3-11-16-11t-16 11z" fill="${c}"/>`,
  ricci: c => [[36, 29], [41, 22], [49, 19], [57, 20], [63, 26], [65, 33]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="6.5" fill="${c}"/>`).join(''),
  occhiali: c => HAIR.corti(c) + '<g fill="none" stroke="#26221e" stroke-width="1.4"><rect x="38.5" y="38" width="9.5" height="7.5" rx="2.5"/><rect x="52" y="38" width="9.5" height="7.5" rx="2.5"/><path d="M48 41h4"/></g>',
  barba: c => HAIR.corti(c) + `<path d="M34.5 44q1 18 15.500 18t15.500-18q-3 7-8 6-7.500-2-15 0-5 1-8-6z" fill="${c}"/>`,
  cuffie: c => HAIR.corti(c) + '<path d="M32.500 43q-2-28 17.500-28t17.500 28" fill="none" stroke="#8b867d" stroke-width="2.500"/><rect x="30" y="39" width="5.500" height="10" rx="2.500" fill="#8b867d"/><rect x="64.500" y="39" width="5.500" height="10" rx="2.500" fill="#8b867d"/>',
};
function portrait(id) {
  const n = [...id].reduce((a, c) => a * 31 + c.charCodeAt(0) >>> 0, 7), all = Object.values(FACES), [skin, hair, style, suit] = Object.hasOwn(FACES, id) ? FACES[id] : [all[n % 12][0], all[(n >> 3) % 12][1], Object.keys(HAIR)[(n >> 6) % 7], all[(n >> 9) % 12][3]];
  return `<svg viewBox="0 0 100 100" aria-hidden="true"><path d="M12 100q0-30 38-30t38 30z" fill="${suit}"/><path d="M39 71l11 17 11-17-5-5H44z" fill="#e9e4da"/><path d="M39 71l11 17-6 6-12-21zM61 71L50 88l6 6 12-21z" fill="#000" opacity=".22"/><path d="M43 56h14v12q-7 7-14 0z" fill="${skin}"/><path d="M43 60q7 6 14 0v4q-7 5-14 0z" fill="#000" opacity=".14"/><path d="M34 38q0-18 16-18t16 18q0 23-16 23T34 38z" fill="${skin}"/><g fill="#26221e"><circle cx="43.5" cy="41.5" r="1.5"/><circle cx="56.5" cy="41.5" r="1.5"/></g><g fill="none" stroke="#26221e" stroke-width="1.3" stroke-linecap="round"><path d="M40.500 36.500q3-1.500 6 0M53.500 36.500q3-1.500 6 0M50 42v5l-1.500.5" opacity=".7"/></g>${HAIR[style](hair)}<path d="M46 53.500q4 1.500 8 0" stroke="${style === 'barba' ? '#f0ede6' : '#26221e'}" stroke-width="1.4" fill="none" stroke-linecap="round"/></svg>`;
}
