import { HashRouter, Routes, Route } from 'react-router-dom';
import SignIn from './features/auth/SignIn';
import SignUp from './features/auth/SignUp';
import { ProtectedRoute } from './features/auth/ProtectedRoute';
import CaseList from './features/cases/CaseList';
import CaseDetail from './features/cases/CaseDetail';

function App() {
  return (
    <HashRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <Routes>
        <Route path="/login" element={<SignIn />} />
        <Route path="/signup" element={<SignUp />} />
        <Route
          path="/cases"
          element={
            <ProtectedRoute>
              <CaseList />
            </ProtectedRoute>
          }
        />
        <Route
          path="/cases/:caseId"
          element={
            <ProtectedRoute>
              <CaseDetail />
            </ProtectedRoute>
          }
        />
        <Route path="/" element={<div>Mygr8</div>} />
      </Routes>
    </HashRouter>
  );
}

export default App;
