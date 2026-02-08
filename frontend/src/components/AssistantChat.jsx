import React, { useEffect, useRef, useState } from 'react';
import axios from 'axios';
import { useAuth } from '../contexts/AuthContext.jsx';
import './Chatbot.css';

const AssistantChat = () => {
  const API_BASE = import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000';
  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState([
    { sender: 'bot', text: "Hello! How can I help you with your study plan today?" }
  ]);
  const [input, setInput] = useState('');
  const [typing, setTyping] = useState(false);
  const listRef = useRef(null);
  const { user } = useAuth();

  const authHeaders = () => {
    const def = axios.defaults.headers.common?.['Authorization'];
    if (def) return { Authorization: def };
    try {
      const stored = localStorage.getItem('user');
      if (!stored) return {};
      const parsed = JSON.parse(stored);
      if (parsed?.accessToken) return { Authorization: `Bearer ${parsed.accessToken}` };
    } catch (_) {}
    return {};
  };

  const handleToggle = () => setIsOpen(!isOpen);

  useEffect(() => {
    if (!listRef.current) return;
    listRef.current.scrollTop = listRef.current.scrollHeight;
  }, [messages, typing]);

  useEffect(() => {
    const load = async () => {
      if (!isOpen || !user?.userId) return;
      try {
        const res = await axios.get(`${API_BASE}/api/chat/${user.userId}`, { headers: { ...authHeaders() } });
        const history = Array.isArray(res.data) ? res.data : [];
        const converted = history.flatMap(h => ([
          { sender: 'user', text: h.message },
          { sender: 'bot', text: h.response },
        ]));
        setMessages(prev => (converted.length ? converted : prev));
      } catch (e) {
        // ignore
      }
    };
    load();
  }, [isOpen, user?.userId]);

  const handleSend = async () => {
    if (!input.trim()) return;
    if (!user?.userId) {
      setMessages(m => [...m, { sender: 'bot', text: 'Please login to chat.' }]);
      return;
    }

    const newMessages = [...messages, { sender: 'user', text: input }];
    setMessages(newMessages);
    setInput('');
    setTyping(true);

    try {
      const response = await axios.post(`${API_BASE}/api/chat/`, { message: input, user_id: user.userId }, { headers: { ...authHeaders() } });
      setMessages([...newMessages, { sender: 'bot', text: response.data.response }]);
    } catch (error) {
      console.error('Chatbot error:', error);
      setMessages([...newMessages, { sender: 'bot', text: "Sorry, I'm having trouble connecting." }]);
    } finally {
      setTyping(false);
    }
  };

  return (
    <div className="chatbot-container">
      {isOpen && (
        <div className="chatbot-window">
          <div className="chatbot-header">
            <span>Study Assistant</span>
            <button onClick={handleToggle}>&times;</button>
          </div>
          <div className="chatbot-messages" ref={listRef}>
            {messages.map((msg, index) => (
              <div key={index} className={`message ${msg.sender}`}>
                {msg.text}
              </div>
            ))}
            {typing && (<div className="message bot">Typing...</div>)}
          </div>
          <div className="chatbot-input">
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleSend()}
              placeholder="Ask about your schedule..."
            />
            <button onClick={handleSend}>Send</button>
          </div>
        </div>
      )}{!isOpen && (
        <button className="chatbot-toggle" onClick={handleToggle}>
          💬
        </button>
      )}
    </div>
  );
};

export default AssistantChat;
