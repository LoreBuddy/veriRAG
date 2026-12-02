import { timingSafeEqual } from "node:crypto";

export function matchesToken(candidate: string, expected: string): boolean {
    const candidateBytes = Buffer.from(candidate);
    const expectedBytes = Buffer.from(expected);
    return candidateBytes.length === expectedBytes.length && timingSafeEqual(candidateBytes, expectedBytes);
}
