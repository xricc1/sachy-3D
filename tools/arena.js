// samohraní botů: node arena.js <bílý> <černý> <počet partií> ; barvy se střídají
const fs = require('fs');
eval(fs.readFileSync('process.argv[5] || 'engine.js'', 'utf8') + '\nglobalThis.ENGINE = ENGINE;');
const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const [A, B, N] = [process.argv[2], process.argv[3], +process.argv[4]];
const score = { [A]: 0, [B]: 0 }; const log = [];
for (let g = 0; g < N; g++) {
  const E = ENGINE(); E.load(START);
  const W = g % 2 ? B : A, Bk = g % 2 ? A : B; let res = null, ply = 0;
  while (!res) {
    const lv = E.side ? (E.side === 1 ? W : Bk) : W;
    const ms = E.legal();
    if (!ms.length) { res = E.inCheck(E.side) ? (E.side === 1 ? 'B' : 'W') : 'D'; break; }
    if (E.repCount() >= 3 || E.insufficient() || ply >= 300) { res = 'D'; break; }
    const r = E.think(lv); E.make(r.move); ply++;
  }
  if (res === 'W') score[W] += 1; else if (res === 'B') score[Bk] += 1; else { score[W] += .5; score[Bk] += .5; }
  log.push(`${g + 1}: ${W}(b) vs ${Bk}(č) -> ${res} po ${ply} půltazích`);
  console.log(log[log.length - 1], JSON.stringify(score));
}
