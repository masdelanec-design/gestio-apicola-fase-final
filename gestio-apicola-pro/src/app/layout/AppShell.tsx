import { useRef } from 'react';
import { Outlet } from 'react-router-dom';
import { BottomNav } from './BottomNav';
import { Sidebar } from './Sidebar';
import { TopBar } from './TopBar';
import { UpdateBanner } from './UpdateBanner';

export function AppShell() {
  const mainRef = useRef<HTMLElement>(null);
  return (
    <div className="shell">
      {/* No és un enllaç #ancora: amb HashRouter canviaria la ruta. */}
      <button type="button" className="skip-link" onClick={() => mainRef.current?.focus()}>Salta al contingut</button>
      <Sidebar />
      <div className="shell__body">
        <TopBar />
        <main id="main" className="main" ref={mainRef} tabIndex={-1}>
          <Outlet />
        </main>
      </div>
      <BottomNav />
      <UpdateBanner />
    </div>
  );
}
