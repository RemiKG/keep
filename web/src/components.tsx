// components.tsx — shared UI: chrome (top bar, nav, chips), the situation card,
// live meters, the workbench controls, film-strip rows, chat bubbles, toast.
import type { ReactNode } from 'react';
import { SplitFlap, Keeper, ShadowPet, DayNightWheel, EyesMark } from './art/pieces';
import type { Situation, TimelineEvent } from './lib/types';

export function dayFrac(): number { const d = new Date(); return (d.getHours() + d.getMinutes() / 60) / 24; }

export function TopBar({ title, note, frac }: { title: string; note?: string; frac?: number }) {
  return (
    <div className="topbar">
      <EyesMark size={17} />
      <span className="title">{title}</span>
      {note && <span className="note">{note}</span>}
      <span className="wheel"><DayNightWheel frac={frac ?? dayFrac()} size={30} /></span>
    </div>
  );
}

const NAV_ICONS: Record<string, ReactNode> = {
  stage: <><path d="M3 20V10a9 9 0 0 1 18 0v10" fill="none" stroke="currentColor" strokeWidth="2" /><line x1="3" y1="20" x2="21" y2="20" stroke="currentColor" strokeWidth="2" /></>,
  timeline: <><rect x="3" y="4" width="20" height="16" rx="2" fill="none" stroke="currentColor" strokeWidth="2" /><line x1="10" y1="4" x2="10" y2="20" stroke="currentColor" strokeWidth="1.6" /><line x1="16" y1="4" x2="16" y2="20" stroke="currentColor" strokeWidth="1.6" /></>,
  ask: <><line x1="13" y1="2" x2="13" y2="7" stroke="currentColor" strokeWidth="2" /><path d="M7 7h12l-1.5 13a5 3.5 0 0 1-9 0Z" fill="none" stroke="currentColor" strokeWidth="2" /><circle cx="13" cy="13" r="2" fill="currentColor" /></>,
  settings: <>{[-6, 0, 6].map((o, i) => <g key={i}><line x1="3" y1={13 + o} x2="23" y2={13 + o} stroke="currentColor" strokeWidth="2" /><circle cx={13 + (i === 1 ? 6 : -4)} cy={13 + o} r="2.8" fill="var(--cream)" stroke="currentColor" strokeWidth="2" /></g>)}</>,
};
export function Nav({ active, onNav }: { active: string; onNav: (id: string) => void }) {
  const items: [string, string][] = [['stage', 'Stage'], ['timeline', 'Timeline'], ['ask', 'Ask'], ['settings', 'Settings']];
  return (
    <nav className="nav">
      {items.map(([id, label]) => (
        <button key={id} className={id === active ? 'on' : ''} onClick={() => onNav(id)} aria-label={label} aria-current={id === active}>
          <svg viewBox="0 0 26 24">{NAV_ICONS[id]}</svg>
          <span className="label">{label}</span>
          {id === active && <span className="dot" />}
        </button>
      ))}
    </nav>
  );
}

export function PrivacyChip({ mode }: { mode: 'local' | 'blur' }) {
  const local = mode === 'local';
  return (
    <span className={`chip-priv ${local ? 'local' : 'blur'}`}>
      <svg viewBox="0 0 24 24"><path d="M8 11V8a4 4 0 0 1 8 0v3" fill="none" stroke="currentColor" strokeWidth="1.8" /><rect x="6" y="11" width="12" height="9" rx="2" fill="currentColor" /></svg>
      {local ? 'FULL-LOCAL' : 'BLURRED KEYFRAMES'}
    </span>
  );
}

export function Meter({ value, label, h = 26 }: { value: string; label: string; h?: number }) {
  return <div className="meter"><SplitFlap value={value} h={h} /><div className="lbl">{label}</div></div>;
}
export function MeterStrip({ items }: { items: [string, string][] }) {
  return <div className="meters">{items.map(([v, l]) => <Meter key={l} value={v} label={l} />)}</div>;
}

