export declare const JOURNEY_WORDS: readonly string[];
export declare const PRIVATE_SHAPES: readonly (readonly [string, RegExp])[];
export declare function findLeaks(text: string, words?: readonly string[]): string[];
export declare function wordsToFind(extra?: string): string[];
export declare function main(path?: string): number;
