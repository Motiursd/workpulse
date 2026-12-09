import React from 'react';
import { AuthProvider } from './context/AuthContext';
import { AppProvider } from './context/AppContext';
import DashboardLayout from './components/DashboardLayout';
import Dashboard from './pages/Dashboard';

function App() {
  return (
    <AuthProvider>
      <AppProvider>
        <DashboardLayout>
          <Dashboard />
        </DashboardLayout>
      </AppProvider>
    </AuthProvider>
  );
}

export default App;