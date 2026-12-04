/* A hub's backup, sealed and opened in the browser (worker/backup.ts reads and writes what is in it): with a passphrase the site never sees.
   PBKDF2-SHA-256 (ROUNDS, a 16-byte salt) makes the passphrase an AES-256-GCM key; the 12-byte IV is new for each file; the header
   (format, version, how the key was made) is its additional data, so a file whose header was changed does not open. What is sealed is
   the backup as JSON, gzipped. Nothing here touches a page, so the tests open a file exactly as the site does. */
// Words easy to say and spell: sign-in details people type on a TV remote (worker/util.ts), and the passphrase a backup is offered with.
export const WORDS = 'amber anchor apple arrow aspen badge bamboo basil beacon birch breeze bridge butter cactus candle canyon cedar cherry cider cliff clover cobalt comet copper coral cotton crane daisy delta ember falcon fern field flint forest garnet ginger glade harbor hazel heron island ivory jasper juniper kettle lagoon lantern lemon linen maple marble meadow mellow mint nectar olive orchid otter pebble pepper pine plum quartz raven reef river saffron sage shell silver spruce summit thistle timber tulip velvet walnut willow winter'.split(' ');
export const FORMAT = 'aiohub-backup', VERSION = 1, ROUNDS = 600_000, SHORTEST = 12;
export interface Header {format: string; version: number; kdf: 'PBKDF2-SHA-256'; rounds: number; salt: string}
export interface Sealed extends Header {iv: string; data: string}
/* What a backup holds once open (worker/backup.ts, made page by page): the hub, then each table's rows, the manager's to see (`rows`) or locked
   with the copy's own key (`locked`, one sealed text a page), and what it does not hold, said. */
export interface Backup {format: string; version: number; made: number; from: string; schema: string; hub: {id: string; code: string; name: string; data: string; server: string; theme: string; accent: string};
  tables: Record<string, {rows?: Record<string, unknown>[]; locked?: string[]}>; counts: Record<string, number>; without: string[]}
const enc = new TextEncoder(), dec = new TextDecoder();
// (A chunk at a time: a backup is far more bytes than one call takes as arguments.)
type Bytes = Uint8Array<ArrayBuffer>;
const b64 = (bytes: Bytes) => {let text = ''; for (let at = 0; at < bytes.length; at += 0x8000) text += String.fromCharCode(...bytes.subarray(at, at + 0x8000)); return btoa(text);};
const unb64 = (text: string) => Uint8Array.from(atob(text), char => char.charCodeAt(0));
const squeezed = async (bytes: Bytes, gzip: boolean) => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(gzip ? new CompressionStream('gzip') : new DecompressionStream('gzip'))).arrayBuffer());
const keyOf = async (passphrase: string, salt: Bytes, rounds: number) => crypto.subtle.deriveKey({name: 'PBKDF2', hash: 'SHA-256', salt, iterations: rounds},
  await crypto.subtle.importKey('raw', enc.encode(passphrase.normalize('NFC')) as Bytes, 'PBKDF2', false, ['deriveKey']), {name: 'AES-GCM', length: 256}, false, ['encrypt', 'decrypt']);
const extra = (header: Header) => enc.encode(JSON.stringify([header.format, header.version, header.kdf, header.rounds, header.salt])) as Bytes;
/* Eight words, about 50 bits before stretching, offered as a passphrase; any of SHORTEST characters or more will do. */
export const offered = () => Array.from(crypto.getRandomValues(new Uint32Array(8)), n => WORDS[n % WORDS.length]).join(' ');
export const strong = (passphrase: string) => passphrase.trim().length >= SHORTEST;
export async function seal(passphrase: string, backup: Backup, rounds = ROUNDS): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12)), header: Header = {format: FORMAT, version: VERSION, kdf: 'PBKDF2-SHA-256', rounds, salt: b64(salt)};
  const data = new Uint8Array(await crypto.subtle.encrypt({name: 'AES-GCM', iv, additionalData: extra(header)}, await keyOf(passphrase, salt, rounds), await squeezed(enc.encode(JSON.stringify(backup)) as Bytes, true)));
  return JSON.stringify({...header, iv: b64(iv), data: b64(data)} satisfies Sealed);
}
/* A file opened, or why not, in words for the page. A file from a newer version is refused before anything is asked. */
export class Unopened extends Error {}
export async function open(passphrase: string, file: string): Promise<Backup> {
  let sealed: Sealed | null = null; try {sealed = JSON.parse(file) as Sealed;} catch {/* said below */}
  if (sealed?.format !== FORMAT || typeof sealed.data !== 'string') throw new Unopened('That file is not a backup of a hub.');
  if (!(sealed.version <= VERSION)) throw new Unopened('That backup was made by a newer version of AIOHub. Update this site first.');
  if (sealed.kdf !== 'PBKDF2-SHA-256' || !(sealed.rounds >= 100_000 && sealed.rounds <= 10_000_000)) throw new Unopened('That file is not a backup of a hub.');
  let plain: ArrayBuffer;
  try {plain = await crypto.subtle.decrypt({name: 'AES-GCM', iv: unb64(sealed.iv), additionalData: extra(sealed)}, await keyOf(passphrase, unb64(sealed.salt), sealed.rounds), unb64(sealed.data));}
  catch {throw new Unopened('That passphrase does not open this backup, or the file is damaged.');}
  const backup = JSON.parse(dec.decode(await squeezed(new Uint8Array(plain), false))) as Backup;
  if (backup.format !== FORMAT || !(backup.version <= VERSION)) throw new Unopened('That backup was made by a newer version of AIOHub. Update this site first.');
  return backup;
}
