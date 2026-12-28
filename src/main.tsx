import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './global.css';
import { PortfolioApp } from './components/PortfolioApp';
import initialProjects from './data/projects.json';
import type { ProjectRepo } from './types/portfolio';

const rootEl = document.getElementById('root');
if (!rootEl) {
  throw new Error('Root element #root not found');
}

createRoot(rootEl).render(
  <StrictMode>
    <PortfolioApp initialProjects={initialProjects as ProjectRepo[]} />
  </StrictMode>
);
