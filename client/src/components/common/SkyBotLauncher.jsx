import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import mascot from '../../assets/branding/skybot.png';

export default function SkyBotLauncher() {
  const location = useLocation();
  if (location.pathname === '/chat') return null;

  return (
    <Link to="/chat" aria-label="Open SkyBot chat" className="skybot-launcher">
      <img src={mascot} alt="" className="bot-avatar" />
      <span>SkyBot</span>
    </Link>
  );
}
