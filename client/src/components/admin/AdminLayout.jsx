import { useCallback, useEffect, useRef, useState } from 'react';
import { Outlet } from 'react-router-dom';
import { createAdminSocket } from '../../services/socket.js';
import { AdminNavbar } from './AdminNavbar.jsx';
import { AdminSidebar } from './AdminSidebar.jsx';

export function AdminLayout() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [socketConnected, setSocketConnected] = useState(false);
  const listenersRef = useRef(new Set());

  useEffect(() => {
    const client = createAdminSocket();
    const events = [
      'order:created',
      'order:statusUpdated',
      'order:riderAssigned',
      'payment:updated',
      'rider:locationUpdated',
      'tracking:updated',
      'rider:trackingStopped'
    ];

    client.on('connect', () => {
      setSocketConnected(true);
      client.emit('join:admin');
    });
    client.on('disconnect', () => {
      setSocketConnected(false);
    });

    for (const eventName of events) {
      client.on(eventName, (payload) => {
        for (const handler of listenersRef.current) {
          handler(eventName, payload);
        }
      });
    }

    return () => {
      client.emit('leave:admin');
      client.disconnect();
    };
  }, []);

  const subscribeAdminEvents = useCallback((handler) => {
    listenersRef.current.add(handler);
    return () => {
      listenersRef.current.delete(handler);
    };
  }, []);

  return (
    <div className="min-h-screen flex bg-ivory text-ink">
      <AdminSidebar mobileOpen={mobileOpen} onClose={() => setMobileOpen(false)} />
      <div className="flex-1 flex flex-col min-w-0">
        <AdminNavbar onOpenSidebar={() => setMobileOpen(true)} socketConnected={socketConnected} />
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
          <Outlet context={{ socketConnected, subscribeAdminEvents }} />
        </main>
      </div>
    </div>
  );
}
