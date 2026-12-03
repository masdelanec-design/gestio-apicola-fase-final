import { HashRouter, MemoryRouter, Route, Routes } from 'react-router-dom';
import { ApiariesPage } from '../features/apiaries/ApiariesPage';
import { ApiaryDetailPage } from '../features/apiaries/ApiaryDetailPage';
import { ApiaryFormPage } from '../features/apiaries/ApiaryFormPage';
import { DashboardPage } from '../features/dashboard/DashboardPage';
import { HiveDetailPage } from '../features/hives/HiveDetailPage';
import { HiveFormPage } from '../features/hives/HiveFormPage';
import { HivesPage } from '../features/hives/HivesPage';
import { SearchPage } from '../features/search/SearchPage';
import { InspectionsPage } from '../features/field/InspectionsPage';
import { IncidentsPage } from '../features/field/IncidentsPage';
import { QueensPage } from '../features/queens/QueensPage';
import { TreatmentsPage } from '../features/husbandry/TreatmentsPage';
import { FeedingsPage } from '../features/husbandry/FeedingsPage';
import { BreedingPage } from '../features/husbandry/BreedingPage';
import { HarvestsPage } from '../features/husbandry/HarvestsPage';
import { WorkersPage } from '../features/workers/WorkersPage';
import { ExchangePage } from '../features/exchange/ExchangePage';
import { MapPage } from '../features/map/MapPage';
import { ReportsPage } from '../features/reports/ReportsPage';
import { TrashPage } from '../features/trash/TrashPage';
import { ModulesPage } from '../features/modules/ModulesPage';
import { NotFoundPage } from '../features/modules/NotFoundPage';
import { PlannedModulePage } from '../features/modules/PlannedModulePage';
import { SettingsPage } from '../features/settings/SettingsPage';
import { AppShell } from './layout/AppShell';
import { MODULES, isImplemented } from './modules';

// Dins d'una pàgina publicada l'adreça no pot portar rutes (#/ruta): s'usa un router en memòria.
const Router = import.meta.env.VITE_EMBEDDED === 'true' ? MemoryRouter : HashRouter;

/** HashRouter: funciona igual des d'un servidor estàtic, d'un fitxer local i dins de Capacitor, i sense connexió. */
export function App() {
  return (
    <Router>
      <Routes>
        <Route element={<AppShell />}>
          <Route index element={<DashboardPage />} />
          <Route path="apiaris" element={<ApiariesPage />} />
          <Route path="apiaris/nou" element={<ApiaryFormPage />} />
          <Route path="apiaris/:id" element={<ApiaryDetailPage />} />
          <Route path="apiaris/:id/editar" element={<ApiaryFormPage />} />
          <Route path="ruscos" element={<HivesPage />} />
          <Route path="ruscos/nou" element={<HiveFormPage />} />
          <Route path="ruscos/:id" element={<HiveDetailPage />} />
          <Route path="ruscos/:id/editar" element={<HiveFormPage />} />
          <Route path="revisions" element={<InspectionsPage />} />
          <Route path="incidencies" element={<IncidentsPage />} />
          <Route path="reines" element={<QueensPage />} />
          <Route path="tractaments" element={<TreatmentsPage />} />
          <Route path="alimentacio" element={<FeedingsPage />} />
          <Route path="reproduccio" element={<BreedingPage />} />
          <Route path="collites" element={<HarvestsPage />} />
          <Route path="treballadors" element={<WorkersPage />} />
          <Route path="intercanvi" element={<ExchangePage />} />
          <Route path="mapa" element={<MapPage />} />
          <Route path="informes" element={<ReportsPage />} />
          <Route path="cerca" element={<SearchPage />} />
          <Route path="paperera" element={<TrashPage />} />
          <Route path="mes" element={<ModulesPage />} />
          <Route path="configuracio" element={<SettingsPage />} />
          {MODULES.filter((m) => !isImplemented(m)).map((m) => (
            <Route key={m.id} path={m.path.slice(1)} element={<PlannedModulePage module={m} />} />
          ))}
          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Routes>
    </Router>
  );
}
