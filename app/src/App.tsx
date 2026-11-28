import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './lib/auth';
import { AthleteLayout, GuardianLayout, PublicLayout, RequireRole, StaffLayout } from './components/layouts';
import { Spinner } from './components/ui';
import Landing from './pages/public/Landing';
import { About, Contact, Privacy, PublicLibrary, Terms, YouthSafety } from './pages/public/Static';
import { ConsentPage, GuardianRegister, Login, PendingConsent, Register } from './pages/public/Auth';
import Dashboard, { GuardianHome } from './pages/athlete/Dashboard';
import Profile from './pages/athlete/Profile';
import { CaseView, NewAssessment, NexFitHome, ReportPage } from './pages/athlete/NexFit';
import { Account, ComingSoon, LibraryPage, NexGame, NexLevel, Notifications } from './pages/athlete/Other';
import { AnalystCase, AnalystHistory, AnalystProfile, AnalystQueue } from './pages/analyst/Analyst';
import { AdminCase, AdminCases, AdminDashboard, AdminPayments } from './pages/admin/AdminCore';
import { AdminAnalysts, AdminAudit, AdminGuardians, AdminLibrary, AdminPackages, AdminPrivacy, AdminQuestionnaires, AdminScoring, AdminSettings, AdminSports, AdminUsers } from './pages/admin/AdminConfig';

/** Athletes get the athlete shell; guardians (without an athlete profile) get the guardian shell. */
function MemberShell() {
  const { athlete, loading } = useAuth();
  if (loading) return <Spinner />;
  return athlete ? <AthleteLayout /> : <GuardianLayout />;
}
function AthleteOnly({ children }: { children: JSX.Element }) {
  const { athlete } = useAuth();
  return athlete ? children : <Navigate to="/guardian" replace />;
}
function FlagRoute({ flag, children, fallback }: { flag: 'nexconnect' | 'nexcareer'; children: JSX.Element; fallback: JSX.Element }) {
  const { flags } = useAuth();
  return flags[flag] ? children : fallback;
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter basename={import.meta.env.BASE_URL.replace(/\/$/, '')}>
        <Routes>
          <Route element={<PublicLayout />}>
            <Route index element={<Landing />} />
            <Route path="about" element={<About />} />
            <Route path="contact" element={<Contact />} />
            <Route path="privacy" element={<Privacy />} />
            <Route path="terms" element={<Terms />} />
            <Route path="youth-safety" element={<YouthSafety />} />
            <Route path="library" element={<PublicLibrary />} />
            <Route path="login" element={<Login />} />
            <Route path="register" element={<Register />} />
            <Route path="guardian/register" element={<GuardianRegister />} />
            <Route path="consent/:token" element={<ConsentPage />} />
          </Route>
          <Route path="pending-consent" element={<RequireRole roles={['athlete']}><PendingConsent /></RequireRole>} />

          <Route element={<RequireRole roles={['athlete', 'guardian']}><MemberShell /></RequireRole>}>
            <Route path="guardian" element={<GuardianHome />} />
            <Route path="app" element={<AthleteOnly><Dashboard /></AthleteOnly>} />
            <Route path="app/profile" element={<AthleteOnly><Profile /></AthleteOnly>} />
            <Route path="app/nexfit" element={<NexFitHome />} />
            <Route path="app/nexfit/new" element={<NewAssessment />} />
            <Route path="app/nexfit/:id" element={<CaseView />} />
            <Route path="app/nexfit/:id/report" element={<ReportPage />} />
            <Route path="app/nexgame" element={<AthleteOnly><NexGame /></AthleteOnly>} />
            <Route path="app/nexlevel" element={<AthleteOnly><NexLevel /></AthleteOnly>} />
            <Route path="app/network" element={<FlagRoute flag="nexconnect" fallback={<ComingSoon module="nexconnect" />}><ComingSoon module="nexconnect" /></FlagRoute>} />
            <Route path="app/career" element={<FlagRoute flag="nexcareer" fallback={<ComingSoon module="nexcareer" />}><ComingSoon module="nexcareer" /></FlagRoute>} />
            <Route path="app/library" element={<LibraryPage />} />
            <Route path="app/notifications" element={<Notifications />} />
            <Route path="app/account" element={<Account />} />
          </Route>

          <Route path="analyst" element={<RequireRole roles={['analyst']}><StaffLayout kind="analyst" /></RequireRole>}>
            <Route index element={<AnalystQueue />} />
            <Route path="history" element={<AnalystHistory />} />
            <Route path="case/:id" element={<AnalystCase />} />
            <Route path="profile" element={<AnalystProfile />} />
            <Route path="library" element={<LibraryPage />} />
            <Route path="notifications" element={<Notifications />} />
          </Route>

          <Route path="admin" element={<RequireRole roles={['admin', 'super_admin']}><StaffLayout kind="admin" /></RequireRole>}>
            <Route index element={<AdminDashboard />} />
            <Route path="cases" element={<AdminCases />} />
            <Route path="cases/:id" element={<AdminCase />} />
            <Route path="users" element={<AdminUsers />} />
            <Route path="guardians" element={<AdminGuardians />} />
            <Route path="analysts" element={<AdminAnalysts />} />
            <Route path="sports" element={<AdminSports />} />
            <Route path="questionnaires" element={<AdminQuestionnaires />} />
            <Route path="scoring" element={<AdminScoring />} />
            <Route path="packages" element={<AdminPackages />} />
            <Route path="payments" element={<AdminPayments />} />
            <Route path="library" element={<AdminLibrary />} />
            <Route path="privacy" element={<AdminPrivacy />} />
            <Route path="audit" element={<AdminAudit />} />
            <Route path="settings" element={<AdminSettings />} />
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}
