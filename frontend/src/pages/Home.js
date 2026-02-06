import React from 'react';
import './Home.css';
import { Link } from 'react-router-dom';

const Home = () => {
  return (
    <div className="home-page">
      <section className="hero-section">
        <div className="hero-content">
          <h1>Welcome to the 🧠 Smart Study Planner</h1>
          <p>Your personal AI-powered assistant to organize, optimize, and conquer your studies. Let's make learning smarter, not harder.</p>
          <Link to="/register" className="cta-button">Get Started for Free</Link>
        </div>
      </section>
      <section className="features-section">
        <h2>Why Choose Us?</h2>
        <div className="features-grid">
          <div className="feature-card">
            <h3>OCR Topic Import</h3>
            <p>Instantly digitize your syllabus or notes by simply uploading a file. No more manual typing.</p>
          </div>
          <div className="feature-card">
            <h3>AI Difficulty Estimator</h3>
            <p>Our smart algorithm analyzes your topics and estimates their difficulty to create a balanced study plan.</p>
          </div>
          <div className="feature-card">
            <h3>Interactive Calendar</h3>
            <p>Visualize your entire study schedule on a dynamic calendar and track your progress with an integrated checklist.</p>
          </div>
          <div className="feature-card">
            <h3>Insightful Analytics</h3>
            <p>Monitor your study habits, track completion rates, and identify areas for improvement with beautiful charts.</p>
          </div>
        </div>
      </section>
    </div>
  );
};

export default Home;
