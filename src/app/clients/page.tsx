import React, { Suspense } from 'react';
import { CustomersView } from '@/components/customers/customers-view';

export default function ClientsPage() {
  return (
    <Suspense fallback={null}>
      <CustomersView />
    </Suspense>
  );
}
