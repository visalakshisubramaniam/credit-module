// client/src/components/ProtectedRoute.js
import React from 'react';
import { Navigate } from 'react-router-dom';
import { getToken } from '../api';
import { jwtDecode } from "jwt-decode";


export default function ProtectedRoute({ children, role }) {
  const token = getToken();

  if (!token) return <Navigate to="/login" replace />;

  if (role) {
    try {
      const payload = jwtDecode(token);
      if (payload.role !== role) return <Navigate to="/login" replace />;
    } catch (e) {
      return <Navigate to="/login" replace />;
    }
  }

  return children;
}
