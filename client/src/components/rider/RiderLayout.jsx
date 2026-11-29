import { useCallback, useEffect, useRef, useState } from 'react';
import { NavLink, Outlet } from 'react-router-dom';
import { createSocket } from '../../services/socket.js';
import { RiderNavbar } from './RiderNavbar.jsx';
import { RIDER_NAV_ITEMS, RiderSidebar } from './RiderSidebar.jsx';

export function RiderLayout() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [socketConnected, setSocketConnected] = useState(false);
  const listenersRef = useRef(new Set());
  const socketRef = useRef(null);
  const joinedOrdersRef = useRef(new Set());

  useEffect(() => {
    const client = createSocket();
    socketRef.current = client;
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
      for (const orderId of joinedOrdersRef.current) {
        client.emit('join:order', orderId);
      }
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
      socketRef.current = null;
      client.disconnect();
    };
  }, []);

  const joinOrderRoom = useCallback((orderId) => {
    if (!orderId) return;
    joinedOrdersRef.current.add(orderId);
    if (socketRef.current?.connected) {
      socketRef.current.emit('join:order', orderId);
    }
  }, []);

  const leaveOrderRoom = useCallback((orderId) => {
    if (!orderId) return;
    joinedOrdersRef.current.delete(orderId);
    socketRef.current?.emit('leave:order', orderId);
  }, []);

  const subscribeRiderEvents = useCallback((handler) => {
    listenersRef.current.add(handler);
    return () => {
      listenersRef.current.delete(handler);
    };
  }, []);

  return (
    <div className="min-h-screen flex bg-ivory text-ink pb-16 lg:pb-0">
      <RiderSidebar mobileOpen={mobileOpen} onClose={() => setMobileOpen(false)} />
      <div className="flex-1 flex flex-col min-w-0">
        <RiderNavbar onOpenSidebar={() => setMobileOpen(true)} socketConnected={socketConnected} />
        <main className="flex-1 p-4 sm:p-6 max-w-5xl w-full mx-auto">
          <Outlet context={{ socketConnected, subscribeRiderEvents, joinOrderRoom, leaveOrderRoom }} />
        </main>
      </div>

      {/* Mobile bottom tab bar for comfortable one-handed operation */}
      <nav
        aria-label="Mobile rider tabs"
        className="lg:hidden fixed bottom-0 inset-x-0 bg-surface border-t border-border grid grid-cols-5 h-16 z-30"
      >
        {RIDER_NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                `flex flex-col items-center justify-center gap-1 text-[11px] font-medium ${
                  isActive ? 'text-forest bg-sage/35' : 'text-ink/70'
                }`
              }
            >
              <Icon className="w-4 h-4" />
              <span>{item.label}</span>
            </NavLink>
          );
        })}
      </nav>
    </div>
  );
}
