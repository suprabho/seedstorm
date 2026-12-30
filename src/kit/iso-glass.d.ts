import type { Thing } from './iso-kit.js'
export type Glass = { canvas: HTMLCanvasElement; x: number; y: number; w: number; h: number }
export function glassSprite(t: Thing, o?: { U?: number; dpr?: number; alpha?: number }): Glass
export function pool(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, color: string, a?: number): void
export function sea(ctx: CanvasRenderingContext2D, w: number, h: number): void