export function SituationCard({ s, demo }: { s: Situation; demo?: boolean }) {
  return (
    <div className="sit flip">
      <div className="hd">
        <h4>Situation{s.source === 'local' && <span className="pill-note" style={{ color: 'var(--glow)', marginLeft: 8 }}> · local read</span>}</h4>
        <div className="urg">
          <span className="k">URGENCY</span>
          <div className="pips">{[0, 1, 2].map((i) => <span key={i} className={`pip${i < s.urgency ? ' on' : ''}`} />)}</div>
        </div>
      </div>
      <div className="body">
        <div className="row"><div className="k">BEHAVIOUR</div><div className="v">{s.behaviour}</div></div>
        <div className="row"><div className="k">LIKELY NEED</div><div className="v">{s.need}</div></div>
        <hr className="rule" />
        <div className="two">
          <div className="row" style={{ margin: 0 }}><div className="k">MOOD</div><div className="v italic" style={{ margin: '2px 0 0' }}>{s.mood}</div></div>
          <div><div className="k" style={{ textAlign: 'right', fontFamily: 'var(--mono)', fontSize: 10, letterSpacing: '1.5px', color: 'var(--inkSoft)' }}>CONFIDENCE</div><div className="conf">{s.confidence}%</div></div>
        </div>
        <hr className="rule" />
        <div className="why"><div className="k">WHY</div><p>{s.why}</p></div>
        {demo && <div className="hint" style={{ marginTop: 8 }}>DEMO — sample pet</div>}
      </div>
    </div>
  );
}

export function Toggle({ on, onChange, disabled }: { on: boolean; onChange?: (v: boolean) => void; disabled?: boolean }) {
  return <button className={`toggle${on ? ' on' : ''}`} disabled={disabled} aria-pressed={on} onClick={() => !disabled && onChange?.(!on)}><span className="knob" /></button>;
}
export function Chip({ label, on, lock, onClick }: { label: string; on: boolean; lock?: boolean; onClick?: () => void }) {
  return (
    <button className={`chip${on ? ' on' : ''}`} onClick={onClick} aria-pressed={on}>
      {lock && <svg className="lock" viewBox="0 0 8 10"><path d="M1.5 4V2.5a2.5 2.5 0 0 1 5 0V4" fill="none" stroke="currentColor" strokeWidth="1.2" /><rect x="0.5" y="4" width="7" height="5.5" rx="1" fill="currentColor" /></svg>}
      {label}
    </button>
  );
}
export function Segmented({ opts, sel, onSel }: { opts: string[]; sel: number; onSel: (i: number) => void }) {
  return <div className="seg">{opts.map((o, i) => <button key={o} className={i === sel ? 'on' : ''} onClick={() => onSel(i)}>{o}</button>)}</div>;
}
export function Slider({ label, value, min, max, step, display, onChange }: { label: string; value: number; min: number; max: number; step: number; display: string; onChange: (v: number) => void }) {
  return (
    <div className="slider">
      <div className="lbl"><span className="k">{label}</span><span className="v">{display}</span></div>
      <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} />
    </div>
  );
}

export function FilmRow({ e }: { e: TimelineEvent }) {
  const off = e.offline || e.pose === 'offline';
  const time = new Date(e.ts).toTimeString().slice(0, 5);
  return (
    <div className="film">
      <div className={`thumb${off ? ' off' : ''}`}>
        <div className="perf top"><i /><i /><i /><i /><i /></div>
        {!off && e.pose && e.pose !== 'offline' ? <ShadowPet pose={e.pose} width={72} height={72} /> : null}
        <div className="perf bot"><i /><i /><i /><i /><i /></div>
      </div>
      <div className={`fc${off ? ' off' : ''}`}>
        <div className="t">{off ? '—' : time}</div>
        <div className="ti">{e.title}</div>
        {e.meta && <div className="m">{e.meta}</div>}
      </div>
    </div>
  );
}

export function Bubble({ who, text }: { who: 'me' | 'keep'; text: string }) {
  return (
    <div className={`bubble ${who}`}>
      {who === 'keep' && <span className="kp"><Keeper pose="watch" height={44} /></span>}
      {text}
    </div>
  );
}

export function Toast({ text, onClose }: { text: string; onClose: () => void }) {
  return <div className="toast" role="status" onClick={onClose}>{text}</div>;
}
