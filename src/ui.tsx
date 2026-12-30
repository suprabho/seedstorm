import { X } from '@phosphor-icons/react'
export const fmt = (n: number) => n.toLocaleString('en').replace('-', '−')
export const Big = ({ className = '', ...p }: React.ComponentProps<'button'>) => <button {...p} className={`mt-4 flex min-h-14 w-full cursor-pointer items-center justify-center gap-2 rounded-2xl gold px-4 text-2xl font-bold text-ink active:translate-y-0.5 disabled:cursor-default disabled:opacity-45 ${className}`} />
export const Plain = ({ className = '', ...p }: React.ComponentProps<'button'>) => <button {...p} className={`mt-2 flex min-h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-2xl px-3 text-lg font-semibold text-white hover:bg-white/12 ${className}`} />
export const Round = ({ label, ...p }: React.ComponentProps<'button'> & { label: string }) => <button aria-label={label} {...p} className="pointer-events-auto grid size-11 shrink-0 cursor-pointer place-items-center rounded-full pill text-2xl text-white" />
/** A panel that rises over the bottom of the screen. */
export function Sheet({ title, close, children }: { title: string; close: () => void; children: React.ReactNode }) {
  return (
    <div className="absolute inset-0 z-20 flex flex-col justify-end bg-ink/35" onClick={e => { if (e.target === e.currentTarget) close() }}>
      <section role="dialog" aria-label={title} className="sheet max-h-[86%] overflow-y-auto glass rounded-t-3xl px-6 pt-5 pb-[max(1.75rem,calc(var(--sab)+.5rem))]">
        <div className="flex items-start justify-between gap-3"><h2 className="pt-1 text-4xl leading-none font-bold">{title}</h2><Round label="Close" onClick={close}><X weight="bold" /></Round></div>
        {children}
      </section>
    </div>
  )
}
export const Dots = ({ of, on }: { of: number; on: number }) => (
  <span className="flex gap-1.5" role="img" aria-label={`${on} of ${of} answered`}>{Array.from({ length: of }, (_, i) => <span key={i} className={`size-3 rotate-45 rounded-[3px] ${i < on ? 'gold' : 'bg-white/28'}`} />)}</span>
)
