import { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import api from '../api/client';

export default function DoctorDashboard() {
  const { user, logout } = useAuth();
  const [assessments, setAssessments] = useState([]);
  const [selected, setSelected] = useState(null);
  const [doctorNotes, setDoctorNotes] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const fetchAssessments = async () => {
    setLoading(true);
    setError('');
    try {
      const { data } = await api.get('/assessments');
      setAssessments(data);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load assessments.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAssessments();
  }, []);

  const openDetail = (item) => {
    setSelected(item);
    setDoctorNotes(item.doctorNotes || '');
  };

  const handleMarkReviewed = async (e) => {
    e.preventDefault();
    if (!selected) return;
    setSaving(true);
    try {
      const { data } = await api.patch(`/assessments/${selected._id}`, {
        status: 'reviewed',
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

  return (
    <div className="page-shell">
      <header className="topbar">
        <div className="topbar-brand">
          <strong>StreeCheck</strong>
          <span className="role-pill role-doctor">Doctor</span>
        </div>
        <div className="topbar-actions">
          <span className="user-greeting">Dr. {user?.name}</span>
          <button onClick={logout} className="btn btn-outline">
            Sign Out
          </button>
        </div>
      </header>

      <main className="container">
        <div className="dashboard-header">
          <div>
            <h1>Doctor Dashboard</h1>
            <p className="subtitle">Review patient self-assessment reports</p>
          </div>
          <button onClick={fetchAssessments} className="btn btn-outline" disabled={loading}>
            Refresh
          </button>
        </div>

        {error && <div className="alert alert-error">{error}</div>}

        {loading ? (
          <div className="card">Loading patient reports...</div>
        ) : assessments.length === 0 ? (
          <div className="card">No assessments submitted yet.</div>
        ) : (
          <div className="card table-card">
            <table className="reports-table">
              <thead>
                <tr>
                  <th>Patient Name</th>
                  <th>Date</th>
                  <th>Symptoms</th>
                  <th>Risk Level</th>
                  <th>Status</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {assessments.map((item) => (
                  <tr key={item._id} onClick={() => openDetail(item)} className="clickable-row">
                    <td>
                      <strong>{item.patient?.name || 'Unknown'}</strong>
                      <div className="muted-small">{item.patient?.email}</div>
                    </td>
                    <td>{new Date(item.createdAt).toLocaleDateString()}</td>
                    <td>{item.answers?.length || 0}</td>
                    <td>
                      <span className={`risk-badge risk-${item.riskLevel.toLowerCase()}`}>
                        {item.riskLevel}
                      </span>
                    </td>
                    <td>
                      <span className={`status-badge status-${item.status}`}>
                        {item.status}
                      </span>
                    </td>
                    <td>
                      <button
                        type="button"
                        className="btn btn-sm btn-outline"
                        onClick={(e) => {
                          e.stopPropagation();
                          openDetail(item);
                        }}
                      >
                        View
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {selected && (
          <div className="modal-backdrop" onClick={() => setSelected(null)}>
            <div className="card modal-card" onClick={(e) => e.stopPropagation()}>
              <div className="modal-header">
                <div>
                  <h2>{selected.patient?.name || 'Patient Report'}</h2>
                  <p className="subtitle">
                    {selected.patient?.email}
                    {selected.patient?.age ? ` • Age ${selected.patient.age}` : ''}
                    {selected.patient?.phone ? ` • ${selected.patient.phone}` : ''}
                  </p>
                </div>
                <button className="btn btn-outline btn-sm" onClick={() => setSelected(null)}>
                  Close
                </button>
              </div>

              <div className="summary-grid">
                <div className="summary-item">
                  <span className="summary-label">Risk Level</span>
                  <span className={`risk-badge risk-${selected.riskLevel.toLowerCase()}`}>
                    {selected.riskLevel} (Score: {selected.riskScore})
                  </span>
                </div>
                <div className="summary-item">
                  <span className="summary-label">Status</span>
                  <span className={`status-badge status-${selected.status}`}>{selected.status}</span>
                </div>
              </div>

              {selected.patientDetails?.subjectId && (
                <div className="detail-section">
                  <h4>Patient Study Details</h4>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '0.5rem', fontSize: '0.9rem' }}>
                    <div><strong>Patient ID:</strong> {selected.patientDetails.subjectId}</div>
                    <div><strong>Institution:</strong> {selected.patientDetails.institutionName}</div>
                    <div><strong>Age:</strong> {selected.patientDetails.age} yrs</div>
                    <div>
                      <strong>Height / Weight:</strong>{' '}
                      {selected.patientDetails.heightNotSure
                        ? 'Not sure'
                        : selected.patientDetails.height
                          ? `${selected.patientDetails.height} cm`
                          : '—'}{' '}
                      /{' '}
                      {selected.patientDetails.weightNotSure
                        ? 'Not sure'
                        : selected.patientDetails.weight
                          ? `${selected.patientDetails.weight} kg`
                          : '—'}
                    </div>
                  </div>
                </div>
              )}

              {selected.consent?.consentImage && (
                <div className="detail-section">
                  <h4>Participant Consent &amp; Photo</h4>
                  <img
                    src={selected.consent.consentImage}
                    alt="Patient consent"
                    style={{ maxHeight: '180px', borderRadius: '8px', border: '1px solid #cbd5e1' }}
                  />
                </div>
              )}

              <div className="detail-section">
                <h4>Reported Symptoms ({selected.answers?.length || 0})</h4>
                {selected.answers?.length ? (
                  <ul className="symptom-list">
                    {selected.answers.map((ans, idx) => (
                      <li key={idx}>
                        <span>{ans.questionText}</span>
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.5rem' }}>
                          <span
                            className={`risk-badge risk-${ans.relevance === 'H' ? 'high' : ans.relevance === 'M' ? 'moderate' : 'low'
                              }`}
                          >
                            {ans.relevance === 'H' ? 'High' : ans.relevance === 'M' ? 'Moderate' : 'Low'}
                          </span>
                          <span className="muted-small">Weight {ans.weight}</span>
                        </span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="subtitle">No symptoms selected.</p>
                )}
              </div>

              {selected.additionalNotes && (
                <div className="detail-section">
                  <h4>Patient Notes</h4>
                  <p>{selected.additionalNotes}</p>
                </div>
              )}

              <form onSubmit={handleMarkReviewed} className="form-stack">
                <label>
                  Doctor Notes
                  <textarea
                    rows={3}
                    value={doctorNotes}
                    onChange={(e) => setDoctorNotes(e.target.value)}
                    placeholder="Add clinical observations or next steps..."
                  />
                </label>
                <div className="modal-actions">
                  <button type="submit" className="btn btn-primary" disabled={saving}>
                    {saving ? 'Saving...' : 'Mark as Reviewed'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
