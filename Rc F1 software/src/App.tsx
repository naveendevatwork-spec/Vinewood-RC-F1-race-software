import { RaceProvider } from './context/RaceContext';
import { AppShell } from './components/layout/AppShell';
import { SpectatorBroadcastPage } from './components/externalDisplay/SpectatorBroadcastPage';

function isSpectatorRoute(): boolean {
  if (typeof window === 'undefined') return false;
  const params = new URLSearchParams(window.location.search);
  return params.get('view') === 'spectator' || window.location.hash === '#spectator';
}

function App() {
  if (isSpectatorRoute()) {
    return <SpectatorBroadcastPage />;
  }

  return (
    <RaceProvider>
      <AppShell />
    </RaceProvider>
  );
}

export default App;
