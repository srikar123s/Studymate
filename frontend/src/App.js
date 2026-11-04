import React from 'react';
import { BrowserRouter as Router, Routes, Route } from 'react-router-dom';
import { Toaster } from 'react-hot-toast';
import { AuthProvider } from './contexts/AuthContext.js';
import Header from './components/Header.js';
import ProtectedRoute from './components/ProtectedRoute.js';
import Dashboard from './pages/Dashboard.js';
import Login from './pages/Login.js';
import Register from './pages/Register.js';
import MakeSchedule from './pages/MakeSchedule.js';
import ViewSchedule from './pages/ViewSchedule.js';
import Profile from './pages/Profile.js';
import Analytics from './pages/Analytics.js';
import './App.css';

import AppLayout from './components/AppLayout.js';
import Home from './pages/Home.js';

import Chatbot from './components/Chatbot.js';

function App() {
  return (
    <AuthProvider>
      <Router>
        <Toaster />
        <div className="App">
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
