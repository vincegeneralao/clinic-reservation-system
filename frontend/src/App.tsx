import { useCallback, useEffect, useState } from 'react';
import { Logo } from '@ag.ds-next/react/ag-branding';
import {
  AppLayout,
  AppLayoutContent,
  AppLayoutFooter,
  AppLayoutHeader,
  AppLayoutSidebar,
} from '@ag.ds-next/react/app-layout';
import { PageContent } from '@ag.ds-next/react/content';
import { PageAlert } from '@ag.ds-next/react/page-alert';
import { SkipLinks } from '@ag.ds-next/react/skip-link';
import { Stack } from '@ag.ds-next/react/stack';
import { Text } from '@ag.ds-next/react/text';
import {
  clearCredentials,
  getDoctors,
  getErrorMessage,
  getMe,
  getUsername,
  hasCredentials,
  isUnauthorizedError,
} from './api';
import type { Doctor } from './types';
import AdminDoctorsView from './components/AdminDoctorsView';
import BookView from './components/BookView';
import DoctorDirectoryView from './components/DoctorDirectoryView';
import LoginView from './components/LoginView';
import ReportView from './components/ReportView';

const NAV_ITEMS = [
  { label: 'Book an appointment', href: '#/book' },
  { label: 'Availability report', href: '#/reports' },
  { label: 'Doctor directory', href: '#/doctors' },
];

const ADMIN_NAV_ITEM = { label: 'Manage clinicians', href: '#/admin' };

type AppRoute = 'book' | 'reports' | 'doctors' | 'admin';

function routeFromHash(): AppRoute {
  switch (window.location.hash) {
    case '#/reports':
      return 'reports';
    case '#/doctors':
      return 'doctors';
    case '#/admin':
      return 'admin';
    default:
      return 'book';
  }
}

export default function App() {
  const [route, setRoute] = useState<AppRoute>(() => routeFromHash());
  const [signedIn, setSignedIn] = useState<boolean>(() => hasCredentials());
  const [username, setUsername] = useState<string | null>(() => getUsername());
  const [roles, setRoles] = useState<string[]>([]);
  const [doctors, setDoctors] = useState<Doctor[]>([]);
  const [loadingDoctors, setLoadingDoctors] = useState<boolean>(() => hasCredentials());
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    function onHashChange() {
      setRoute(routeFromHash());
    }
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  const signOut = useCallback(() => {
    clearCredentials();
    setSignedIn(false);
    setUsername(null);
    setRoles([]);
    setDoctors([]);
    window.location.hash = '#/book';
  }, []);

  const loadDoctors = useCallback(async () => {
    setLoadingDoctors(true);
    setLoadError(null);
    try {
      const data = await getDoctors();
      setDoctors(data);
    } catch (err) {
      if (isUnauthorizedError(err)) {
        signOut();
      } else {
        setLoadError(getErrorMessage(err));
      }
    } finally {
      setLoadingDoctors(false);
    }
  }, [signOut]);

  useEffect(() => {
    if (signedIn && doctors.length === 0) {
      void loadDoctors();
    }
  }, [signedIn, doctors.length, loadDoctors]);

  useEffect(() => {
    if (!signedIn) {
      setRoles([]);
      return;
    }
    let cancelled = false;
    getMe()
      .then((me) => {
        if (!cancelled) {
          setRoles(me.roles);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setRoles([]);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [signedIn]);

  const activePath = `#/${route}`;

  const isAdmin = roles.includes('ADMIN');
  const navItems = isAdmin ? [...NAV_ITEMS, ADMIN_NAV_ITEM] : NAV_ITEMS;

  const sidebarItems = [
    navItems,
    [{ label: 'Sign out', onClick: signOut }],
  ];

  function renderContent() {
    if (!signedIn) {
      return (
        <LoginView
          onSuccess={(loaded) => {
            setDoctors(loaded);
            setUsername(getUsername());
            setSignedIn(true);
          }}
        />
      );
    }
    if (loadingDoctors) {
      return <Text as="p">Loading clinician directory...</Text>;
    }
    if (loadError !== null) {
      return (
        <PageAlert tone="error" title="Unable to load clinic data">
          <Text as="p">{loadError}</Text>
        </PageAlert>
      );
    }
    if (route === 'reports') {
      return <ReportView doctors={doctors} isAdmin={isAdmin} />;
    }
    if (route === 'doctors') {
      return <DoctorDirectoryView doctors={doctors} />;
    }
    if (route === 'admin' && isAdmin) {
      return <AdminDoctorsView doctors={doctors} onChanged={loadDoctors} />;
    }
    if (route === 'admin') {
      return (
        <PageAlert tone="warning" title="Not permitted">
          <Text as="p">Only administrators can manage clinicians.</Text>
        </PageAlert>
      );
    }
    return <BookView doctors={doctors} />;
  }

  return (
    <>
      <SkipLinks links={[{ href: '#main-content', label: 'Skip to main content' }]} />
      <AppLayout focusMode={!signedIn}>
        <AppLayoutHeader
          heading="Clinic Reservation System"
          subLine="Book appointments and review clinician availability"
          logo={<Logo />}
          href="#/book"
          background="bodyAlt"
          accountDetails={username !== null ? { name: username } : undefined}
        />
        <AppLayoutSidebar activePath={activePath} items={sidebarItems} />
        <AppLayoutContent>
          <PageContent as="main" id="main-content" tabIndex={-1}>
            <Stack gap={6}>{renderContent()}</Stack>
          </PageContent>
          <AppLayoutFooter>
            <Text fontSize="xs">
              &copy; {new Date().getFullYear()} Clinic Reservation System - demonstration
              application.
            </Text>
            <Text fontSize="xs">
              Backend: Spring Boot 3.4 with H2 in-memory database. Frontend: React 18 with the
              Agriculture Design System.
            </Text>
          </AppLayoutFooter>
        </AppLayoutContent>
      </AppLayout>
    </>
  );
}
