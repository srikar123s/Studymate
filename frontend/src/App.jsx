import React from 'react';
import { BrowserRouter as Router, Routes, Route } from 'react-router-dom';
import { Toaster } from 'react-hot-toast';
import { AuthProvider } from './contexts/AuthContext.jsx';
import Header from './components/Header.jsx';
import ProtectedRoute from './components/ProtectedRoute.jsx';
import Dashboard from './pages/Dashboard.jsx';
import Login from './pages/Login.jsx';
import Register from './pages/Register.jsx';
import MakeSchedule from './pages/MakeSchedule.jsx';
import ViewSchedule from './pages/ViewSchedule.jsx';
import Profile from './pages/Profile.jsx';
import Analytics from './pages/Analytics.jsx';
import './App.css';

import AppLayout from './components/AppLayout.jsx';
import Home from './pages/Home.jsx';

import Chatbot from './components/Chatbot.jsx';

function App() {
  return (
    <AuthProvider>
      <Router>
        <Toaster />
        <div className="App">
          <Header />
          <Routes>
            <Route path="/login" element={<Login />} />
            <Route path="/register" element={<Register />} />
            <Route path="/" element={<AppLayout><Home /></AppLayout>} />
            <Route path="/dashboard" element={<ProtectedRoute><AppLayout><Dashboard /></AppLayout></ProtectedRoute>} />
            <Route path="/make-schedule" element={<ProtectedRoute><AppLayout><MakeSchedule /></AppLayout></ProtectedRoute>} />
            <Route path="/view-schedule" element={<ProtectedRoute><AppLayout><ViewSchedule /></AppLayout></ProtectedRoute>} />
            <Route path="/analytics" element={<ProtectedRoute><AppLayout><Analytics /></AppLayout></ProtectedRoute>} />
            <Route path="/profile" element={<ProtectedRoute><AppLayout><Profile /></AppLayout></ProtectedRoute>} />
          </Routes>
          <Chatbot />
        </div>
      </Router>
    </AuthProvider>
  );
}

export default App;
