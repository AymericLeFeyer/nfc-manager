import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { VibeToaster } from 'vibe-design';
import { App } from './App';
import './index.css';

// anciennes adresses de l'interface (#/tags/x, #/history…) : on les ramène sur les nouvelles
const OLD: Record<string, string> = { history: '/historique', settings: '/reglages', help: '/aide' };
if (location.hash.startsWith('#/')) {
  const [path, qs] = location.hash.slice(1).split('?');
  const first = path.split('/')[1] ?? '';
  const to = OLD[first] ?? (first === 'tags' ? path : '/tags');
  history.replaceState(null, '', to + (qs ? `?${qs}` : ''));
}

const qc = new QueryClient({ defaultOptions: { queries: { staleTime: 10_000, retry: 1 } } });

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={qc}>
      <BrowserRouter>
        <App />
      </BrowserRouter>
      <VibeToaster />
    </QueryClientProvider>
  </StrictMode>,
);
