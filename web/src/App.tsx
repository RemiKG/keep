// App.tsx — shell + tiny router. Four destinations (Stage · Timeline · Ask ·
// Settings) plus first-run Setup and the second-device Alert view.
import { useState } from 'react';
import { useStore } from './lib/store';
import { Nav, Toast } from './components';
import { AlertScreen, AskScreen, BrandSplash, SettingsScreen, Setup, StageScreen, TimelineScreen } from './screens';

function isAlertRoute(): boolean {
  const p = new URLSearchParams(location.search);
  return location.pathname.replace(/\/+$/, '').endsWith('/alert') || p.get('view') === 'alert';
}

export default function App() {
  const st = useStore();
  const [tab, setTab] = useState('stage');

  if (isAlertRoute()) return <AlertScreen />;
  if (!st.ready) return <BrandSplash />;

  if (!st.settings.onboarded) {
    return (
      <div className="app">
        <Setup onDone={() => setTab('stage')} />
        {st.toast && <Toast text={st.toast} onClose={st.clearToast} />}
      </div>
    );
  }

  return (
    <div className="app" data-wide={tab === 'settings' ? '1' : undefined}>
      {tab === 'stage' && <StageScreen />}
      {tab === 'timeline' && <TimelineScreen />}
      {tab === 'ask' && <AskScreen />}
      {tab === 'settings' && <SettingsScreen />}
      <Nav active={tab} onNav={setTab} />
      {st.toast && <Toast text={st.toast} onClose={st.clearToast} />}
    </div>
  );
}
