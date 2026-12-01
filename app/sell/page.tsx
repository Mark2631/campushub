import Header from '../../components/Header';
import BottomNav from '../../components/BottomNav';
import PublicSellerSubmission from '../../components/PublicSellerSubmission';

export default function SellPage() {
  return <div className="min-h-screen bg-slate-50 pb-28 text-slate-900 dark:bg-slate-950 dark:text-white"><Header /><main className="mx-auto w-full max-w-3xl px-4 py-6"><PublicSellerSubmission /></main><BottomNav /></div>;
}
