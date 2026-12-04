import opentype from 'opentype.js';
import { readFileSync, writeFileSync } from 'node:fs';
const font = opentype.parse(readFileSync('unifraktur.ttf').buffer.slice(0));
const path = font.getPath('The Daily Star', 0, 0, 100);
const bb = path.getBoundingBox();
// Fit the ink box to the measured reference box: x 0..220, y 12.33..54.33 (220 x 42) inside a 220x64 view box.
const sx = 220 / (bb.x2 - bb.x1), sy = 42 / (bb.y2 - bb.y1);
const d = path.commands.map((c) => {
  const X = (x) => +((x - bb.x1) * sx).toFixed(2), Y = (y) => +((y - bb.y1) * sy + 12.33).toFixed(2);
  switch (c.type) {
    case 'M': case 'L': return `${c.type}${X(c.x)} ${Y(c.y)}`;
    case 'C': return `C${X(c.x1)} ${Y(c.y1)} ${X(c.x2)} ${Y(c.y2)} ${X(c.x)} ${Y(c.y)}`;
    case 'Q': return `Q${X(c.x1)} ${Y(c.y1)} ${X(c.x)} ${Y(c.y)}`;
    case 'Z': return 'Z';
  }
}).join('');
console.log('natural bbox', bb, 'scale', sx.toFixed(3), sy.toFixed(3), 'path bytes', d.length);
writeFileSync('d.txt', d);
