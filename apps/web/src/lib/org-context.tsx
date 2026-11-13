'use client';

import { createContext, useContext } from 'react';
import type { Permission } from '@spendwise/domain';
import type { Me, Org } from './types';

interface OrgValue {
  org: Org;
  me: Me;
  can: (p: Permission) => boolean;
}

const OrgContext = createContext<OrgValue | null>(null);
export const OrgProvider = OrgContext.Provider;

export function useOrg(): OrgValue {
  const v = useContext(OrgContext);
  if (!v) throw new Error('useOrg must be used inside an organisation page');
  return v;
}
