import type { Thing } from './iso-kit.js'
export type Rock = 'basalt' | 'sandstone' | 'marble' | 'geode' | 'pyrite' | 'obsidian' | 'halite' | 'amber'
export const STONE: Record<string, string>
export const STONES: Record<Rock, (k?: number, sd?: number) => Thing>
export const stoneHeight: Record<Rock, number>
export function swarmKind(n: number): string
export function polyhedron(kind?: string, r?: number, c?: string, z?: number): Thing
export function ringedMentor(kind: string, r?: number): Thing
