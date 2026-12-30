import { AppearanceProvider } from './appearance/AppearanceProvider';
import { recoveryPath } from './recovery/entry';
import {lazy, Suspense, type ReactNode} from 'react';
import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route, useLocation } from "react-router-dom";
import { AccessGate } from "@/components/admin/Access";
import { AuthProvider } from "@/hooks/useAuth";
import { ProtectedRoute, AdminRoute } from "@/components/ProtectedRoute";
import Index from "./pages/Index";
import Auth from "./pages/Auth";
import Register from "./pages/Register";
import Login from "./pages/Login";
import Admin from "./pages/Admin";
import History from "./pages/History";
import Profile from "./pages/Profile";
import AILawyer from "./pages/AILawyer";
import SignBuilder from "./pages/SignBuilder";
import SignRequests from "./pages/SignRequests";
import SignPage from "./pages/SignPage";
import Documents from "./pages/Documents";
import NotFound from "./pages/NotFound";

const BankruptcyUpload = lazy(() => import('./components/bankruptcy/intake/Upload'));
const Bankruptcy = lazy(() => import('./pages/Bankruptcy'));
const Alimony = lazy(() => import('./pages/Alimony'));
const CreditRequest = lazy(() => import('./pages/CreditRequest'));
const Calculator = lazy(() => import('./pages/Calculator'));
const Scanner = lazy(() => import('./pages/Scanner'));
const Debtors = lazy(() => import('./pages/Debtors'));
const queryClient = new QueryClient();

const Terms = lazy(() => import('./pages/Terms'));
const ResetPassword = lazy(() => import('./pages/ResetPassword'));

function SessionBoundary({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();
  // The public agreement must also be available to guests and users with restricted access.
  if (pathname === '/terms' || pathname === '/terms/') {
    return <Suspense fallback={<div className="p-10 text-center" role="status">OzimizGO…</div>}><Terms /></Suspense>;
  }
  if (pathname === recoveryPath) {
    return <Suspense fallback={<div className="p-10 text-center" role="status">OzimizGO…</div>}><ResetPassword /></Suspense>;
  }
  return <AuthProvider><AccessGate><AppearanceProvider>{children}</AppearanceProvider></AccessGate></AuthProvider>;
}

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Toaster />
      <Sonner />
      <BrowserRouter>
        <SessionBoundary>
          <Routes>
            <Route path="/auth" element={<Auth />} />
            <Route path="/register" element={<Register />} />
            <Route path="/login" element={<Login />} />
            <Route path="/" element={<ProtectedRoute><Index /></ProtectedRoute>} />
            <Route path="/history" element={<ProtectedRoute><History /></ProtectedRoute>} />
            <Route path="/profile" element={<ProtectedRoute><Profile /></ProtectedRoute>} />
            <Route path="/alimony" element={
              <ProtectedRoute>
                <Suspense fallback={<div className="p-10 text-center" role="status">OzimizGO…</div>}>
                  <Alimony />
                </Suspense>
              </ProtectedRoute>
            } />
            <Route path="/credit-request" element={
              <ProtectedRoute>
                <Suspense fallback={<div className="p-10 text-center" role="status">OzimizGO…</div>}>
                  <CreditRequest />
                </Suspense>
              </ProtectedRoute>
            } />
            <Route path="/calculator" element={
              <ProtectedRoute>
                <Suspense fallback={<div className="p-10 text-center" role="status">OzimizGO…</div>}>
                  <Calculator />
                </Suspense>
              </ProtectedRoute>
            } />
            <Route path="/scanner" element={
              <ProtectedRoute>
                <Suspense fallback={<div className="p-10 text-center" role="status">OzimizGO…</div>}>
                  <Scanner />
                </Suspense>
              </ProtectedRoute>
            } />
            <Route path="/debtors" element={
              <ProtectedRoute>
                <Suspense fallback={<div className="p-10 text-center" role="status">OzimizGO…</div>}>
                  <Debtors />
                </Suspense>
              </ProtectedRoute>
            } />
            <Route path="/bankruptcy/upload" element={<Suspense fallback={<div className="p-10 text-center" role="status">OzimizGO…</div>}><BankruptcyUpload /></Suspense>} />
            <Route path="/bankruptcy" element={<ProtectedRoute><Suspense fallback={<div className="p-10 text-center" role="status">OzimizGO…</div>}><Bankruptcy /></Suspense></ProtectedRoute>} />
            <Route path="/ai-lawyer" element={<ProtectedRoute><AILawyer /></ProtectedRoute>} />
            <Route path="/documents" element={<ProtectedRoute><Documents /></ProtectedRoute>} />
            <Route path="/sign-builder" element={<ProtectedRoute><SignBuilder /></ProtectedRoute>} />
            <Route path="/sign-requests" element={<ProtectedRoute><SignRequests /></ProtectedRoute>} />
            <Route path="/sign/:token" element={<SignPage />} />
            <Route path="/admin" element={<AdminRoute><Admin /></AdminRoute>} />
            <Route path="*" element={<NotFound />} />
            <Route path="*" element={<NotFound />} />
          </Routes>
        </SessionBoundary>
      </BrowserRouter>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
