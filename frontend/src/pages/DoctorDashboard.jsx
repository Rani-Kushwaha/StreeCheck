import { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import api from '../api/client';
import ClinicalRecordModal from '../components/ClinicalRecordModal';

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
                        {item.status === 'update_requested' ? 'Update Requested' : item.status}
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
