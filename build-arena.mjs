import { mkdirSync, copyFileSync, existsSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fighters } from './roster.mjs';
import { qualifyingCandidates } from './qualifying-roster.mjs';

function copy(source, destination = source) {
  const target = join('arena-assets', destination);
  mkdirSync(dirname(target), {recursive: true});
  copyFileSync(source, target);
}

copy('arena-preview.html', 'arena/index.html');
copy('arena.js', 'arena/arena.js');
copy('roster.mjs', 'arena/roster.mjs');
copy('qualifying-roster.mjs','arena/qualifying-roster.mjs');
copy('fight-link.mjs','arena/fight-link.mjs');
copy('fighter-verification.mjs','arena/fighter-verification.mjs');
copy('images/other/original/Arena.png');
for (const {name} of fighters) {
  for (const pose of [1, 2, 3]) {
    const path = 'images/fighters/800h/' + name.replaceAll(' ', '-') + '-' + pose + '.png';
    if (existsSync(path)) copy(path);
    else console.warn('Missing artwork: ' + path);
  }
}

const ready = [];
for (const {id} of qualifyingCandidates) {
  const poses = ['red', 'white'].flatMap(corner => ['neutral', 'win', 'lose'].map(pose =>
    'images/qualifying/' + id + '-' + corner + '-' + pose + '.png'));
  if (poses.every(path => existsSync(path))) {
    poses.forEach(path => copy(path));
    ready.push({id, bespoke: true});
  }
}
writeFileSync('arena-assets/arena/qualifying-roster.json', JSON.stringify(ready));

copy('grand-finale.html');
for (const name of readdirSync('images/finale')) copy('images/finale/' + name);
copy('deep-dive.html');


for (const name of readdirSync('behind-the-scenes')) if (/\.(html|webm|js|webp|jpg|png)$/.test(name)) copy('behind-the-scenes/' + name);
