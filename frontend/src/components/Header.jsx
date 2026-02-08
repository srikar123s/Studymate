import React from 'react';
import { NavLink } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext.jsx';
import './Header.css';

const Header = () => {
  const { isAuthenticated } = useAuth();

  return (
    <header className="app-header">
      <div className="header-logo">
        <NavLink to={isAuthenticated ? "/dashboard" : "/"}>🧠 Smart Study Planner</NavLink>
      </div>
      <nav className="header-nav">
        {isAuthenticated ? (
          <>
            <NavLink to="/dashboard">Dashboard</NavLink>
            <NavLink to="/make-schedule">Make Schedule</NavLink>
            <NavLink to="/view-schedule">View Schedule</NavLink>
            <NavLink to="/analytics">Analytics</NavLink>
            <NavLink to="/profile">Profile</NavLink>
          </>
        ) : (
          <>
            <NavLink to="/login">Login</NavLink>
            <NavLink to="/register">Sign Up</NavLink>
          </>
        )}
      </nav>
    </header>
  );
};

export default Header;
