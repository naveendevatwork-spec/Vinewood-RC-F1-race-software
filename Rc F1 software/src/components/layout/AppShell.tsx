import React from 'react';
import { Sidebar } from './Sidebar';
import { TopRaceBar } from './TopRaceBar';
import { CameraPanel } from '../raceControl/CameraPanel';
import { LiveStandings } from '../raceControl/LiveStandings';
import { LastLapEvents } from '../raceControl/LastLapEvents';
import { RaceControls } from '../raceControl/RaceControls';
import { QuickInfo } from '../raceControl/QuickInfo';
import { CameraSetupView } from '../cameraSetup/CameraSetupView';
import { TrackSetupView } from '../trackSetup/TrackSetupView';
import { ParticipantsView } from '../participants/ParticipantsView';
import { SettingsView } from '../settings/SettingsView';
import { RaceHistoryView } from '../raceHistory/RaceHistoryView';
import { DebugView } from '../debug/DebugView';
import { NewRaceWizardModal } from '../newRace/NewRaceWizardModal';
import { SpectatorControlView } from '../spectatorControl/SpectatorControlView';
import { useRace } from '../../context/RaceContext';

export const AppShell: React.FC = () => {
  const { activeTab } = useRace();

  return (
    <div className="app-container">
      {/* Sidebar Navigation (~228px fixed width) */}
      <Sidebar />

      {/* Main Content Area */}
      <div className="main-wrapper">
        {/* Top Race Information Horizontal Bar */}
        <TopRaceBar />

        {/* Dynamic View Rendering based on activeTab */}
        {activeTab === 'raceControl' && (
          <>
            {/* Central Grid Split: Camera Panel (~64%) & Live Standings (~32%) */}
            <div className="central-grid">
              <div className="camera-section">
                <CameraPanel />
              </div>
              <div className="standings-section">
                <LiveStandings />
              </div>
            </div>

            {/* Bottom Grid Split: Last Lap Events (~56%) & Race Controls + Quick Info (~44%) */}
            <div className="bottom-grid">
              <div className="events-section">
                <LastLapEvents />
              </div>
              <div className="controls-section">
                <RaceControls />
                <QuickInfo />
              </div>
            </div>
          </>
        )}

        {activeTab === 'spectatorDisplay' && <SpectatorControlView />}
        {activeTab === 'cameraSetup' && <CameraSetupView />}
        {activeTab === 'trackSetup' && <TrackSetupView />}
        {activeTab === 'participants' && <ParticipantsView />}
        {activeTab === 'settings' && <SettingsView />}
        {activeTab === 'raceHistory' && <RaceHistoryView />}
        {activeTab === 'debugMode' && <DebugView />}
      </div>

      {/* New Race Wizard Modal */}
      <NewRaceWizardModal />
    </div>
  );
};
