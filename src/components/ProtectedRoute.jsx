import React from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export default function ProtectedRoute({
  children,
  requiredPermission,
  loginPath = '/login',
  fallbackPath = '/',
}) {
  const { isAuthenticated, can } = useAuth();

  if (!isAuthenticated) {
    return <Navigate to={loginPath} replace />;
  }

  if (requiredPermission && !can(requiredPermission)) {
    return <Navigate to={fallbackPath} replace />;
  }

  return children;
}