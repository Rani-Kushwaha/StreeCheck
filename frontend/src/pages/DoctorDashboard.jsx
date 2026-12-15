import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../api/client';
import ClinicalRecordModal from '../components/ClinicalRecordModal';

function getInitials(name) {
  const parts = String(name || 'P').trim().split(/\s+/);
  if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  return String(name || 'P').slice(0, 2).toUpperCase();
}

export default function DoctorDashboard() {
  const navigate = useNavigate();
  const historyRef = useRef(null);

  const [assessments, setAssessments] = useState([]);
  const [selected, setSelected] = useState(null);
  const [doctorNotes, setDoctorNotes] = useState('');
  const [filter, setFilter] = useState('all'); // 'all' | 'pending' | 'priority' | 'reviewed'
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [lastSyncedAt, setLastSyncedAt] = useState(null);

  const fetchAssessments = async (silent = false) => {
    if (!silent) setLoading(true);
    setError('');
    try {
      const { data } = await api.get('/assessments', {
        params: { _t: Date.now() },
      });
      setAssessments(Array.isArray(data) ? data : []);
      setLastSyncedAt(new Date());
    } catch (err) {
      if (!silent) {
        setError(err.response?.data?.message || 'Failed to load assessments.');
      }
    } finally {
      if (!silent) setLoading(false);
    }
  };

  useEffect(() => {
    fetchAssessments(false);

    // Live Sync: poll every 4s + instant refresh on focus, visibility, or cross-tab broadcast
    const interval = setInterval(() => fetchAssessments(true), 4000);
    const onFocus = () => fetchAssessments(true);
    const onVisibility = () => {
      if (document.visibilityState === 'visible') fetchAssessments(true);
    };
    const onStorage = (e) => {
      if (e.key === 'streecheck_last_sync') fetchAssessments(true);
    };

    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('storage', onStorage);

    let channel;
    if (typeof BroadcastChannel !== 'undefined') {
      channel = new BroadcastChannel('streecheck_assessments');
      channel.onmessage = () => fetchAssessments(true);
    }

    return () => {
      clearInterval(interval);
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('storage', onStorage);
      if (channel) channel.close();
    };
  }, []);

  const stats = useMemo(() => {
    const total = assessments.length;
    const pending = assessments.filter((a) => a.status === 'pending').length;
    const reviewed = assessments.filter((a) => a.status === 'reviewed').length;
    const priority = assessments.filter(
      (a) => a.riskLevel === 'Urgent' || a.riskLevel === 'High'
    ).length;
    return { total, pending, reviewed, priority };
  }, [assessments]);

  const filteredAssessments = useMemo(() => {
    if (filter === 'pending') return assessments.filter((a) => a.status === 'pending');
    if (filter === 'reviewed') return assessments.filter((a) => a.status === 'reviewed');
    if (filter === 'priority') {
      return assessments.filter((a) => a.riskLevel === 'Urgent' || a.riskLevel === 'High');
    }
    return assessments;
  }, [assessments, filter]);

  const openDetail = (item) => {
    setSelected(item);
    setDoctorNotes(item.doctorNotes || '');
  };

  const handleSaveStatus = async (status = 'reviewed') => {
    if (!selected) return;
    setSaving(true);
    try {
      const { data } = await api.patch(`/assessments/${selected._id}`, {
        status,
        doctorNotes,
      });
      setAssessments((prev) => prev.map((a) => (a._id === data._id ? data : a)));
      setSelected(data);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to update assessment.');
    } finally {
      setSaving(false);
    }
  };

  const jumpToHistory = () => {
    setFilter('all');
    historyRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  return (
    <div className="ws-shell">
      {/* Workstation Topbar (Direct access, no Sign In / Sign Out) */}
      <header className="ws-topbar">
        <div className="ws-brand-group">
          <div className="topbar-logos">
            <img src="/logos/drishti-logo.png" alt="DRISHTI CPS Foundation" />
            <img src="/logos/charak-logo.png" alt="Charak Center for Digital Healthcare" />
          </div>
          <img
            src="/logos/streecheck-app-logo.svg"
            alt="StreeCheck"
            style={{ width: '38px', height: '38px', borderRadius: '9px', flexShrink: 0 }}
          />
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              <strong style={{ fontSize: '1.05rem', color: '#0f172a' }}>StreeCheck Doctor</strong>
              <span className="role-pill role-doctor">Workstation</span>
            </div>
            <div className="ws-status-row">
              <span className="ws-sync-pill">
                <span className="ws-sync-dot" />
                Live Sync Active
              </span>
              <span className="ws-station-tag">CLINICAL TABLET STATION</span>
            </div>
          </div>
        </div>

        <div className="ws-topbar-actions" style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          <button
            type="button"
            onClick={jumpToHistory}
            className="btn btn-outline btn-sm"
            style={{ borderColor: '#d97706', color: '#b45309' }}
          >
            Assessment History ({stats.total})
          </button>
          <button
            type="button"
            onClick={() => fetchAssessments(false)}
            className="btn btn-outline btn-sm"
            disabled={loading}
          >
            {loading ? 'Syncing...' : 'Refresh'}
          </button>
        </div>
      </header>

      <main className="ws-container">
        {/* Hero Action Card: Start New Patient */}
        <section className="ws-hero-banner">
          <div className="ws-hero-left">
            <div className="ws-hero-plus">+</div>
            <div>
              <h1 style={{ margin: 0, fontSize: '1.25rem', letterSpacing: '0.01em' }}>
                START NEW PATIENT
              </h1>
              <p style={{ margin: '3px 0 0', fontSize: '0.88rem', color: '#cbd5e1' }}>
                Begin a new patient details, consent &amp; clinical triage assessment
              </p>
            </div>
          </div>
          <button
            type="button"
            className="ws-hero-cta"
            onClick={() => navigate('/assessment')}
          >
            + START NEW PATIENT
          </button>
        </section>

        {/* 4 KPI Metric Cards */}
        <section className="ws-kpi-grid">
          <div className="ws-kpi-card blue" onClick={() => setFilter('all')} style={{ cursor: 'pointer' }}>
            <div className="ws-kpi-label">Active Patients</div>
            <div className="ws-kpi-value">{stats.total}</div>
            <div className="ws-kpi-sub">Total Screened Patients</div>
          </div>
          <div className="ws-kpi-card amber" onClick={() => setFilter('pending')} style={{ cursor: 'pointer' }}>
            <div className="ws-kpi-label">Pending Reviews</div>
            <div className="ws-kpi-value">{stats.pending}</div>
            <div className="ws-kpi-sub">Pending Doctor Review</div>
          </div>
          <div className="ws-kpi-card green" onClick={() => setFilter('reviewed')} style={{ cursor: 'pointer' }}>
            <div className="ws-kpi-label">Validated Assessments</div>
            <div className="ws-kpi-value">{stats.reviewed}</div>
            <div className="ws-kpi-sub">Validated Records</div>
          </div>
          <div className="ws-kpi-card red" onClick={() => setFilter('priority')} style={{ cursor: 'pointer' }}>
            <div className="ws-kpi-label">Priority Clinical Triage</div>
            <div className="ws-kpi-value">{stats.priority}</div>
            <div className="ws-kpi-sub">Urgent / High Risk</div>
          </div>
        </section>

        {error && <div className="alert alert-error" style={{ marginBottom: '16px' }}>{error}</div>}

        {/* Recent Patients Section */}
        <section className="ws-recent-panel" ref={historyRef}>
          <div className="ws-recent-head">
            <div>
              <h2 style={{ margin: 0, fontSize: '1.15rem', color: '#0f172a' }}>Recent Patients</h2>
              <p className="muted-small" style={{ margin: '3px 0 0' }}>
                Recent patient clinical records, risk stratifications, and assessment history
              </p>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              {[
                { key: 'all', label: `All (${stats.total})` },
                { key: 'pending', label: `Pending (${stats.pending})` },
                { key: 'priority', label: `Urgent/High (${stats.priority})` },
                { key: 'reviewed', label: `Validated (${stats.reviewed})` },
              ].map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setFilter(tab.key)}
                  className={`btn btn-sm ${filter === tab.key ? 'btn-primary' : 'btn-outline'}`}
                >
                  {tab.label}
                </button>
              ))}
              <span className="ws-sync-pill">
                <span className="ws-sync-dot" />
                Live{lastSyncedAt ? ` · ${lastSyncedAt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}` : ''}
              </span>
            </div>
          </div>

          {loading ? (
            <div style={{ padding: '1.5rem 0', color: '#64748b' }}>Loading patient records...</div>
          ) : filteredAssessments.length === 0 ? (
            <div
              style={{
                padding: '2rem 1rem',
                textAlign: 'center',
                border: '1px dashed #cbd5e1',
                borderRadius: '10px',
                color: '#64748b',
              }}
            >
              No patient assessments match this filter. Click <strong>+ START NEW PATIENT</strong> above to begin.
            </div>
          ) : (
            <div className="ws-patient-list">
              {filteredAssessments.map((item) => {
                const name =
                  item.patientDetails?.patientName ||
                  item.patient?.name ||
                  item.patientDetails?.subjectId ||
                  'Patient';
                const subjectId = item.patientDetails?.subjectId || item._id.slice(-6).toUpperCase();
                const age = item.patientDetails?.age || item.patient?.age;
                const phone = item.patientDetails?.phone || item.patient?.phone;

                return (
                  <div
                    key={item._id}
                    className="ws-patient-row"
                    onClick={() => openDetail(item)}
                  >
                    <div className="ws-patient-left">
                      <div className="ws-patient-avatar">{getInitials(name)}</div>
                      <div style={{ minWidth: 0 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                          <strong style={{ fontSize: '0.98rem', color: '#0f172a' }}>{name}</strong>
                          <span
                            style={{
                              fontSize: '0.72rem',
                              fontWeight: 700,
                              background: '#f1f5f9',
                              color: '#334155',
                              padding: '2px 7px',
                              borderRadius: '6px',
                            }}
                          >
                            {subjectId}
                          </span>
                        </div>
                        <div className="muted-small" style={{ marginTop: '2px' }}>
                          {age ? `${age} yrs` : 'Age N/A'}
                          {phone ? ` · ${phone}` : ''}
                          {item.patientDetails?.institutionName ? ` · ${item.patientDetails.institutionName}` : ''}
                          {' · '}
                          {new Date(item.createdAt).toLocaleString()}
                        </div>
                      </div>
                    </div>

                    <div className="ws-patient-right">
                      <span className="muted-small" style={{ fontWeight: 600 }}>
                        Score: {item.riskScore ?? 0} pts · {item.answers?.length || 0} findings
                      </span>
                      <span className={`risk-badge risk-${(item.riskLevel || 'Low').toLowerCase()}`}>
                        {item.riskLevel}
                      </span>
                      <span className={`status-badge status-${item.status}`}>
                        {item.status === 'update_requested' ? 'Update Requested' : item.status}
                      </span>
                      <button
                        type="button"
                        className="btn btn-sm btn-outline"
                        onClick={(e) => {
                          e.stopPropagation();
                          openDetail(item);
                        }}
                      >
                        View Report
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {selected && (
          <ClinicalRecordModal
            assessment={selected}
            doctorNotes={doctorNotes}
            setDoctorNotes={setDoctorNotes}
            saving={saving}
            onSaveStatus={handleSaveStatus}
            onClose={() => setSelected(null)}
          />
        )}
      </main>
    </div>
  );
}
