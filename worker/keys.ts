/* Short codes (learned:D-PE-14): 6 characters drawn evenly from lowercase letters and digits with no look-alikes (no 0, o, 1, i or l),
   so one read aloud, or copied from an address by hand, is never mistaken. A hub's code is one (api.ts), and so is a new person's or
   circle's id, which is also their page's address: it identifies them and says nothing of them. `taken`: whether a code is in use
   already where it is made (the hub's people, or its circles); one that is, is drawn again. A person's is made in the browser (src/data.ts,
   newPerson) and a circle's in the Worker, so the one maker lives here, with nothing of the Worker's around it; worker/util.ts gives it
   to the rest of the Worker. */
export const CODE_LETTERS = 'abcdefghjkmnpqrstuvwxyz23456789';
export const CODE_SHAPE = /^[abcdefghjkmnpqrstuvwxyz23456789]{6}$/;
export function newKey(taken: (code: string) => boolean = () => false): string {
  // (Bytes past the last whole run of the 31 letters are drawn again, so each letter is as likely as any other.)
  const span = 256 - 256 % CODE_LETTERS.length, letter = () => {const byte = new Uint8Array(1); do crypto.getRandomValues(byte); while (byte[0] >= span); return CODE_LETTERS[byte[0] % CODE_LETTERS.length];};
  for (;;) {const code = Array.from({length: 6}, letter).join(''); if (!taken(code)) return code;}
}
