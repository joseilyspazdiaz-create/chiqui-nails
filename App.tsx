/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState } from 'react';
import { Lock } from 'lucide-react';
import { AdminPanel } from './components/AdminPanel';
import { AdminPassphraseModal } from './components/AdminPassphraseModal';
import { CustomerLookupView } from './components/CustomerLookupView';
import { ErrorBoundary } from './components/ErrorBoundary';

export default function App() {
  const [adminProof, setAdminProof] = useState<string | null>(null);
  const [isAdminModalOpen, setIsAdminModalOpen] = useState(false);

  return (
    <ErrorBoundary>
      <div className="min-h-screen matte-rose-canvas flex flex-col justify-between">
        <main className="flex-1 w-full px-4 sm:px-6 pt-10 sm:pt-14 pb-24 flex flex-col justify-center">
          {adminProof ? (
            <AdminPanel
              adminProof={adminProof}
              onUpdateProof={(newProof) => setAdminProof(newProof)}
              onExit={() => setAdminProof(null)}
            />
          ) : (
            <CustomerLookupView />
          )}
        </main>

        {/* Always-visible, prominent bottom "Acceso Admin" bar (compact <= 15% viewport height) */}
        {!adminProof && (
          <footer className="fixed bottom-0 inset-x-0 z-30 px-4 py-3 bg-[#36121D]/90 backdrop-blur-md border-t border-[#D6B26E]/25">
            <div className="max-w-md mx-auto flex items-center justify-center">
              <button
                type="button"
                onClick={() => setIsAdminModalOpen(true)}
                className="w-full sm:w-auto min-w-[210px] min-h-[46px] inline-flex items-center justify-center gap-2 rounded-2xl champagne-banner border border-[#9E7227] text-[#2F101A] font-semibold text-sm px-6 py-2.5 shadow-lg hover:brightness-105 active:scale-[0.98] transition-all duration-150 cursor-pointer"
              >
                <Lock className="w-4 h-4" aria-hidden="true" />
                <span>Acceso Admin</span>
              </button>
            </div>
          </footer>
        )}

        <AdminPassphraseModal
          isOpen={isAdminModalOpen}
          onClose={() => setIsAdminModalOpen(false)}
          onSuccess={(proofHash) => {
            setIsAdminModalOpen(false);
            setAdminProof(proofHash);
          }}
        />
      </div>
    </ErrorBoundary>
  );
}
