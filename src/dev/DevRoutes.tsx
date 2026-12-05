// Development-only routes under /dev/. MainLayout lazy-loads this file only when import.meta.env.DEV is true.
import { Route, Routes } from 'react-router-dom';

import ComponentsDemo from './ComponentsDemo';

export default function DevRoutes() {
  return (
    <Routes>
      <Route path="/dev/components" element={<ComponentsDemo />} />
    </Routes>
  );
}
