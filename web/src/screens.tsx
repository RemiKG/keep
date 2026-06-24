// screens.tsx — the surfaces users see. Stage (perceive→reason→ask→act, and the
// offline degrade state), Ask (converse), Timeline (audit), the Keeper's
// Workbench (power settings), first-run Setup, and the second-device Alert.
import { useEffect, useRef, useState } from 'react';
import { useStore } from './lib/store';
import { Bubble, Chip, FilmRow, MeterStrip, Nav, PrivacyChip, Segmented, SituationCard, Slider, TopBar, Toggle, dayFrac } from './components';
import { Keeper, Stage, SplitFlap, Waveform, Wordmark, EyesMark, ShadowPet } from './art/pieces';
import { COPY, SOUNDS, VOICES } from './art/palette';
import { downloadNDJSON, timelineNDJSON, wipeAll } from './lib/db';
import { cloudEnroll, subscribeAlerts } from './lib/api';

/* ------------------------------- Stage --------------------------------- */
export function StageScreen() {
  const st = useStore();
  const live = st.mode === 'live' && (st.camera === 'both' || st.camera === 'video');
  const petMode = live ? 'live' : st.mode === 'demo' ? st.demoPose : 'nap';
  const keeperLeft = 14;

  return (
    <div>
      <TopBar title={COPY.name} note={`watching ${st.settings.pet}`} />
      <div className="app-scroll">
        <div className="stack">
          {!st.online && (
            <div className="banner"><span className="ping" /><span>Offline — keeping watch locally{st.meters.queue ? ` · queued ${st.meters.queue}` : ''}</span></div>
          )}
          <div className="stage-wrap" style={{ filter: st.safetyGlow ? 'saturate(1.15) brightness(1.06)' : undefined }}>
            <Stage ref={st.attachCanvas} pet={petMode as any} glow={1} id="main"
              props={st.situation?.urgency ? ['door', 'window'] : ['bed', 'window']} />
            {st.heard && <div className="stage-heard">HEARD: {st.heard.replace(/^A /, '').replace(/^a /, '')}</div>}
            {st.mode === 'demo' && <div className="demoTag">DEMO — sample pet</div>}
            <span className="keeper-inline" style={{ left: keeperLeft, bottom: 6 }}>
              <Keeper pose={st.keeperPose} height={118} />
            </span>
          </div>

          <div className="statusPill"><span className="dot" />{st.status}</div>

          <ReflexBar />

          {st.mode === 'idle' ? (
            <Gate />
          ) : st.speaking ? (
            <SpeakingCard />
          ) : st.ask ? (
            <>{st.situation && <SituationCard s={st.situation} demo={st.mode === 'demo'} />}<AskBar /></>
          ) : st.situation && st.situation.urgency >= 1 ? (
            <SituationCard s={st.situation} demo={st.mode === 'demo'} />
          ) : st.online ? (
            <PrivacyHeadline />
          ) : (
            <OfflineGrid />
          )}
        </div>
      </div>
    </div>
  );
}

function ReflexBar() {
  const { meters, mode } = useStore();
  return (
    <div className="card card--paper2">
      <div className="kicker">ON-DEVICE REFLEX · ALWAYS ON{mode === 'idle' ? ' (resting)' : ''}</div>
      <div style={{ marginTop: 10 }}>
        <MeterStrip items={[[String(meters.fps || 0), 'FPS'], [String(meters.latMs || 0), 'MS'], [String(meters.cloudCalls || 0), 'CLOUD/H']]} />
      </div>
    </div>
  );
}

function PrivacyHeadline() {
  const { meters, settings } = useStore();
  const kb = meters.kbCloud ? `${meters.kbCloud} KB` : '0.0 KB';
  return (
    <div className="card card--big privacy">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
        <div className="lbl">LEFT THIS ROOM TODAY</div>
        <PrivacyChip mode={settings.privacy} />
      </div>
      <div style={{ margin: '10px 0 4px' }}><SplitFlap value={kb} h={46} /></div>
      <div className="sub">A live cam would have streamed <b>~1.6 GB</b>. Keep sends kilobytes — only when it matters.</div>
    </div>
  );
}

