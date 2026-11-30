// Splits a test file's tests in two for tests/run.sh, so a long part runs as two halves side by side, each on a Worker of its own.
// node tests/shard.mjs <file> <first|second> <regex of the first test of the second half>
// Prints a --test-name-pattern matching exactly the named half, in order (the setup tests each half needs are added by run.sh).
import {readFileSync} from 'node:fs';

const [file, half, split] = process.argv.slice(2);
const names = [...readFileSync(file, 'utf8').matchAll(/^test\('((?:[^'\\]|\\.)*)'/gm)].map(match => match[1].replace(/\\(.)/g, '$1'));
const at = names.findIndex(name => new RegExp(split).test(name));
if (at < 1) {console.error(`shard: no test matches ${split} after the first`); process.exit(2);}
const escape = name => name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
console.log(`^(${(half === 'first' ? names.slice(0, at) : names.slice(at)).map(escape).join('|')})$`);
