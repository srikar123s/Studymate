import React from 'react';
import Header from '../components/Header.jsx';
import AssistantChat from '../components/AssistantChat.jsx';

const AppLayout = ({ children }) => {
	return (
		<div>
			
			<main>{children}</main>
			<AssistantChat />
		</div>
	);
};

export default AppLayout;
