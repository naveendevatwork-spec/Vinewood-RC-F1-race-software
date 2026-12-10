import React from 'react';
import {
  Gauge,
  Tv,
  Camera,
  Compass,
  Users,
  Settings as SettingsIcon,
  History,
  Terminal,
  Monitor,
} from 'lucide-react';
import { useRace } from '../../context/RaceContext';
import vinewoodRcF1UiLogo from '../../assets/vinewood_rc_f1_ui_logo.png';
import type { NavigationTab } from '../../types';
import './Sidebar.css';

interface NavItem {
  id: NavigationTab;
  label: string;
  icon: React.ReactNode;
}

const navItems: NavItem[] = [
  { id: 'raceControl', label: 'Race Control', icon: <Gauge size={18} /> },
  { id: 'spectatorDisplay', label: 'Spectator Display', icon: <Tv size={18} /> },
  { id: 'cameraSetup', label: 'Camera Setup', icon: <Camera size={18} /> },
  { id: 'trackSetup', label: 'Track Setup', icon: <Compass size={18} /> },
  { id: 'participants', label: 'Participants', icon: <Users size={18} /> },
  { id: 'settings', label: 'Settings', icon: <SettingsIcon size={18} /> },
  { id: 'raceHistory', label: 'Race History', icon: <History size={18} /> },
  { id: 'debugMode', label: 'Debug Mode', icon: <Terminal size={18} /> },
];

export const Sidebar: React.FC = () => {
  const { activeTab, setActiveTab, systemStatus, openExternalDisplay, spectatorConnectionStatus } = useRace();

  return (
    <aside className="app-sidebar">
      {/* Top Motorsport Branding Logo - Supplied Vinewood RC F1 Race UI Logo */}
      <div className="sidebar-logo">
        <img
          src={vinewoodRcF1UiLogo}
          alt="VINEWOOD RC F1 RACE"
          className="sidebar-logo-img"
        />
      </div>

      {/* Main Navigation Items */}
      <nav className="sidebar-nav">
        {navItems.map(item => {
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              className={`nav-btn ${isActive ? 'active' : ''}`}
              onClick={() => setActiveTab(item.id)}
            >
              {isActive && <div className="active-left-indicator" />}
              <div className="nav-icon-wrapper">
                {item.icon}
              </div>
              <span className="nav-label">{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* System Status Pinned Card */}
      <div className="system-status-panel">
        <div className="status-panel-title">SYSTEM STATUS</div>
        
        <div className="status-item">
          <span className="status-label">Camera</span>
          <span className="status-value">
            <span className={`status-dot ${systemStatus.camera === 'Connected' ? 'dot-green' : 'dot-red'}`} />
            <span className={systemStatus.camera === 'Connected' ? 'text-green' : 'text-red'}>
              {systemStatus.camera}
            </span>
          </span>
        </div>

        <div className="status-item">
          <span className="status-label">YOLO11n (5-Class)</span>
          <span className="status-value">
            <span className={`status-dot ${systemStatus.yoloModel === 'Loaded' ? 'dot-green' : 'dot-red'}`} />
            <span className={systemStatus.yoloModel === 'Loaded' ? 'text-green' : 'text-red'}>
              {systemStatus.yoloModel}
            </span>
          </span>
        </div>

        <div className="status-item">
          <span className="status-label">Tracker</span>
          <span className="status-value">
            <span className={`status-dot ${systemStatus.tracker === 'Active' ? 'dot-green' : 'dot-gray'}`} />
            <span className={systemStatus.tracker === 'Active' ? 'text-green' : 'text-muted'}>
              {systemStatus.tracker}
            </span>
          </span>
        </div>
      </div>

      {/* External Display Launcher Button */}
      <button className="open-display-btn" onClick={() => void openExternalDisplay()}>
        <Monitor size={16} />
        <span>
          {spectatorConnectionStatus === 'CONNECTED' ? 'Broadcast Live' : 'Open Display'}
        </span>
      </button>

      {/* Version Tag */}
      <div className="sidebar-version">v1.0.0</div>
    </aside>
  );
};
