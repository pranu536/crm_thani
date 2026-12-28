import { redirect } from 'next/navigation';
// Temporarily disabled Quotations page (component preserved at @/components/quotations/quotations-view)
// import { QuotationsView } from '@/components/quotations/quotations-view';

export default function QuotationsPage() {
  redirect('/');
  // return <QuotationsView />;
}
