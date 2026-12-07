import { Route, Routes, useLocation } from 'react-router-dom'
import MergeNotice from './components/MergeNotice'
import Navbar from './components/Navbar'
import ProtectedRoute from './components/ProtectedRoute'
import { AuthProvider } from './context/AuthContext'
import { ReadingListProvider } from './context/ReadingListContext'
import AdminPage from './pages/AdminPage'
import BookDetail from './pages/BookDetail'
import HomePage from './pages/HomePage'
import LoginPage from './pages/LoginPage'
import NotFound from './pages/NotFound'
import ReadingListPage from './pages/ReadingListPage'
import RegisterPage from './pages/RegisterPage'
import SpaceBookingPage from './pages/SpaceBookingPage'

function AppShell() {
  const location = useLocation()

  return (
    <div className="flex min-h-screen flex-col">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-cyan-500 focus:px-4 focus:py-2 focus:font-semibold focus:text-slate-950"
      >
        Skip to content
      </a>
      <Navbar />
      <main
        id="main"
        className="mx-auto w-full max-w-7xl flex-1 px-4 pb-28 pt-8 sm:px-6 sm:pt-12 md:pb-20 lg:px-8"
      >
        {/* Keyed by path so every route change replays the entrance transition */}
        <div key={location.pathname} className="animate-route-in">
          <Routes location={location}>
            <Route path="/" element={<HomePage />} />
            <Route path="/books/:id" element={<BookDetail />} />
            <Route path="/reading-list" element={<ReadingListPage />} />
            <Route path="/login" element={<LoginPage />} />
            <Route path="/register" element={<RegisterPage />} />
            <Route
              path="/bookings"
              element={
                <ProtectedRoute>
                  <SpaceBookingPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin"
              element={
                <ProtectedRoute role="LIBRARIAN">
                  <AdminPage />
                </ProtectedRoute>
              }
            />
            <Route path="*" element={<NotFound />} />
          </Routes>
        </div>
      </main>
      <footer className="border-t border-slate-800/70 py-6 pb-24 text-center text-xs text-slate-500 md:pb-6">
        Obsidian Library - Power Learn Project
      </footer>
      <MergeNotice />
    </div>
  )
}

// AuthProvider sits outside ReadingListProvider because each user keeps their own list
export default function App() {
  return (
    <AuthProvider>
      <ReadingListProvider>
        <AppShell />
      </ReadingListProvider>
    </AuthProvider>
  )
}
