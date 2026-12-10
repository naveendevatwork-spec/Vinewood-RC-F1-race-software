import React, { useState, useEffect } from 'react';
import { X, ChevronRight, ChevronLeft, CheckCircle2, Flag } from 'lucide-react';
import { useRace } from '../../context/RaceContext';
import { resolveVehicleColorKey } from '../../utils/storage';
import './NewRaceWizardModal.css';

export const NewRaceWizardModal: React.FC = () => {
  const { 
    isNewRaceModalOpen, 
    setIsNewRaceModalOpen, 
    participants,
    updateParticipant,
    createNewRace, 
    setActiveTab 
  } = useRace();

  const [step, setStep] = useState<number>(1);
  const [raceName, setRaceName] = useState('VINEWOOD F1 GRAND PRIX');
  const [raceNumber, setRaceNumber] = useState('01');
  const [lapsTarget, setLapsTarget] = useState<number>(10);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [nameDrafts, setNameDrafts] = useState<Record<string, string>>({});

  useEffect(() => {
    if (isNewRaceModalOpen) {
      setSelectedIds(participants.map(p => p.id));
      const drafts: Record<string, string> = {};
      participants.forEach(p => {
        drafts[p.id] = p.driverName;
      });
      setNameDrafts(drafts);
    }
  }, [isNewRaceModalOpen, participants]);

  if (!isNewRaceModalOpen) return null;

  const handleNameDraftChange = (id: string, value: string) => {
    setNameDrafts(prev => ({ ...prev, [id]: value }));
  };

  const commitNameDraft = (id: string) => {
    const p = participants.find(item => item.id === id);
    const trimmed = (nameDrafts[id] || '').trim();
    if (p && trimmed && trimmed !== p.driverName) {
      updateParticipant({ ...p, driverName: trimmed });
    }
  };

  const handleToggleParticipant = (id: string) => {
    if (selectedIds.includes(id)) {
      setSelectedIds(selectedIds.filter(item => item !== id));
    } else {
      setSelectedIds([...selectedIds, id]);
    }
  };

  const handleSelectAll = () => {
    setSelectedIds(participants.map(p => p.id));
  };

  const handleNext = () => {
    if (step === 4) {
      participants.forEach(p => commitNameDraft(p.id));
      if (selectedIds.length === 0) {
        alert('Please select at least 1 participant for the race.');
        return;
      }
    }
    setStep(prev => Math.min(5, prev + 1));
  };

  const handleBack = () => {
    setStep(prev => Math.max(1, prev - 1));
  };

  const handleFinishCreate = () => {
    participants.forEach(p => commitNameDraft(p.id));
    createNewRace(raceName, raceNumber, lapsTarget, selectedIds);
    setIsNewRaceModalOpen(false);
    setActiveTab('raceControl');
    // reset wizard
    setStep(1);
  };

  const selectedParticipantsList = participants.filter(p => selectedIds.includes(p.id));

  return (
    <div className="modal-backdrop">
      <div className="wizard-modal-box">
        {/* Header */}
        <div className="wizard-header">
          <div className="wizard-title-group">
            <Flag size={18} className="title-icon" />
            <span>CREATE NEW RACE SESSION</span>
          </div>
          <button className="close-modal-btn" onClick={() => setIsNewRaceModalOpen(false)}>
            <X size={18} />
          </button>
        </div>

        {/* Step Indicator Bar */}
        <div className="wizard-step-bar">
          {[1, 2, 3, 4, 5].map(s => (
            <div key={s} className={`step-indicator ${step === s ? 'current' : step > s ? 'completed' : ''}`}>
              <span className="step-num">{s}</span>
              <span className="step-label">
                {s === 1 && 'Name'}
                {s === 2 && 'Number'}
                {s === 3 && 'Laps'}
                {s === 4 && 'Drivers'}
                {s === 5 && 'Review'}
              </span>
            </div>
          ))}
        </div>

        {/* Wizard Content Body */}
        <div className="wizard-body">
          {/* STEP 1: Race Name */}
          {step === 1 && (
            <div className="wizard-step-content">
              <h3>Step 1: Race Name</h3>
              <p className="step-desc">Enter the title of the competition or Grand Prix event.</p>
              <div className="form-group margin-top-16">
                <label className="form-label">Race Event Title</label>
                <input 
                  type="text" 
                  value={raceName}
                  onChange={e => setRaceName(e.target.value)}
                  placeholder="e.g. SPRING CUP 2025"
                  className="large-input"
                  autoFocus
                />
              </div>
            </div>
          )}

          {/* STEP 2: Race Number */}
          {step === 2 && (
            <div className="wizard-step-content">
              <h3>Step 2: Race Number</h3>
              <p className="step-desc">Specify session round or race number sequence.</p>
              <div className="form-group margin-top-16">
                <label className="form-label">Race Sequence Number</label>
                <input 
                  type="text" 
                  value={raceNumber}
                  onChange={e => setRaceNumber(e.target.value)}
                  placeholder="e.g. 01"
                  className="large-input"
                />
              </div>
            </div>
          )}

          {/* STEP 3: Lap Target */}
          {step === 3 && (
            <div className="wizard-step-content">
              <h3>Step 3: Target Laps</h3>
              <p className="step-desc">Set total lap count required to complete the race session.</p>
              <div className="form-group margin-top-16">
                <label className="form-label">Laps Target</label>
                <input 
                  type="number" 
                  min={1}
                  max={500}
                  value={lapsTarget}
                  onChange={e => setLapsTarget(Number(e.target.value))}
                  className="large-input"
                />
              </div>
            </div>
          )}

          {/* STEP 4: Select & Name Participants */}
          {step === 4 && (
            <div className="wizard-step-content">
              <div className="step-header-row">
                <div>
                  <h3>Step 4: Assign Driver Names &amp; Colors</h3>
                  <p className="step-desc">Enter driver names for each RC F1 car color before starting the match.</p>
                </div>
                <button type="button" className="select-all-btn" onClick={handleSelectAll}>
                  Select All
                </button>
              </div>

              <div className="driver-selection-list">
                {participants.length > 0 ? (
                  participants.map(p => {
                    const colorKey = resolveVehicleColorKey(p.vehicleColor);
                    return (
                      <div key={p.id} className="driver-select-card">
                        <input 
                          type="checkbox" 
                          checked={selectedIds.includes(p.id)}
                          onChange={() => handleToggleParticipant(p.id)}
                        />
                        <span className="color-swatch-pill" style={{ backgroundColor: p.vehicleColor }} />
                        <div className="driver-edit-col">
                          <input
                            type="text"
                            className="driver-inline-name-input"
                            value={nameDrafts[p.id] ?? p.driverName}
                            onChange={e => handleNameDraftChange(p.id, e.target.value)}
                            onBlur={() => commitNameDraft(p.id)}
                            maxLength={20}
                            placeholder="Driver name"
                          />
                          <span className="driver-color-sub">{colorKey} CAR • #{p.vehicleNumber}</span>
                        </div>
                      </div>
                    );
                  })
                ) : (
                  <div className="no-drivers-warning">
                    No participants registered! Go to the Participants tab first to add drivers.
                  </div>
                )}
              </div>
            </div>
          )}

          {/* STEP 5: Review */}
          {step === 5 && (
            <div className="wizard-step-content">
              <h3>Step 5: Review & Confirm Race</h3>
              <p className="step-desc">Verify session parameters before creating the live race session.</p>

              <div className="review-summary-box">
                <div className="summary-row">
                  <span className="summary-label">Race Name:</span>
                  <span className="summary-value font-bold">{raceName}</span>
                </div>
                <div className="summary-row">
                  <span className="summary-label">Race Number:</span>
                  <span className="summary-value font-bold">Race #{raceNumber}</span>
                </div>
                <div className="summary-row">
                  <span className="summary-label">Target Laps:</span>
                  <span className="summary-value font-bold">{lapsTarget} Laps</span>
                </div>
                <div className="summary-row">
                  <span className="summary-label">Competing Drivers ({selectedParticipantsList.length}):</span>
                  <div className="competing-chips">
                    {selectedParticipantsList.map(p => (
                      <span key={p.id} className="driver-chip">
                        <span className="chip-dot" style={{ backgroundColor: p.vehicleColor }} />
                        {p.driverName}
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Wizard Footer Controls */}
        <div className="wizard-footer">
          {step > 1 ? (
            <button className="btn-back" onClick={handleBack}>
              <ChevronLeft size={16} /> Back
            </button>
          ) : <div />}

          {step < 5 ? (
            <button className="btn-next" onClick={handleNext}>
              Next <ChevronRight size={16} />
            </button>
          ) : (
            <button className="btn-create-final" onClick={handleFinishCreate}>
              <CheckCircle2 size={16} /> Create & Open Race
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
