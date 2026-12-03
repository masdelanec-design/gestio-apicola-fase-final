import { createContext, useContext, type ReactNode } from 'react';
import type { DeviceIdentity } from '../data/meta';

const DeviceContext = createContext<DeviceIdentity | null>(null);

export function DeviceProvider({ identity, children }: { identity: DeviceIdentity; children: ReactNode }) {
  return <DeviceContext.Provider value={identity}>{children}</DeviceContext.Provider>;
}

export function useDevice(): DeviceIdentity {
  const value = useContext(DeviceContext);
  if (!value) throw new Error('useDevice s\'ha d\'usar dins de DeviceProvider');
  return value;
}
