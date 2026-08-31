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

const queryClient = new QueryClient();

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

            {/* Protected app routes */}
            <Route element={<ProtectedRoute><AppLayout /></ProtectedRoute>}>
              {/* Admin only */}
              <Route path="/dashboard"      element={<AdminRoute><Dashboard /></AdminRoute>} />
              <Route path="/leads"          element={<AdminRoute><LeadsBox /></AdminRoute>} />
              <Route path="/leads/facebook" element={<AdminRoute><FacebookLeads /></AdminRoute>} />
              <Route path="/leads/whatsapp" element={<AdminRoute><WhatsAppLeads /></AdminRoute>} />
              <Route path="/leads/email"    element={<AdminRoute><EmailLeads /></AdminRoute>} />
              <Route path="/leads/instagram" element={<AdminRoute><InstagramLeads /></AdminRoute>} />
              <Route path="/schedule-leads" element={<AdminRoute><ScheduleLeads /></AdminRoute>} />

              {/* Shared — employee sees filtered version */}
              <Route path="/inbox"          element={<Inbox />} />
              <Route path="/inbox/whatsapp" element={<WhatsAppInbox />} />
              <Route path="/inbox/email"    element={<EmailInbox />} />
              <Route path="/inbox/facebook" element={<FacebookInbox />} />
              <Route path="/inbox/:channel" element={<Inbox />} />
              <Route path="/contacts"       element={<Contacts />} />
              <Route path="/settings"       element={<Settings />} />
            </Route>

            <Route path="*" element={<NotFound />} />
          </Routes>
        </BrowserRouter>
      </TooltipProvider>
    </QueryClientProvider>
  </ThemeProvider>
);

export default App;
