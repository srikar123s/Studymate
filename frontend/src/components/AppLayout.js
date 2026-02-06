import React from 'react';
import Header from '../components/Header';
import AssistantChat from '../components/AssistantChat';

const AppLayout = ({ children }) => {
  return (
    <div>
      <Header />
      <main>{children}</main>
      <AssistantChat />
    </div>
  );
};

export default AppLayout;
