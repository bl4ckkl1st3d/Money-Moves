import { Route } from 'react-router-dom'
import Layout from './components/Layout.jsx'
import Dashboard from './pages/Dashboard.jsx'
import Records from './pages/Records.jsx'
import Forecast from './pages/Forecast.jsx'
import Imports from './pages/Imports.jsx'
import Plan from './pages/Plan.jsx'

// Shared by App.jsx and the dev preview so both always have the same pages.
export const AppRoutes = (
  <Route element={<Layout />}>
    <Route index element={<Dashboard />} />
    <Route path="records" element={<Records />} />
    <Route path="plan" element={<Plan />} />
    <Route path="forecast" element={<Forecast />} />
    <Route path="imports" element={<Imports />} />
  </Route>
)
