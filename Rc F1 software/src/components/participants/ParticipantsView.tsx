import React, { useState } from 'react';
import { Users, Plus, Trash2, Edit2, ShieldAlert } from 'lucide-react';
import { useRace } from '../../context/RaceContext';
import type { Participant } from '../../types';
import { PRESET_VEHICLE_COLORS, resolveVehicleColorKey } from '../../utils/storage';
import './ParticipantsView.css';

export const ParticipantsView: React.FC = () => {
  const { participants, addParticipant, updateParticipant, deleteParticipant } = useRace();

  const [isEditing, setIsEditing] = useState<boolean>(false);
  const [editingId, setEditingId] = useState<string | null>(null);

  // Form fields
  const [driverName, setDriverName] = useState('');
  const [vehicleColor, setVehicleColor] = useState(PRESET_VEHICLE_COLORS[0].hex);
  const [vehicleNumber, setVehicleNumber] = useState('01');
  const [teamName, setTeamName] = useState('');

  const resetForm = () => {
    setDriverName('');
    setVehicleColor(PRESET_VEHICLE_COLORS[0].hex);
    setVehicleNumber('01');
    setTeamName('');
    setIsEditing(false);
    setEditingId(null);
  };

  const handleEditClick = (p: Participant) => {
    setDriverName(p.driverName);
    setVehicleColor(p.vehicleColor);
    setVehicleNumber(p.vehicleNumber);
    setTeamName(p.teamName || '');
    setIsEditing(true);
    setEditingId(p.id);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!driverName.trim()) {
      alert('Please enter a Driver Name.');
      return;
    }

    if (isEditing && editingId) {
      updateParticipant({
        id: editingId,
        driverName: driverName.trim(),
        vehicleColor,
        vehicleNumber: vehicleNumber.trim() || '01',
        teamName: teamName.trim() || undefined,
      });
    } else {
      if (participants.length >= 5) {
        alert('Maximum 5 active participants allowed.');
        return;
      }
      addParticipant({
        driverName: driverName.trim(),
        vehicleColor,
        vehicleNumber: vehicleNumber.trim() || '01',
        teamName: teamName.trim() || undefined,
      });
    }
    resetForm();
  };

  return (
    <div className="view-container participants-view">
      <div className="view-header">
        <h2><Users size={24} /> PARTICIPANTS & VEHICLE COLOR MAPPING</h2>
        <p>Register up to 5 race drivers and map their car colors (RED, BLUE, CYAN, BLACK, WHITE) for YOLO11n live detection.</p>
      </div>

      <div className="participants-grid">
        {/* Left Form: Add / Edit Participant */}
        <div className="setup-card form-card">
          <h3 className="card-title">
            {isEditing ? 'Edit Participant' : 'Register New Participant'}
          </h3>

          <form onSubmit={handleSubmit} className="participant-form">
            <div className="form-group">
              <label className="form-label">Driver Name</label>
              <input 
                type="text" 
                placeholder="e.g. NAVEEN" 
                value={driverName}
                onChange={e => setDriverName(e.target.value)}
                maxLength={20}
                required
              />
            </div>

            <div className="form-row">
              <div className="form-group flex-1">
                <label className="form-label">Vehicle Number</label>
                <input 
                  type="text" 
                  placeholder="e.g. 01" 
                  value={vehicleNumber}
                  onChange={e => setVehicleNumber(e.target.value)}
                  maxLength={4}
                />
              </div>

              <div className="form-group flex-1">
                <label className="form-label">Team / Brand (Optional)</label>
                <input 
                  type="text" 
                  placeholder="e.g. Ferrari" 
                  value={teamName}
                  onChange={e => setTeamName(e.target.value)}
                  maxLength={20}
                />
              </div>
            </div>

            {/* Vehicle Color Palette Selection */}
            <div className="form-group">
              <label className="form-label">Vehicle Classification Color</label>
              <div className="color-palette-grid">
                {PRESET_VEHICLE_COLORS.map(c => (
                  <button
                    type="button"
                    key={c.id}
                    className={`color-swatch-btn ${vehicleColor.toLowerCase() === c.hex.toLowerCase() ? 'selected' : ''}`}
                    style={{ backgroundColor: c.hex }}
                    onClick={() => setVehicleColor(c.hex)}
                    title={c.name}
                  >
                    {vehicleColor.toLowerCase() === c.hex.toLowerCase() && '✓'}
                  </button>
                ))}
              </div>
            </div>

            <div className="form-actions-row">
              <button type="submit" className="submit-participant-btn">
                <Plus size={16} />
                <span>{isEditing ? 'Update Participant' : 'Add Participant'}</span>
              </button>
              {isEditing && (
                <button type="button" className="cancel-btn" onClick={resetForm}>
                  Cancel
                </button>
              )}
            </div>
          </form>
        </div>

        {/* Right List: Active Participants List */}
        <div className="setup-card list-card">
          <div className="card-header-row">
            <h3 className="card-title">Registered Participants</h3>
            <span className="count-badge">{participants.length} / 5</span>
          </div>

          <div className="participant-cards-list">
            {participants.length > 0 ? (
              participants.map(p => (
                <div key={p.id} className="participant-item-card">
                  <div 
                    className="p-color-bar" 
                    style={{ backgroundColor: p.vehicleColor }}
                  />

                  <div className="p-details">
                    <div className="p-name">{p.driverName.toUpperCase()}</div>
                    <div className="p-subtext">
                      {resolveVehicleColorKey(p.vehicleColor)} CAR • #{p.vehicleNumber} {p.teamName ? `• ${p.teamName}` : ''}
                    </div>
                  </div>

                  <div className="p-actions">
                    <button 
                      className="p-action-btn edit" 
                      onClick={() => handleEditClick(p)}
                      title="Edit driver"
                    >
                      <Edit2 size={14} />
                    </button>
                    <button 
                      className="p-action-btn delete" 
                      onClick={() => deleteParticipant(p.id)}
                      title="Delete driver"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
              ))
            ) : (
              <div className="p-empty-state">
                <ShieldAlert size={36} className="muted-icon" />
                <h4>NO PARTICIPANTS REGISTERED</h4>
                <p>Add up to 5 drivers to create race sessions and track lap timing.</p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
