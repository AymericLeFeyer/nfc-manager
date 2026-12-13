import { Link, Route, Routes } from 'react-router';
import { Empty } from 'vibe-design';
import { Layout } from '@/components/Layout';
import { ControlPage } from '@/pages/Control';
import { TagsPage } from '@/pages/Tags';
import { TagPage } from '@/pages/TagEdit';
import { HistoryPage } from '@/pages/History';
import { SettingsPage } from '@/pages/Settings';
import { HelpPage } from '@/pages/Help';

export function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<ControlPage />} />
        <Route path="tags" element={<TagsPage />} />
        <Route path="tags/:id" element={<TagPage />} />
        <Route path="historique" element={<HistoryPage />} />
        <Route path="reglages" element={<SettingsPage />} />
        <Route path="aide" element={<HelpPage />} />
        <Route path="*" element={<Empty>Page introuvable. <Link to="/" className="ml-1 text-hud">Retour au contrôle →</Link></Empty>} />
      </Route>
    </Routes>
  );
}
