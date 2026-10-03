import { ThemeProvider } from "next-themes";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Route, Routes, Navigate } from "react-router-dom";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import AppLayout from "./components/layout/AppLayout";
import Login from "./pages/Login";
import Register from "./pages/Register";
import Dashboard from "./pages/Dashboard";
import LeadsBox from "./pages/LeadsBox";
import FacebookLeads from "./pages/FacebookLeads";
import WhatsAppLeads from "./pages/WhatsAppLeads";
import EmailLeads from "./pages/EmailLeads";
import InstagramLeads from "./pages/InstagramLeads";
import Inbox from "./pages/Inbox";
import EmailInbox from "./pages/EmailInbox";
import WhatsAppInbox from "./pages/WhatsAppInbox";
import FacebookInbox from "./pages/FacebookInbox";
import Contacts from "./pages/Contacts";
import RealEstateCustomers from "./pages/RealEstateCustomers";
import Templates from "./pages/Templates";
import AdminTemplates from "./pages/AdminTemplates";
import AdminClientDetail from "./pages/AdminClientDetail";
import Schedule from "./pages/Schedule";
import EasymakanSchedule from "./pages/EasymakanSchedule";
import ScheduleLeads from "./pages/ScheduleLeads";
import Settings from "./pages/Settings";
import NotFound from "./pages/NotFound";
import HomePage from "./pages/Home";
import PricingPage from "./pages/Pricing";
import FeaturesPage from "./pages/Features";
import ProductPage from "./pages/Product";
import AboutPage from "./pages/About";
import CustomersPage from "./pages/Customers";
import ContactPage from "./pages/Contact";
import SignInPage from "./pages/SignIn";
import AppointmentSetting from "./pages/AppointmentSetting";
import DoctorAppointments from "./pages/DoctorAppointments";
import DoctorDashboard from "./pages/DoctorDashboard";
import DoctorSchedule from "./pages/DoctorSchedule";
import AdminClients from "./pages/AdminClients";
import { isMedicalTenant, isPlatformTenant } from "@/lib/tenant";

const queryClient = new QueryClient();

// The clinic tenant runs a different interface on the SAME three routes:
// Appointment Setting in place of Leads Box, the appointments list in place of
// Register Leads, and an appointments dashboard. The tenant is read at render
// time, so every other tenant keeps exactly the screens it had.
// FlintBox's own tenant lands on the client list instead of a leads dashboard,
// since it owns no leads of its own.
const DashboardRoute = () =>
  isPlatformTenant() ? <AdminClients /> : isMedicalTenant() ? <DoctorDashboard /> : <Dashboard />;
const LeadsRoute     = () => (isMedicalTenant() ? <AppointmentSetting /> : <LeadsBox />);
const BookingsRoute  = () => (isMedicalTenant() ? <DoctorAppointments /> : <ScheduleLeads />);

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  return localStorage.getItem("auth") ? <>{children}</> : <Navigate to="/signin" replace />;
}

function AdminRoute({ children }: { children: React.ReactNode }) {
  const role = localStorage.getItem("userRole") ?? "employee";
  return role === "Admin" ? <>{children}</> : <Navigate to="/inbox" replace />;
}

const App = () => (
  <ThemeProvider attribute="class" defaultTheme="light" enableSystem>
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <Toaster />
        <Sonner />
        <BrowserRouter>
          <Routes>
            {/* Public routes */}
            <Route path="/"          element={<HomePage />} />
            <Route path="/product"   element={<ProductPage />} />
            <Route path="/features"  element={<FeaturesPage />} />
            <Route path="/pricing"   element={<PricingPage />} />
            <Route path="/customers" element={<CustomersPage />} />
            <Route path="/about"     element={<AboutPage />} />
            <Route path="/contact"   element={<ContactPage />} />
            <Route path="/signin"    element={<SignInPage />} />
            <Route path="/login"     element={<Login />} />
            <Route path="/login/admin"    element={<Login role="Admin" />} />
            <Route path="/login/employee" element={<Login role="employee" />} />
            <Route path="/register"  element={<Register />} />
            <Route path="/schedule"  element={<Schedule />} />
            {/* Public booking form, one route per property tenant. The route
                fixes which tenant the booking is filed under. */}
            <Route path="/easymakan-schedule" element={<EasymakanSchedule tenantSlug="easymakan" />} />
            <Route path="/ledgerit-schedule"  element={<EasymakanSchedule tenantSlug="ledgerit" />} />
            {/* Public patient booking form — picks a chamber, then a time slot. */}
            <Route path="/doctor-schedule"    element={<DoctorSchedule />} />

            {/* Protected app routes */}
            <Route element={<ProtectedRoute><AppLayout /></ProtectedRoute>}>
              {/* Admin only */}
              <Route path="/dashboard"      element={<AdminRoute><DashboardRoute /></AdminRoute>} />
              <Route path="/leads"          element={<AdminRoute><LeadsRoute /></AdminRoute>} />
              <Route path="/leads/facebook" element={<AdminRoute><FacebookLeads /></AdminRoute>} />
              <Route path="/leads/whatsapp" element={<AdminRoute><WhatsAppLeads /></AdminRoute>} />
              <Route path="/leads/email"    element={<AdminRoute><EmailLeads /></AdminRoute>} />
              <Route path="/leads/instagram" element={<AdminRoute><InstagramLeads /></AdminRoute>} />
              <Route path="/schedule-leads" element={<AdminRoute><BookingsRoute /></AdminRoute>} />
              {/* Platform panel — the guard on /admin/clients is what actually
                  enforces this; the route only decides what renders. */}
              <Route path="/clients"        element={<AdminRoute><AdminClients /></AdminRoute>} />
              <Route path="/clients/:id"    element={<AdminRoute><AdminClientDetail /></AdminRoute>} />
              {/* Template verification: the server allows /admin/templates only
                  for the platform account, so a client lands on an empty page. */}
              <Route path="/template-requests" element={<AdminRoute><AdminTemplates /></AdminRoute>} />

              {/* Shared — employee sees filtered version */}
              <Route path="/inbox"          element={<Inbox />} />
              <Route path="/inbox/whatsapp" element={<WhatsAppInbox />} />
              <Route path="/inbox/email"    element={<EmailInbox />} />
              <Route path="/inbox/facebook" element={<FacebookInbox />} />
              {/* Real-estate clients only — the sidebar hides it for everyone else. */}
              <Route path="/inbox/customers" element={<RealEstateCustomers />} />
              <Route path="/inbox/:channel" element={<Inbox />} />
              <Route path="/contacts"       element={<Contacts />} />
              <Route path="/settings"       element={<Settings />} />
              <Route path="/templates"      element={<AdminRoute><Templates /></AdminRoute>} />
            </Route>

            <Route path="*" element={<NotFound />} />
          </Routes>
        </BrowserRouter>
      </TooltipProvider>
    </QueryClientProvider>
  </ThemeProvider>
);

export default App;
