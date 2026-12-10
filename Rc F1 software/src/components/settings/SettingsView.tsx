import React from 'react';
import { Settings as SettingsIcon, Cpu, Sliders, Volume2, Save } from 'lucide-react';
import { useRace } from '../../context/RaceContext';
import './SettingsView.css';

export const SettingsView: React.FC = () => {
  const { settings, updateSettings, systemStatus } = useRace();

  return (
    <div className="view-container settings-view">
      <div className="view-header">
        <h2><SettingsIcon size={24} /> APPLICATION & TIMING SETTINGS</h2>
        <p>Configure system preferences, timing debounce parameters, and ML inference model paths.</p>
      </div>

      <div className="settings-grid">
        {/* Race & Timing Parameters */}
        <div className="setup-card">
          <h3 className="card-title"><Sliders size={16} /> Race & Timing Parameters</h3>

          <div className="form-group">
            <label className="form-label">Minimum Lap Cooldown / Debounce (Seconds)</label>
            <input 
              type="number"
              step="0.5"
              min="0.5"
              max="15.0"
              value={settings.minLapCooldownSeconds}
              onChange={e => updateSettings({ minLapCooldownSeconds: Number(e.target.value) })}
            />
            <span className="help-text">Waits this many seconds (default 10s) after a car crosses the start/finish line before counting another lap.</span>
          </div>

          <div className="form-group margin-top-12">
            <label className="custom-checkbox">
              <input 
                type="checkbox"
                checked={settings.enableAudioBeeps}
                onChange={e => updateSettings({ enableAudioBeeps: e.target.checked })}
              />
              <span className="checkbox-text font-bold">
                <Volume2 size={14} className="inline-icon" /> Enable Motorsport Audio Chimes
              </span>
            </label>
          </div>

          <div className="form-group margin-top-12">
            <label className="custom-checkbox">
              <input 
                type="checkbox"
                checked={settings.autoSaveHistory}
                onChange={e => updateSettings({ autoSaveHistory: e.target.checked })}
              />
              <span className="checkbox-text font-bold">
                <Save size={14} className="inline-icon" /> Auto-Save Finished Races to History
              </span>
            </label>
          </div>
        </div>

        {/* YOLO11n Model Configuration */}
        <div className="setup-card">
          <h3 className="card-title"><Cpu size={16} /> Machine Learning Engine Model</h3>

          <div className="form-group">
            <label className="form-label">YOLO11n 5-Class Detection Model</label>
            <div className="model-status-row">
              <input 
                type="text" 
                placeholder="models/best.pt" 
                value={settings.yoloModelPath}
                onChange={e => updateSettings({ yoloModelPath: e.target.value })}
                className="flex-1"
              />
              <span className="status-badge-sm badge-red">
                {systemStatus.yoloModel}
              </span>
            </div>
            <span className="help-text">Unified YOLO11n model detecting and classifying all 5 RC F1 car classes (f1_black, f1_blue, f1_cyan, f1_red, f1_white).</span>
          </div>

          <div className="ml-notice-box margin-top-16">
            YOLO11n single-stage detector &amp; classifier active via ml_server.py (port 5000).
          </div>
        </div>
      </div>
    </div>
  );
};
