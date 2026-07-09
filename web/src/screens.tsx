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
export function TimelineScreen() {
  const st = useStore();
  async function exportIt() { downloadNDJSON(await timelineNDJSON()); }
  return (
    <div>
      <TopBar title="The Timeline" note={`${st.settings.pet} · today`} frac={dayFrac()} />
      <div className="app-scroll">
        <div className="stack stack--tight">
          <div className="row"><div className="kicker grow">EVERYTHING, TIME-STAMPED · APPEND-ONLY</div><button className="chip" onClick={exportIt}>Export NDJSON</button></div>
          {st.timeline.length === 0 && <div className="card"><div className="sub">Nothing yet — start the keeper on the Stage and the day will fill in here.</div></div>}
          {st.timeline.map((e) => <FilmRow key={e.id} e={e} />)}
        </div>
      </div>
    </div>
  );
}

/* ------------------------------ Settings ------------------------------- */
export function SettingsScreen() {
  const st = useStore();
  const s = st.settings;
  const [enrolling, setEnrolling] = useState(false);

  async function recordVoice() {
    try {
      setEnrolling(true);
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const rec = new MediaRecorder(stream);
      const chunks: BlobPart[] = [];
      rec.ondataavailable = (e) => chunks.push(e.data);
      rec.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunks, { type: 'audio/webm' });
        const dataUrl: string = await new Promise((res) => { const r = new FileReader(); r.onload = () => res(r.result as string); r.readAsDataURL(blob); });
        const out = await cloudEnroll(dataUrl);
        setEnrolling(false);
        if ('voiceId' in out) { st.updateSettings({ voice: 'You (cloned)' }); }
        else { /* honest degrade: cloud voice off; keep preset */ }
      };
      rec.start(); setTimeout(() => rec.stop(), 12000);
    } catch { setEnrolling(false); }
  }

  const pairUrl = `${location.origin}/alert?pair=${s.pairCode}`;

  return (
    <div>
      <div className="app-scroll">
        <div className="workbench" data-wide="1">
          <div className="wb-head">
            <EyesMark size={26} />
            <h2>The Keeper's Workbench</h2>
            <span className="badge">POWER USER</span>
            <div className="wb-meta"><div>WATCHING {s.pet.toUpperCase()}</div><div className="mode">MODE · {s.privacy === 'local' ? 'FULL-LOCAL' : 'BLURRED KEYFRAMES'}</div></div>
          </div>
          <div className="wb-grid">
            {/* 1 Privacy */}
            <div className="card wb-card">
              <div className="row"><h3 className="grow">Privacy — your one switch</h3><span className="kicker">THE SPINE</span></div>
              <hr className="rule" />
              <Segmented opts={['Full-local · nothing leaves', 'Allow blurred keyframes']} sel={s.privacy === 'local' ? 0 : 1} onSel={(i) => st.updateSettings({ privacy: i === 0 ? 'local' : 'blur' })} />
              <p style={{ color: 'var(--ink2)', fontSize: 13.5, margin: '12px 0' }}>Raw audio &amp; video never leave this device — ever.</p>
              <div className="row"><div className="grow"><div style={{ fontSize: 15 }}>Blur every human face before any upload</div><div className="sub">ALWAYS ON · CANNOT BE DISABLED</div></div><Toggle on disabled /></div>
            </div>
            {/* 2 Voice */}
            <div className="card wb-card">
              <div className="row"><h3 className="grow">The keeper's voice</h3><span className="kicker">ACT</span></div>
              <hr className="rule" />
              <div className="voice-chips">{VOICES.map((v) => <Chip key={v} label={v} on={s.voice === v} onClick={() => st.updateSettings({ voice: v })} />)}</div>
              <div className="row" style={{ marginTop: 12, gap: 12 }}>
                <button className="btn btn-yes" onClick={recordVoice} disabled={enrolling}>{enrolling ? '● Recording… 10–20s' : '● Record your voice · 10–20s'}</button>
                <span className="sub" style={{ fontStyle: 'italic' }}>preset is the default — cloning never blocks the core</span>
              </div>
              {!st.health.cloud && <div className="hint" style={{ marginTop: 8 }}>CLOUD VOICE OFF — DEVICE VOICE IS USED UNTIL A KEY IS SET</div>}
            </div>
            {/* 3 Auto-soothe */}
            <div className="card wb-card">
              <div className="row"><h3 className="grow">Auto-soothe — patterns you've blessed</h3><span className="kicker">YOU DISPOSE</span></div>
              <hr className="rule" />
              <div className="list">
                <div className="row"><div className="grow">If anxious in a storm → play my voice</div><Toggle on={s.autoSoothe.storm} onChange={(v) => st.updateSettings({ autoSoothe: { ...s.autoSoothe, storm: v } })} /></div>
                <div className="row"><div className="grow">If he waits at the door past walk-time → ping me</div><Toggle on={s.autoSoothe.door} onChange={(v) => st.updateSettings({ autoSoothe: { ...s.autoSoothe, door: v } })} /></div>
                <div className="row"><div className="grow">If the bowl's empty at dinner → nudge the feeder</div><Toggle on={s.autoSoothe.feeder} onChange={(v) => st.updateSettings({ autoSoothe: { ...s.autoSoothe, feeder: v } })} /></div>
              </div>
            </div>
            {/* 4 Listens for */}
            <div className="card wb-card">
              <div className="row"><h3 className="grow">What the keeper listens for</h3><span className="kicker">PERCEIVE</span></div>
              <hr className="rule" />
              <div className="sound-chips">{SOUNDS.map((snd) => <Chip key={snd} label={snd} on={s.sounds[snd]} onClick={() => st.updateSettings({ sounds: { ...s.sounds, [snd]: !s.sounds[snd] } })} />)}</div>
              <div className="hint" style={{ marginTop: 12 }}>CRASH · ALARM ALWAYS FIRE LOCALLY, INSTANTLY — NO CLOUD</div>
            </div>
            {/* 5 When to tell you */}
            <div className="card wb-card">
              <div className="row"><h3 className="grow">When to tell you</h3><span className="kicker">POLICY</span></div>
              <hr className="rule" />
              <Slider label="ONLY PING AT URGENCY ≥" value={s.urgencyThreshold} min={1} max={3} step={1} display={`${s.urgencyThreshold} of 3`} onChange={(v) => st.updateSettings({ urgencyThreshold: v as 1 | 2 | 3 })} />
              <div style={{ height: 14 }} />
              <Slider label="QUIET HOURS START" value={s.quietHours[0]} min={18} max={23} step={1} display={`${String(s.quietHours[0]).padStart(2, '0')}:00–${String(s.quietHours[1]).padStart(2, '0')}:00`} onChange={(v) => st.updateSettings({ quietHours: [v, s.quietHours[1]] })} />
              <div className="comm-chips" style={{ marginTop: 14 }}>
                <Chip label={`Telegram${s.comms.telegram ? '  ✓' : ''}`} on={s.comms.telegram} onClick={() => st.updateSettings({ comms: { ...s.comms, telegram: !s.comms.telegram } })} />
                <Chip label={`Email${s.comms.email ? '  ✓' : ''}`} on={s.comms.email} onClick={() => st.updateSettings({ comms: { ...s.comms, email: !s.comms.email } })} />
                <Chip label={`Second phone${s.comms.secondPhone ? '  ✓' : ''}`} on={s.comms.secondPhone} onClick={() => st.updateSettings({ comms: { ...s.comms, secondPhone: !s.comms.secondPhone } })} />
              </div>
              <div className="sub" style={{ marginTop: 10 }}>HOW THE KEEPER REACHES YOU · comms-MCP{!st.health.comms.telegram && !st.health.comms.email ? ' · (add a channel in .env to deliver)' : ''}</div>
              <div className="sub" style={{ marginTop: 8 }}>Pair a second phone → <a href={pairUrl} target="_blank" rel="noreferrer" style={{ color: 'var(--amberDp)' }}>{`/alert?pair=${s.pairCode}`}</a></div>
            </div>
            {/* 6 Guards & data */}
            <div className="card wb-card">
              <div className="row"><h3 className="grow">Guards &amp; data</h3><span className="kicker">LOCKED</span></div>
              <hr className="rule" />
              <div className="list">
                <div className="row"><span style={{ color: 'var(--amber)' }}>●</span><div className="grow">Never diagnoses illness</div><span className="sub">LOCKED</span></div>
                <div className="row"><span style={{ color: 'var(--amber)' }}>●</span><div className="grow">Every action needs your nod</div><span className="sub">LOCKED</span></div>
                <div className="row"><span style={{ color: 'var(--amber)' }}>●</span><div className="grow">Max 30 cloud calls / hour</div><Toggle on={s.guards.maxCloudPerHour <= 30} onChange={(v) => st.updateSettings({ guards: { ...s.guards, maxCloudPerHour: v ? 30 : 60 } })} /></div>
              </div>
              <hr className="rule" />
              <div className="row"><span className="kicker grow">TIMELINE</span><Segmented opts={['7d', '30d', 'forever']} sel={['7d', '30d', 'forever'].indexOf(s.retention)} onSel={(i) => st.updateSettings({ retention: (['7d', '30d', 'forever'] as const)[i] })} /></div>
              <div className="row" style={{ marginTop: 12, justifyContent: 'space-between' }}>
                <button className="chip" onClick={async () => downloadNDJSON(await timelineNDJSON())}>EXPORT NDJSON</button>
                <button className="chip" onClick={() => { if (confirm('Wipe everything from this device? This cannot be undone.')) { void wipeAll().then(() => location.reload()); } }}>WIPE</button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ------------------------------- Setup --------------------------------- */
export function Setup({ onDone }: { onDone: () => void }) {
  const st = useStore();
  const [step, setStep] = useState(0);
  const s = st.settings;
  return (
    <div className="app-scroll">
      <div className="setup">
        <div><span className="step-k">SET UP THE KEEPER · {step + 1} OF 3</span>
          <span className="dots">{[0, 1, 2].map((i) => <i key={i} className={i <= step ? 'on' : ''} />)}</span></div>

        {step === 0 && (<>
          <h1>Prop a spare phone facing the room.</h1>
          <div className="viewport">
            <ShadowPet pose="stand" width={320} height={280} />
            <div className="reticle"><span className="tl" /><span className="tr" /><span className="bl" /><span className="br" /></div>
          </div>
          <div className="found"><span className="dot" />Frame the room like this — the keeper finds your pet once the camera starts.</div>
          <button className="btn btn-amber btn-block" style={{ marginTop: 18 }} onClick={() => setStep(1)}>Next ▸</button>
        </>)}

        {step === 1 && (<>
          <h1>Who am I keeping?</h1>
          <div className="field"><div className="k">NAME</div><input value={s.pet} onChange={(e) => st.updateSettings({ pet: e.target.value })} /></div>
          <div className="kicker" style={{ margin: '18px 0 6px' }}>PICK A VOICE FOR THE KEEPER</div>
          {VOICES.map((v, i) => (
            <button key={v} className={`voice-opt${s.voice === v ? ' on' : ''}`} onClick={() => st.updateSettings({ voice: v })}>
              <span className="n">{v}</span><span className="a">{i === 0 ? 'CLONE ▸' : 'PRESET'}</span>
            </button>
          ))}
          <button className="btn btn-amber btn-block" style={{ marginTop: 18 }} onClick={() => setStep(2)}>Next ▸</button>
        </>)}

        {step === 2 && (<>
          <h1>What leaves the room? Your call — once.</h1>
          <button className={`privacy-opt${s.privacy === 'local' ? ' on' : ''}`} onClick={() => st.updateSettings({ privacy: 'local' })}>
            <span className="radio" /><span><span className="ti">Full-local · nothing ever leaves</span><span className="bd">The keeper watches, hears, and speaks — entirely on this phone. Cloud reads are off.</span></span>
          </button>
          <button className={`privacy-opt${s.privacy === 'blur' ? ' on' : ''}`} onClick={() => st.updateSettings({ privacy: 'blur' })}>
            <span className="radio" /><span><span className="ti">Allow face-blurred keyframes</span><span className="bd">For the deep reads, one blurred still is sent — never a human face, never a video.</span></span>
          </button>
          <button className="btn btn-amber btn-block" style={{ marginTop: 20 }} onClick={() => { st.updateSettings({ onboarded: true }); onDone(); void st.startLive(); }}>Start keeping watch ▸</button>
          <button className="btn btn-ghost btn-block" style={{ marginTop: 10 }} onClick={() => { st.updateSettings({ onboarded: true }); onDone(); st.startDemo(); }}>Skip — watch the demo</button>
        </>)}
      </div>
    </div>
  );
}

/* ---------------------------- Alert (2nd device) ----------------------- */
export function AlertScreen() {
  const [alert, setAlert] = useState<any | null>(null);
  const [pair] = useState(() => new URLSearchParams(location.search).get('pair') || '');
  const now = new Date();
  useEffect(() => {
    if (!pair) return;
    return subscribeAlerts(pair, (a) => setAlert(a));
  }, [pair]);
  const a = alert || { title: 'Waiting for the keeper…', why: pair ? `Paired to ${pair}. When the keeper pings, the narrated moment lands here.` : 'Open this page as …/alert?pair=YOUR-CODE (find the code in Settings).', pose: 'door' };
  return (
    <div className="lock">
      <div className="time">{now.toTimeString().slice(0, 5)}</div>
      <div className="date">{now.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })}</div>
      <div className="notif">
        <div className="hd"><EyesMark size={18} /><span className="nm">Keep</span><span className="now">{alert ? 'now' : ''}</span></div>
        <div className="body">
          <div className="thumb"><ShadowPet pose={(a.pose as any) || 'door'} width={86} height={86} /></div>
          <div><div className="ti">{a.title}</div><div className="wh">{a.why}</div>
            {alert && <button className="btn btn-amber" style={{ marginTop: 10 }} onClick={() => setAlert(null)}>Tell him I'm coming</button>}
          </div>
        </div>
      </div>
      <div className="swipe">{alert ? 'SWIPE TO OPEN THE KEEPER' : 'KEEP · SECOND DEVICE'}</div>
    </div>
  );
}

export function BrandSplash() {
  return <div style={{ display: 'grid', placeItems: 'center', minHeight: '100dvh' }}><Wordmark height={72} /></div>;
}
