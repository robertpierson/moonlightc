/** "1 file", "3 files": a number with its word, so a count of one never reads "1 files". */
export const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
