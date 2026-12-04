// Splits a test file's tests into pieces for tests/run.sh, so a long part runs as several side by side, each on a Worker of its own.
// node tests/shard.mjs <file> <piece, from 1> <regex of the first test of piece 2> <of piece 3> …
// Prints a --test-name-pattern matching exactly that piece, in order (the setup tests each piece needs are added by run.sh).
import {readFileSync} from 'node:fs';

const [file, piece, ...starts] = process.argv.slice(2);
const names = [...readFileSync(file, 'utf8').matchAll(/^test\('((?:[^'\\]|\\.)*)'/gm)].map(match => match[1].replace(/\\(.)/g, '$1'));
const at = [0, ...starts.map(start => names.findIndex(name => new RegExp(start).test(name))), names.length];
if (at.some((from, index) => index && from <= at[index - 1])) {console.error(`shard: the pieces do not start in order: ${at.join(', ')}`); process.exit(2);}
const escape = name => name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
console.log(`^(${names.slice(at[piece - 1], at[piece]).map(escape).join('|')})$`);
