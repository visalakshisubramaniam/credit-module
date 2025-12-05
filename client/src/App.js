// client/src/App.js

import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { jwtDecode } from "jwt-decode";


import Login from './components/Login';
import ProtectedRoute from './components/ProtectedRoute';

// Staff components
import StudentList from './components/StudentList';
import AddStudent from './components/AddStudent';
import UploadResults from './components/UploadResults';
import StudentSemesters from './components/StudentSemesters';
import StudentCredits from './components/StudentCredits';
import LedgerEntries from './components/LedgerEntries';

// Student dashboard
import StudentDashboard from './components/StudentDashboard';

function App() {
  return (
    <Router>
      <Routes>
        {/* -------------------- LOGIN PAGE -------------------- */}
        <Route path="/login" element={<Login />} />

        {/* -------------------- STAFF ROUTES -------------------- */}
        <Route
          path="/"
          element={
            <ProtectedRoute role="staff">
              <StudentList />
            </ProtectedRoute>
          }
        />

        <Route
          path="/add-student"
          element={
            <ProtectedRoute role="staff">
              <AddStudent />
            </ProtectedRoute>
          }
        />

        <Route
          path="/upload-results"
          element={
            <ProtectedRoute role="staff">
              <UploadResults />
            </ProtectedRoute>
          }
        />

        <Route
          path="/student/:id/semesters"
          element={
            <ProtectedRoute role="staff">
              <StudentSemesters />
            </ProtectedRoute>
          }
        />

        <Route
          path="/student/:id/credits"
          element={
            <ProtectedRoute role="staff">
              <StudentCredits />
            </ProtectedRoute>
          }
        />

        <Route
          path="/student/:id/ledger"
          element={
            <ProtectedRoute role="staff">
              <LedgerEntries />
            </ProtectedRoute>
          }
        />

        {/* -------------------- STUDENT ROUTE -------------------- */}
        <Route
          path="/dashboard"
          element={
            <ProtectedRoute role="student">
              <StudentDashboard />
            </ProtectedRoute>
          }
        />

        {/* Redirect unknown pages */}
        <Route path="*" element={<Navigate to="/login" replace />} />
      </Routes>
    </Router>
  );
}

export default App;
