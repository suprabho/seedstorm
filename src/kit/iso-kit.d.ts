export type Poly = { pts: [number, number][]; fill: string; alpha: number }
export type Thing = unknown[]
export type Solid = { F: { n: number[]; p: number[][] }[]; c: string; [k: string]: unknown }
export function hull(p: number[][], c: string, o?: object): Solid
export function solid(kind: string, r: number, c: string, z?: number, o?: object): Solid
export function project(p: number[]): [number, number]
export const PAL: Record<string, string>
export function bake(t: Thing, o?: { ordered?: boolean }): Poly[]
export function seed(c?: string, s?: number, z?: number): Thing
export function tile(c?: string, h?: number): Thing
export function gate(w?: number, h?: number, c?: string): Thing
export function stone(size?: number, sd?: number, c?: string): Thing
export function crackedStone(size?: number, sd?: number, gap?: number): Thing
export function lockStone(): Thing
export function iceWall(w?: number): Thing
export function monolith(): Thing
export function chunk(sd?: number, c?: string, s?: number): Thing
export function flower(c?: string, h?: number): Thing
export function cone(h?: number, c?: string): Thing
export function tree(r?: number, c?: string): Thing
export function bird(c?: string): Thing
export function toSVG(p: Poly[], U?: number, ox?: number, oy?: number): string
/** The same building on a plinth with lamps at level 2, and with gold and gems at level 3. */
export function atLevel(t: Thing, level?: number): Thing
export const BUILDINGS: Record<string, () => Thing>
export const WONDERS: Record<string, () => Thing>
