import { useCallback, useEffect, useState } from 'react';
import { Logo } from '@ag.ds-next/react/ag-branding';
import {
  AppLayout,
  AppLayoutContent,
  AppLayoutFooter,
  AppLayoutSidebar,
} from '@ag.ds-next/react/app-layout';
import { Box } from '@ag.ds-next/react/box';
import { Header } from '@ag.ds-next/react/header';
import { MainNav } from '@ag.ds-next/react/main-nav';
import { PageAlert } from '@ag.ds-next/react/page-alert';
import { SkipLinks } from '@ag.ds-next/react/skip-link';
import { Stack } from '@ag.ds-next/react/stack';
import { Text } from '@ag.ds-next/react/text';
import {
  clearCredentials,
  getDoctors,
  getErrorMessage,
  getUsername,
  hasCredentials,
  isUnauthorizedError,
} from './api';
import type { Doctor } from './types';
import BookView from './components/BookView';
import DoctorDirectoryView from './components/DoctorDirectoryView';
import LoginView from './components/LoginView';
import ReportView from './components/ReportView';

const NAV_ITEMS = [
  { label: 'Book an appointment', href: '#/book' },
  { label: 'Availability report', href: '#/reports' },
  { label: 'Doctor directory', href: '#/doctors' },
];

type AppRoute = 'book' | 'reports' | 'doctors';

function routeFromHash(): AppRoute {
  switch (window.location.hash) {
    case '#/reports':
      return 'reports';
    case '#/doctors':
      return 'doctors';
    default:
      return 'book';
  }
}

export default function App() {
  const [route, setRoute] = useState<AppRoute>(() => routeFromHash());
  const [signedIn, setSignedIn] = useState<boolean>(() => hasCredentials());
  const [username, setUsername] = useState<string | null>(() => getUsername());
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

  const activePath = `#/${route}`;

  const sidebarItems = [
    NAV_ITEMS,
    [{ label: 'Sign out', onClick: signOut }],
  ];

  return (
    <>
      <SkipLinks links={[{ href: '#main-content', label: 'Skip to main content' }]} />
      <Header
        heading="Clinic Reservation System"
        subline="Book appointments and review clinician availability"
        logo={<Logo />}
        href="#/book"
        background="bodyAlt"
        rightContent={
          username !== null ? (
            <Text as="span" fontSize="sm">{`Signed in as ${username}`}</Text>
          ) : undefined
        }
      />
      <MainNav activePath={activePath} items={NAV_ITEMS} />
      <AppLayout>
        <AppLayoutSidebar activePath={activePath} items={sidebarItems} />
        <AppLayoutContent>
          <Box as="main" id="main-content" tabIndex={-1} flexGrow={1}>
            <Stack gap={6}>
              {!signedIn ? (
                <LoginView
                  onSuccess={(loaded) => {
                    setDoctors(loaded);
                    setUsername(getUsername());
                    setSignedIn(true);
                  }}
                />
              ) : loadingDoctors ? (
                <Text as="p">Loading clinician directory...</Text>
              ) : loadError !== null ? (
                <PageAlert tone="error" title="Unable to load clinic data">
                  <Text as="p">{loadError}</Text>
                </PageAlert>
              ) : route === 'reports' ? (
                <ReportView doctors={doctors} />
              ) : route === 'doctors' ? (
                <DoctorDirectoryView doctors={doctors} />
              ) : (
                <BookView doctors={doctors} />
              )}
            </Stack>
          </Box>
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
