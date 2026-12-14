import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import SignIn from './pages/SignIn';
import SignUp from './pages/SignUp';
import SelfAssessment from './pages/SelfAssessment';
import DoctorDashboard from './pages/DoctorDashboard';

function ProtectedRoute({ role, children }) {
  const { user, token } = useAuth();
  if (!token || !user) {
    return <Navigate to="/signin" replace />;
  }
  if (role && user.role !== role) {
    return (
      <Navigate
        to={user.role === 'doctor' ? '/doctor/dashboard' : '/assessment'}
        replace
      />
    );
  }
  return children;
}

function HomeRedirect() {
  const { user, token } = useAuth();
  if (!token || !user) return <Navigate to="/signin" replace />;
  return (
    <Navigate
      to={user.role === 'doctor' ? '/doctor/dashboard' : '/assessment'}
      replace
    />
  );
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<HomeRedirect />} />
          <Route path="/signin" element={<SignIn />} />
          <Route path="/signup" element={<SignUp />} />
          <Route
            path="/assessment"
            element={
              <ProtectedRoute role="patient">
                <SelfAssessment />
              </ProtectedRoute>
            }
          />
          <Route
            path="/doctor/dashboard"
            element={
              <ProtectedRoute role="doctor">
                <DoctorDashboard />
              </ProtectedRoute>
            }
          />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}
