import React, { useEffect, useState } from 'react';
import ReactDOM from 'react-dom/client';
import './index.css';
import App from './App';
import PublicHistoricalStatsArchive from './PublicHistoricalStatsArchive';
import ArchiveFooter from './components/ArchiveFooter';
import ArchiveHeroHeader from './components/ArchiveHeroHeader';
import ArchiveNavigation from './components/ArchiveNavigation';
import LegacyAppPublicNavBridge from './LegacyAppPublicNavBridge';
import { getArchiveWorld } from './config/world';

const getHashRoute = () => window.location.hash.replace('#', '');

const RootRouter = () => {
  const [route, setRoute] = useState(getHashRoute());

  useEffect(() => {
    const onHashChange = () => setRoute(getHashRoute());
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  // Malcolm's stats archive is Top 100 only; a Regen link opens the archive app instead.
  if (route === 'stats-archive' && getArchiveWorld().sheet) {
    return (
      <div className="min-h-screen bg-gray-50">
        <ArchiveHeroHeader world={getArchiveWorld()} showStatus={false} />
        <ArchiveNavigation activeTab="stats-archive" setActiveTab={() => {}} />
        <main className="max-w-7xl mx-auto px-6 py-8">
          <PublicHistoricalStatsArchive />
        </main>
        <ArchiveFooter />
      </div>
    );
  }

  return (
    <React.Fragment>
      <LegacyAppPublicNavBridge />
      <App />
    </React.Fragment>
  );
};

const root = ReactDOM.createRoot(document.getElementById('root'));
root.render(<RootRouter />);
