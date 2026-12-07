import { Grid } from "@mui/material";
import Container from "@mui/material/Container";
import { FC, lazy, ReactElement, Suspense } from "react";
import { useLocation } from "react-router-dom";

import { useNotificationsBell } from "../features/notifications";
import { AppShell } from "../features/shell/AppShell";
import { SharedStates } from "../features/states/SharedStates";
import { useAccountKind } from "../hooks/useAccountKind";
import { routes } from "../routes";
import { FULL_SCREEN_PATHS, isKnownPath, isSharedPath } from "../routing/knownPath";

import { AnnouncerStrip } from "./common/AnnouncerStrip";
import { AuthProvider } from "./common/AuthProvider";
import { GuestCardImport } from "./guest/GuestCardImport";
import MainRoutes from "./MainRoutes";

import "../styles/global.css"

// The way-in pages, the legal pages and the email unsubscribe link (G5-C4) draw their own frame: no app shell.
// So does the guest's landing (G6-C4). The list lives in routing/knownPath.

// Development-only pages (/dev/components, the Varsity Heritage component demo). import.meta.env.DEV is false in
// production builds, so the import below is dropped from the bundle.
const DevRoutes = import.meta.env.DEV ? lazy(() => import("../dev/DevRoutes")) : null;

const MainLayout: FC = (): ReactElement => {
  const { pathname } = useLocation();
  // The bell and its panel for signed-in parents (G1-C7); undefined (no bell) for guests and staff.
  const notifications = useNotificationsBell();
  const account = useAccountKind();
  // A guest on an unknown address gets the 404 full screen, without the shell (G6-C7; the 404 page draws its own
  // logo and offline banner).
  const guestNotFound = account === "guest" && !isKnownPath(pathname);
  // A guest on `/` sees the landing, which draws its own bar; a signed-in visitor on `/` is redirected inside the shell.
  const fullScreenPage = () => FULL_SCREEN_PATHS.includes(pathname) || (account === "guest" && pathname === routes.home);

  if (DevRoutes && pathname.startsWith("/dev/")) {
    return (
      <Suspense fallback={null}>
        <DevRoutes />
      </Suspense>
    );
  }

  // The shared read-only card (G6-C6) is for anyone with the link: no shell, no sign-in check, no guest-card import.
  // Nothing here reads or changes a session, so a bad or expired code can never sign a parent out.
  if (isSharedPath(pathname)) return <MainRoutes />;

  if (guestNotFound) {
    return (
      <AuthProvider>
        <>
          <MainRoutes />
          <SharedStates />
          <GuestCardImport />
        </>
      </AuthProvider>);
  }

  if (fullScreenPage()) {
    return (
      <AuthProvider>
        <>
          <AnnouncerStrip />
          <MainRoutes />
          <SharedStates />
          <GuestCardImport />
        </>
      </AuthProvider>);
  }

  // Shell B (G1-C3) around every other page. The page area keeps today's container, so today's pages sit as before.
  return (
    <AuthProvider>
      <>
        <AppShell notifications={notifications}>
          {/* The 404's navy scoreboard runs edge to edge (p14 B), so an unknown address skips the page container. */}
          {isKnownPath(pathname) ? (
            <Grid
              container
              spacing={0}
              direction="column"
              alignItems="center"
              justifyContent="center"
              sx={{ flex: 1 }}
            >
              <Container maxWidth="xl">
                <MainRoutes />
              </Container>
            </Grid>
          ) : <MainRoutes />}
        </AppShell>
        <SharedStates />
        {/* Saves the guest's card once the parent is signed in (G6-C4); draws only its dialogs, toast and banner. */}
        <GuestCardImport />
      </>
    </AuthProvider>
  );
};

export default MainLayout;