function OfflineGrid() {
  const { meters } = useStore();
  const st = useStore();
  return (
    <>
      <div className="offgrid">
        <div className="card card--paper2">
          <div className="kicker">QUEUED LOCALLY</div>
          <div style={{ margin: '8px 0 4px' }}><SplitFlap value={String(meters.queue || 0)} h={40} /></div>
          <div className="sub" style={{ fontSize: 11 }}>Back-fills on reconnect</div>
        </div>
        <div className={`crashcard${st.crash ? '' : ' idle'}`}>
          <div className="k">{st.crash ? 'INSTANT · NO CLOUD' : 'SAFETY · LOCAL'}</div>
          <div className="big">{st.crash ? st.crash.title : 'Crash / alarm'}</div>
          <div style={{ fontSize: 13 }}>{st.crash ? `Alerting you — ${st.crash.latency.toFixed(2)}s` : 'Fire on the device, no cloud'}</div>
        </div>
      </div>
      <div className="card">
        <div style={{ fontSize: 14, lineHeight: 1.4 }}>The reflex never blinks. Safety fires on the device; the story waits for the cloud.</div>
      </div>
    </>
  );
}

function AskBar() {
  const { ask, nod, dismissAsk } = useStore();
  if (!ask) return null;
  return (
    <div className="askbar">
      <span className="kp"><Keeper pose="raise" height={96} /></span>
      <div className="k">THE KEEPER RAISES ITS LANTERN</div>
      <div className="prompt">{ask.prompt}</div>
      <div className="btn-row">
        <button className="btn btn-yes" onClick={nod}>✓  Yes</button>
        <button className="btn btn-ghost" onClick={dismissAsk}>Not now</button>
      </div>
      <div className="sub" style={{ marginTop: 8 }}>The keeper will, with your nod · {ask.note}</div>
    </div>
  );
}

function SpeakingCard() {
  const { speaking, settings } = useStore();
  if (!speaking) return null;
  return (
    <div className="speaking">
      <div className="kp"><Keeper pose="raise" height={150} /></div>
      <div className="k">SPEAKING THROUGH THE PHONE · {speaking.via === 'qwen' ? (settings.voice === 'You (cloned)' ? 'YOUR VOICE' : settings.voice.toUpperCase()) : speaking.via === 'speech' ? 'DEVICE VOICE' : 'MUTED'}</div>
      <Waveform active={speaking.via !== 'none'} />
      <div className="spoken">“{speaking.line}”</div>
    </div>
  );
}

function Gate() {
  const { startLive, startDemo, camera } = useStore();
  return (
    <div className="card card--big gate">
      <div className="k">PROP A SPARE PHONE FACING THE ROOM</div>
      <h2>Keep is ready to watch.</h2>
      <p>{camera === 'denied' ? 'Camera & mic were blocked. Allow them in your browser, then start — raw A/V never leaves this device.' : 'Start the on-device keeper (camera + mic stay on this phone), or watch the demo first.'}</p>
      <div style={{ display: 'flex', gap: 10, justifyContent: 'center', marginTop: 12, flexWrap: 'wrap' }}>
        <button className="btn btn-amber btn-block" style={{ maxWidth: 220 }} onClick={() => void startLive()}>Start keeping watch ▸</button>
        <button className="btn btn-ghost btn-block" style={{ maxWidth: 160 }} onClick={startDemo}>Play the demo</button>
      </div>
    </div>
  );
}

/* -------------------------------- Ask ---------------------------------- */
export function AskScreen() {
  const st = useStore();
  const [msgs, setMsgs] = useState<{ who: 'me' | 'keep'; text: string }[]>([]);
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState(false);
  const scroller = useRef<HTMLDivElement>(null);
  useEffect(() => { scroller.current?.scrollTo(0, scroller.current.scrollHeight); }, [msgs, st.speaking, st.ask]);

  async function send(text: string) {
    if (!text.trim() || busy) return;
    setQ(''); setMsgs((m) => [...m, { who: 'me', text }]); setBusy(true);
    const reply = await st.askKeeper(text);
    setMsgs((m) => [...m, { who: 'keep', text: reply }]); setBusy(false);
  }

  return (
    <div>
      <TopBar title="Ask the Keeper" frac={dayFrac()} />
      <div className="app-scroll" ref={scroller}>
        <div className="stack">
          <div className="chat">
            {msgs.length === 0 && <Bubble who="keep" text={`I'm watching ${st.settings.pet}. Ask me anything — "Is he okay?", "What's he doing?"`} />}
            {msgs.map((m, i) => <Bubble key={i} who={m.who} text={m.text} />)}
            {busy && <Bubble who="keep" text="…" />}
          </div>

          {st.speaking ? <SpeakingCard /> : st.ask ? <AskBar /> : null}

          <div className="row" style={{ gap: 8 }}>
            {['Is he okay?', "What's he doing?", 'Any trouble today?'].map((s) => (
              <button key={s} className="chip" onClick={() => void send(s)}>{s}</button>
            ))}
          </div>
          <div className="field row">
            <input className="grow" placeholder={`Ask about ${st.settings.pet}…`} value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && send(q)} />
            <button className="btn btn-amber" onClick={() => send(q)}>Ask</button>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ------------------------------ Timeline ------------------------------- */
