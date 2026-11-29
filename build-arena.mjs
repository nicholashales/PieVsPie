import { mkdirSync, copyFileSync, existsSync, writeFileSync } from 'node:fs';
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
copy('images/other/original/Arena.png');
for (const {name} of fighters) {
  for (const pose of [1, 2, 3]) {
    const path = 'images/fighters/800h/' + name.replaceAll(' ', '-') + '-' + pose + '.png';
    if (existsSync(path)) copy(path);
    else console.warn('Missing artwork: ' + path);
  }
}

const ready = [];
const published = new Set(fighters.map(fighter => fighter.id));
for (const {id, name} of qualifyingCandidates) {
  const poses = ['red', 'white'].flatMap(corner => ['neutral', 'win', 'lose'].map(pose =>
    'images/qualifying/' + id + '-' + corner + '-' + pose + '.png'));
  if (poses.every(path => existsSync(path))) {
    poses.forEach(path => copy(path));
    ready.push({id, bespoke: true});
  } else if (published.has(id) && [1, 2, 3].every(pose =>
    existsSync('images/fighters/800h/' + name.replaceAll(' ', '-') + '-' + pose + '.png'))) {
    ready.push({id, bespoke: false});
  }
}
writeFileSync('arena-assets/arena/qualifying-roster.json', JSON.stringify(ready));
