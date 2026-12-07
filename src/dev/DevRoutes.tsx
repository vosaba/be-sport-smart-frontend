// Development-only routes under /dev/. MainLayout lazy-loads this file only when import.meta.env.DEV is true.
import { Route, Routes } from 'react-router-dom';

import AuthDemo from './AuthDemo';
import ComponentsDemo from './ComponentsDemo';
import GrowthDemo from './GrowthDemo';
import ShellBellDemo from './ShellBellDemo';

export default function DevRoutes() {
  return (
    <Routes>
      <Route path="/dev/components" element={<ComponentsDemo />} />
      <Route path="/dev/shell" element={<ShellBellDemo />} />
      <Route path="/dev/growth" element={<GrowthDemo />} />
      <Route path="/dev/auth" element={<AuthDemo />} />
    </Routes>
  );
}
